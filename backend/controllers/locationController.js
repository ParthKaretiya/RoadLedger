const { Trip } = require('../models/Trip');
const RoutePoint = require('../models/RoutePoint');
const { haversineKm, haversineMeters } = require('../utils/haversine');
const { sendPushToAdmins } = require('../utils/push');

const BREADCRUMB_MIN_SECONDS = 30;
const BREADCRUMB_MIN_METERS = 200;
const DROP_GEOFENCE_METERS = 200;

/**
 * Updates trip.currentLocation, computes incremental Haversine distanceKm,
 * throttles RoutePoint breadcrumbs (every >=30s or >=200m), and auto-triggers
 * arrived_drop when the driver enters the drop geofence.
 */
async function postTripLocation(req, res) {
  try {
    const lat = Number(req.body?.lat);
    const lng = Number(req.body?.lng);
    const accuracy =
      req.body?.accuracy !== undefined && req.body?.accuracy !== null
        ? Number(req.body.accuracy)
        : null;
    const speed =
      req.body?.speed !== undefined && req.body?.speed !== null
        ? Number(req.body.speed)
        : null;
    const forcePoint = Boolean(req.body?.forcePoint);
    const isSimulated = Boolean(req.body?.isSimulated);
    const resetSimulation = Boolean(req.body?.resetSimulation);

    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      return res.status(400).json({ error: 'Valid lat and lng are required' });
    }

    const trip = await Trip.findById(req.params.id);
    if (!trip) {
      return res.status(404).json({ error: 'Trip not found' });
    }

    if (trip.driver.toString() !== req.user.id) {
      return res.status(403).json({ error: 'You are not assigned to this trip' });
    }

    if (trip.status !== 'in_progress') {
      return res.status(400).json({
        error: `Location tracking only accepts updates while in_progress (current: ${trip.status})`,
      });
    }

    if (isSimulated && resetSimulation) {
      await RoutePoint.deleteMany({ trip: trip._id });
      trip.distanceKm = 0;
      trip.currentLocation = { lat: null, lng: null, updatedAt: null };
    }

    // Increment distanceKm from previous currentLocation (ignore impossible >50km real-GPS teleports)
    if (
      trip.currentLocation &&
      typeof trip.currentLocation.lat === 'number' &&
      typeof trip.currentLocation.lng === 'number'
    ) {
      const deltaKm = haversineKm(
        trip.currentLocation.lat,
        trip.currentLocation.lng,
        lat,
        lng
      );
      if (!isSimulated && deltaKm > 50) {
        return res.json({
          ignoredTeleport: true,
          currentLocation: trip.currentLocation,
          distanceKm: trip.distanceKm,
          status: trip.status,
          savedBreadcrumb: false,
          arrivedDrop: false,
        });
      }
      if (isSimulated && deltaKm > 50) {
        // Simulator started in another city than prior desk GPS: reset trail cleanly
        await RoutePoint.deleteMany({ trip: trip._id });
        trip.distanceKm = 0;
      } else if (deltaKm >= 0.005) {
        trip.distanceKm = Number((trip.distanceKm + deltaKm).toFixed(3));
      }
    }

    const now = new Date();
    trip.currentLocation = {
      lat,
      lng,
      updatedAt: now,
    };

    // Save throttled RoutePoint breadcrumb (every 30s or 200m), deduplicating concurrent pings
    const lastPoint = await RoutePoint.findOne({ trip: trip._id }).sort({
      recordedAt: -1,
    });

    let savedBreadcrumb = false;
    if (!lastPoint) {
      savedBreadcrumb = true;
    } else {
      const secondsSinceLast =
        (now.getTime() - new Date(lastPoint.recordedAt).getTime()) / 1000;
      const [lastLng, lastLat] = lastPoint.location.coordinates;
      const metersMoved = haversineMeters(lastLat, lastLng, lat, lng);

      if (secondsSinceLast < 3 && metersMoved < 20) {
        savedBreadcrumb = false;
      } else if (
        forcePoint ||
        secondsSinceLast >= BREADCRUMB_MIN_SECONDS ||
        metersMoved >= BREADCRUMB_MIN_METERS
      ) {
        savedBreadcrumb = true;
      }
    }

    if (savedBreadcrumb) {
      await RoutePoint.create({
        trip: trip._id,
        location: {
          type: 'Point',
          coordinates: [lng, lat],
        },
        accuracy,
        speed,
        recordedAt: now,
      });
    }

    // Auto-detect drop geofence arrival
    let arrivedDrop = false;
    if (
      trip.to &&
      typeof trip.to.lat === 'number' &&
      typeof trip.to.lng === 'number'
    ) {
      const metersToDrop = haversineMeters(lat, lng, trip.to.lat, trip.to.lng);
      if (metersToDrop <= DROP_GEOFENCE_METERS) {
        trip.status = 'arrived_drop';
        trip.arrivedAt = now;
        trip.statusHistory.push({
          status: 'arrived_drop',
          changedAt: now,
          changedBy: req.user.id,
          note: 'Auto-marked arrived at drop geofence',
        });
        arrivedDrop = true;
      }
    }

    await trip.save();

    if (arrivedDrop) {
      sendPushToAdmins({
        title: `Driver Reached Drop · ${trip.tripCode}`,
        body: `Geofence arrival detected at ${trip.to.address}.`,
        data: { tripId: trip._id.toString(), type: 'trip_arrived' },
      });
    }

    return res.json({
      currentLocation: trip.currentLocation,
      distanceKm: trip.distanceKm,
      status: trip.status,
      savedBreadcrumb,
      arrivedDrop,
    });
  } catch (err) {
    console.error('[location] postTripLocation error:', err.message);
    return res.status(500).json({ error: 'Failed to record trip location' });
  }
}

