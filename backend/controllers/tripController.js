const { Trip } = require('../models/Trip');
const User = require('../models/User');
const Vehicle = require('../models/Vehicle');
const { sendPushToUser, sendPushToAdmins } = require('../utils/push');
const { computeRoadRoute, geocodeBestMatch } = require('./geoController');

const ALLOWED_TRANSITIONS = {
  assigned: ['accepted', 'rejected'],
  accepted: ['in_progress'],
  in_progress: ['arrived_drop'],
  arrived_drop: ['completed'],
  completed: ['settled'],
  rejected: ['assigned'],
  settled: [],
};

const DRIVER_ALLOWED_TARGETS = new Set([
  'accepted',
  'rejected',
  'in_progress',
  'arrived_drop',
  'completed',
]);

const ADMIN_ALLOWED_TARGETS = new Set(['settled', 'assigned']);

function generateTripCode() {
  const num = Math.floor(1000 + Math.random() * 9000);
  const suffix = Date.now().toString().slice(-2);
  return `TR-${num}${suffix}`;
}

function parseLocationPoint(input, fallbackLabel) {
  if (!input) return null;
  if (typeof input === 'string') {
    const address = input.trim();
    return address ? { address, lat: null, lng: null } : null;
  }
  const address = String(input.address || '').trim();
  if (!address) return null;
  const lat =
    input.lat !== undefined && input.lat !== null && input.lat !== ''
      ? Number(input.lat)
      : null;
  const lng =
    input.lng !== undefined && input.lng !== null && input.lng !== ''
      ? Number(input.lng)
      : null;

  if (
    (lat !== null && !Number.isFinite(lat)) ||
    (lng !== null && !Number.isFinite(lng))
  ) {
    throw new Error(`Invalid coordinates for ${fallbackLabel}`);
  }

  return { address, lat, lng };
}

/**
 * Admin creates and assigns a trip to a driver and vehicle.
 */
async function createTrip(req, res) {
  try {
    const from = parseLocationPoint(req.body?.from, 'pickup');
    const to = parseLocationPoint(req.body?.to, 'drop');
    const driverId = req.body?.driverId;
    const vehicleId = req.body?.vehicleId;
    const freight = Number(req.body?.freight);
    const advance = Number(req.body?.advance ?? 0);
    const driverPay = Number(req.body?.driverPay ?? 0);
    const loadDescription = String(req.body?.loadDescription || '').trim();
    const deadline = req.body?.deadline ? new Date(req.body.deadline) : null;

    if (!from || !to || !driverId || !vehicleId) {
      return res.status(400).json({
        error: 'Pickup, drop, driver, and vehicle are required',
      });
    }

    if (
      !Number.isFinite(freight) ||
      freight < 0 ||
      !Number.isFinite(advance) ||
      advance < 0 ||
      !Number.isFinite(driverPay) ||
      driverPay < 0
    ) {
      return res.status(400).json({
        error: 'Freight, advance, and driverPay must be valid non-negative numbers',
      });
    }

    if (deadline && Number.isNaN(deadline.getTime())) {
      return res.status(400).json({ error: 'Invalid deadline date' });
    }

    const [driver, vehicle] = await Promise.all([
      User.findById(driverId),
      Vehicle.findById(vehicleId),
    ]);

    if (!driver || driver.role !== 'driver' || !driver.isActive) {
      return res.status(400).json({ error: 'Selected driver is invalid or inactive' });
    }

    if (!vehicle || !vehicle.isActive) {
      return res.status(400).json({ error: 'Selected vehicle is invalid or inactive' });
    }

    const activeConflict = await Trip.findOne({
      status: { $in: ['assigned', 'accepted', 'in_progress', 'arrived_drop'] },
      $or: [{ driver: driver._id }, { vehicle: vehicle._id }],
    }).select('tripCode driver vehicle status');

    if (activeConflict) {
      const sameDriver = activeConflict.driver.toString() === driver._id.toString();
      const sameVehicle = activeConflict.vehicle.toString() === vehicle._id.toString();
      const targetLabel =
        sameDriver && sameVehicle
          ? `${driver.name} and ${vehicle.number} are`
          : sameDriver
            ? `Driver ${driver.name} is`
            : `Vehicle ${vehicle.number} is`;
      return res.status(409).json({
        error: `${targetLabel} already assigned to active trip ${activeConflict.tripCode} (${activeConflict.status}).`,
      });
    }

    let plannedDistanceKm =
      req.body?.plannedDistanceKm !== undefined &&
      req.body?.plannedDistanceKm !== null
        ? Number(req.body.plannedDistanceKm)
        : null;
    let plannedDurationMinutes =
      req.body?.plannedDurationMinutes !== undefined &&
      req.body?.plannedDurationMinutes !== null
        ? Number(req.body.plannedDurationMinutes)
        : null;
    let plannedPath = Array.isArray(req.body?.plannedPath)
      ? req.body.plannedPath
      : [];

    // Auto-geocode if admin typed addresses without selecting coordinates from dropdown
    const [fromGeo, toGeo] = await Promise.all([
      from.lat === null || from.lng === null
        ? geocodeBestMatch(from.address)
        : null,
      to.lat === null || to.lng === null ? geocodeBestMatch(to.address) : null,
    ]);
    if (fromGeo) {
      from.lat = fromGeo.lat;
      from.lng = fromGeo.lng;
    }
    if (toGeo) {
      to.lat = toGeo.lat;
      to.lng = toGeo.lng;
    }

    if (
      (plannedDistanceKm === null || plannedPath.length < 2) &&
      typeof from.lat === 'number' &&
      typeof from.lng === 'number' &&
      typeof to.lat === 'number' &&
      typeof to.lng === 'number'
    ) {
      const computed = await computeRoadRoute(
        from.lat,
        from.lng,
        to.lat,
        to.lng
      );
      plannedDistanceKm = computed.distanceKm;
      plannedDurationMinutes = computed.durationMinutes;
      plannedPath = computed.path;
    }

    const trip = await Trip.create({
      tripCode: generateTripCode(),
      from,
      to,
      loadDescription,
      deadline,
      driver: driver._id,
      vehicle: vehicle._id,
      freight,
      advance,
      driverPay,
      plannedDistanceKm: Number.isFinite(plannedDistanceKm)
        ? plannedDistanceKm
        : null,
      plannedDurationMinutes: Number.isFinite(plannedDurationMinutes)
        ? plannedDurationMinutes
        : null,
      plannedPath,
      status: 'assigned',
      statusHistory: [
        {
          status: 'assigned',
          changedAt: new Date(),
          changedBy: req.user.id,
          note: `Assigned to ${driver.name} (${vehicle.number})`,
        },
      ],
    });

    await trip.populate([
      { path: 'driver', select: 'name phone' },
      { path: 'vehicle', select: 'number model avgKmPerL' },
    ]);

    sendPushToUser(driver._id, {
      title: `New Trip Assigned · ${trip.tripCode}`,
      body: `${from.address} → ${to.address} (Advance ₹${advance})`,
      data: { tripId: trip._id.toString(), type: 'new_trip' },
    });

    return res.status(201).json({ trip: trip.toPublicJSON('admin') });
  } catch (err) {
    console.error('[trips] create error:', err.message);
    return res.status(400).json({ error: err.message || 'Failed to create trip' });
  }
}

