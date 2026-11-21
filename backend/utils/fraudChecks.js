const RoutePoint = require('../models/RoutePoint');
const { Expense } = require('../models/Expense');
const { haversineKm } = require('./haversine');

const OFF_ROUTE_KM_THRESHOLD = 5;
const LOW_GPS_ACCURACY_METERS = 150;
const MILEAGE_TOLERANCE_RATIO = 0.7;

/**
 * Checks whether a petrol bill's coordinates are off the trip's recorded route
 * using MongoDB's $geoNear query on the RoutePoint 2dsphere index.
 */
async function checkOffRouteFuel({ trip, lat, lng, accuracy }) {
  const lowConfidenceGps =
    typeof accuracy === 'number' && accuracy > LOW_GPS_ACCURACY_METERS;

  if (typeof lat !== 'number' || typeof lng !== 'number') {
    return {
      offRoute: false,
      offRouteKm: null,
      lowConfidenceGps: true,
    };
  }

  let nearestKm = null;

  // Query RoutePoint 2dsphere index scoped to this trip
  const nearestPoints = await RoutePoint.aggregate([
    {
      $geoNear: {
        near: { type: 'Point', coordinates: [lng, lat] },
        distanceField: 'distanceMeters',
        query: { trip: trip._id },
        spherical: true,
      },
    },
    { $limit: 1 },
  ]);

  if (nearestPoints.length > 0) {
    nearestKm = Number((nearestPoints[0].distanceMeters / 1000).toFixed(2));
  } else if (
    trip.currentLocation &&
    typeof trip.currentLocation.lat === 'number' &&
    typeof trip.currentLocation.lng === 'number'
  ) {
    nearestKm = Number(
      haversineKm(
        lat,
        lng,
        trip.currentLocation.lat,
        trip.currentLocation.lng
      ).toFixed(2)
    );
  } else if (
    trip.from &&
    typeof trip.from.lat === 'number' &&
    typeof trip.from.lng === 'number'
  ) {
    nearestKm = Number(
      haversineKm(lat, lng, trip.from.lat, trip.from.lng).toFixed(2)
    );
  }

  const offRoute =
    nearestKm !== null && nearestKm > OFF_ROUTE_KM_THRESHOLD;

  return {
    offRoute,
    offRouteKm: nearestKm,
    lowConfidenceGps,
  };
}

/**
 * Compares total petrol claimed on a trip against distanceKm / vehicle.avgKmPerL
 * and returns a soft alert payload if consumption is significantly worse than expected.
 */
async function checkMileageAnomaly({ trip, vehicle, addedLitres }) {
  if (
    !vehicle ||
    !vehicle.avgKmPerL ||
    !Number.isFinite(addedLitres) ||
    addedLitres <= 0 ||
    trip.distanceKm < 5
  ) {
    return { mileageAlert: false, mileageNote: null };
  }

  const previousFuel = await Expense.find({
    trip: trip._id,
    type: 'petrol',
  }).select('litres');

  const priorLitres = previousFuel.reduce(
    (sum, item) => sum + (Number(item.litres) || 0),
    0
  );
  const totalLitres = priorLitres + addedLitres;
  if (totalLitres <= 0) {
    return { mileageAlert: false, mileageNote: null };
  }

  const actualKmPerL = trip.distanceKm / totalLitres;
  const minExpectedKmPerL = vehicle.avgKmPerL * MILEAGE_TOLERANCE_RATIO;

  if (actualKmPerL < minExpectedKmPerL) {
    return {
      mileageAlert: true,
      mileageNote: `Trip mileage ${actualKmPerL.toFixed(2)} km/L is below vehicle norm (${vehicle.avgKmPerL} km/L) across ${trip.distanceKm.toFixed(1)} km / ${totalLitres.toFixed(1)} L.`,
    };
  }

  return { mileageAlert: false, mileageNote: null };
}

module.exports = {
  OFF_ROUTE_KM_THRESHOLD,
  LOW_GPS_ACCURACY_METERS,
  MILEAGE_TOLERANCE_RATIO,
  checkOffRouteFuel,
  checkMileageAnomaly,
};