/**
 * Returns only the active trip fields needed by the Admin live fleet map.
 */
async function listActiveTrips(req, res) {
  try {
    const includePoints = req.query.includePoints === 'true';

    const trips = await Trip.find({
      status: { $in: ['assigned', 'accepted', 'in_progress', 'arrived_drop'] },
    })
      .select(
        'tripCode from to driver vehicle status distanceKm currentLocation plannedPath startedAt advance freight'
      )
      .populate('driver', 'name phone')
      .populate('vehicle', 'number model')
      .sort({ updatedAt: -1 })
      .lean();

    const pointsByTrip = new Map();
    if (includePoints && trips.length > 0) {
      const tripIds = trips.map((t) => t._id);
      const allPoints = await RoutePoint.find({ trip: { $in: tripIds } })
        .select('trip location recordedAt')
        .sort({ recordedAt: 1 })
        .lean();

      for (const pt of allPoints) {
        const key = pt.trip.toString();
        const [lng, lat] = pt.location.coordinates || [0, 0];
        if (!pointsByTrip.has(key)) pointsByTrip.set(key, []);
        pointsByTrip.get(key).push({ lat, lng, recordedAt: pt.recordedAt });
      }
    }

    return res.json({
      trips: trips.map((t) => {
        const id = t._id.toString();
        return {
          id,
          tripCode: t.tripCode,
          from: t.from,
          to: t.to,
          status: t.status,
          distanceKm: t.distanceKm,
          currentLocation: t.currentLocation,
          plannedPath: t.plannedPath || [],
          startedAt: t.startedAt,
          advance: t.advance,
          freight: t.freight,
          driver: t.driver
            ? {
                id: t.driver._id.toString(),
                name: t.driver.name,
                phone: t.driver.phone,
              }
            : null,
          vehicle: t.vehicle
            ? {
                id: t.vehicle._id.toString(),
                number: t.vehicle.number,
                model: t.vehicle.model,
              }
            : null,
          ...(includePoints ? { routePoints: pointsByTrip.get(id) || [] } : {}),
        };
      }),
    });
  } catch (err) {
    console.error('[location] listActiveTrips error:', err.message);
    return res.status(500).json({ error: 'Failed to fetch active trips' });
  }
}

/**
 * Returns recorded RoutePoint breadcrumbs for a trip (optionally since a timestamp).
 */
async function getTripPoints(req, res) {
  try {
    const trip = await Trip.findById(req.params.id).select('driver');
    if (!trip) {
      return res.status(404).json({ error: 'Trip not found' });
    }

    if (
      req.user.role === 'driver' &&
      trip.driver.toString() !== req.user.id
    ) {
      return res.status(403).json({ error: 'Access denied to this trip' });
    }

    const query = { trip: trip._id };
    if (req.query.since) {
      const sinceDate = new Date(String(req.query.since));
      if (!Number.isNaN(sinceDate.getTime())) {
        query.recordedAt = { $gt: sinceDate };
      }
    }

    const points = await RoutePoint.find(query).sort({ recordedAt: 1 });
    return res.json({ points: points.map((p) => p.toPublicJSON()) });
  } catch (err) {
    console.error('[location] getTripPoints error:', err.message);
    return res.status(500).json({ error: 'Failed to load route points' });
  }
}

module.exports = {
  postTripLocation,
  listActiveTrips,
  getTripPoints,
};