/**
 * Admin lists all trips with optional status filter.
 */
async function listTrips(req, res) {
  try {
    const filter = {};
    if (req.query.status && req.query.status !== 'all') {
      if (req.query.status === 'active') {
        filter.status = { $in: ['assigned', 'accepted', 'in_progress', 'arrived_drop'] };
      } else {
        filter.status = String(req.query.status);
      }
    }

    const trips = await Trip.find(filter)
      .populate('driver', 'name phone')
      .populate('vehicle', 'number model avgKmPerL')
      .sort({ createdAt: -1 });

    return res.json({
      trips: trips.map((t) => t.toPublicJSON('admin')),
    });
  } catch (err) {
    console.error('[trips] list error:', err.message);
    return res.status(500).json({ error: 'Failed to fetch trips' });
  }
}

/**
 * Driver lists trips assigned to the authenticated driver.
 */
async function listMyTrips(req, res) {
  try {
    const trips = await Trip.find({ driver: req.user.id })
      .populate('driver', 'name phone')
      .populate('vehicle', 'number model avgKmPerL')
      .sort({ createdAt: -1 });

    return res.json({
      trips: trips.map((t) => t.toPublicJSON('driver')),
    });
  } catch (err) {
    console.error('[trips] mine error:', err.message);
    return res.status(500).json({ error: 'Failed to fetch assigned trips' });
  }
}

/**
 * Returns a single trip file (restricted to admin or the assigned driver).
 */
async function getTripById(req, res) {
  try {
    const trip = await Trip.findById(req.params.id)
      .populate('driver', 'name phone')
      .populate('vehicle', 'number model avgKmPerL');

    if (!trip) {
      return res.status(404).json({ error: 'Trip not found' });
    }

    const driverId = trip.driver?._id?.toString() || trip.driver?.toString();
    if (req.user.role === 'driver' && driverId !== req.user.id) {
      return res.status(403).json({ error: 'Access denied to this trip' });
    }

    return res.json({ trip: trip.toPublicJSON(req.user.role) });
  } catch (err) {
    console.error('[trips] getById error:', err.message);
    return res.status(500).json({ error: 'Failed to fetch trip details' });
  }
}

/**
 * Updates trip status while enforcing the state machine, role ownership,
 * and required vehicle condition / proof-of-delivery photos.
 */
async function updateTripStatus(req, res) {
  try {
    const nextStatus = String(req.body?.status || '').trim();
    const note = req.body?.note ? String(req.body.note).trim() : null;
    const rejectionReason = req.body?.rejectionReason
      ? String(req.body.rejectionReason).trim()
      : null;

    if (!nextStatus) {
      return res.status(400).json({ error: 'Target status is required' });
    }

    const trip = await Trip.findById(req.params.id);

    if (!trip) {
      return res.status(404).json({ error: 'Trip not found' });
    }

    const driverId = trip.driver?.toString();

    if (req.user.role === 'driver') {
      if (driverId !== req.user.id) {
        return res.status(403).json({ error: 'You are not assigned to this trip' });
      }
      if (!DRIVER_ALLOWED_TARGETS.has(nextStatus)) {
        return res.status(403).json({
          error: `Drivers cannot set trip status to "${nextStatus}"`,
        });
      }
    } else if (req.user.role === 'admin') {
      if (!ADMIN_ALLOWED_TARGETS.has(nextStatus)) {
        return res.status(403).json({
          error: `Admins cannot transition trip directly to "${nextStatus}"`,
        });
      }
    }

    const allowedNext = ALLOWED_TRANSITIONS[trip.status] || [];
    if (!allowedNext.includes(nextStatus)) {
      return res.status(400).json({
        error: `Invalid status transition from "${trip.status}" to "${nextStatus}"`,
      });
    }

    const uploadedUrls = Array.isArray(req.files)
      ? req.files.map((f) => `/uploads/${f.filename}`)
      : [];

    if (nextStatus === 'accepted') {
      if (uploadedUrls.length === 0 && trip.conditionPhotos.length === 0) {
        return res.status(400).json({
          error: 'At least one vehicle condition photo is required before accepting',
        });
      }
      if (uploadedUrls.length > 0) {
        trip.conditionPhotos.push(...uploadedUrls);
      }
      trip.acceptedAt = new Date();
      trip.rejectionReason = null;
    }

    if (nextStatus === 'rejected') {
      trip.rejectedAt = new Date();
      trip.rejectionReason = rejectionReason || note || 'Rejected by driver';
    }

    if (nextStatus === 'assigned') {
      // Re-assigning a rejected trip
      if (req.body?.driverId) {
        const newDriver = await User.findById(req.body.driverId);
        if (!newDriver || newDriver.role !== 'driver' || !newDriver.isActive) {
          return res.status(400).json({ error: 'Invalid driver for reassignment' });
        }
        trip.driver = newDriver._id;
      }
      trip.rejectionReason = null;
    }

    if (nextStatus === 'in_progress') {
      trip.startedAt = new Date();
    }

    if (nextStatus === 'arrived_drop') {
      trip.arrivedAt = new Date();
    }

    if (nextStatus === 'completed') {
      if (uploadedUrls.length === 0 && !trip.podPhotoUrl) {
        return res.status(400).json({
          error: 'Proof-of-delivery (POD) photo is required before completing',
        });
      }
      if (uploadedUrls.length > 0) {
        trip.podPhotoUrl = uploadedUrls[0];
      }
      trip.completedAt = new Date();
    }

    if (nextStatus === 'settled') {
      trip.settledAt = new Date();
    }

    trip.status = nextStatus;
    trip.statusHistory.push({
      status: nextStatus,
      changedAt: new Date(),
      changedBy: req.user.id,
      note:
        note ||
        (nextStatus === 'rejected'
          ? trip.rejectionReason
          : `Moved to ${nextStatus}`),
    });

    await trip.save();
    await trip.populate([
      { path: 'driver', select: 'name phone' },
      { path: 'vehicle', select: 'number model avgKmPerL' },
    ]);

    if (nextStatus === 'accepted') {
      sendPushToAdmins({
        title: `Trip Accepted · ${trip.tripCode}`,
        body: `${trip.driver?.name || 'Driver'} accepted the trip with condition photos.`,
        data: { tripId: trip._id.toString(), type: 'trip_accepted' },
      }).catch(() => {});
    } else if (nextStatus === 'arrived_drop') {
      sendPushToAdmins({
        title: `Driver Reached Drop · ${trip.tripCode}`,
        body: `${trip.driver?.name || 'Driver'} arrived at ${trip.to.address}.`,
        data: { tripId: trip._id.toString(), type: 'trip_arrived' },
      }).catch(() => {});
    } else if (nextStatus === 'assigned') {
      sendPushToUser(trip.driver?._id || trip.driver, {
        title: `Trip Reassigned · ${trip.tripCode}`,
        body: `${trip.from.address} → ${trip.to.address}`,
        data: { tripId: trip._id.toString(), type: 'new_trip' },
      }).catch(() => {});
    }

    return res.json({ trip: trip.toPublicJSON(req.user.role) });
  } catch (err) {
    console.error('[trips] status error:', err.message);
    return res.status(500).json({ error: 'Failed to update trip status' });
  }
}

module.exports = {
  ALLOWED_TRANSITIONS,
  createTrip,
  listTrips,
  listMyTrips,
  getTripById,
  updateTripStatus,
};
