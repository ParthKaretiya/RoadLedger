require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const { Trip } = require('../models/Trip');
const RoutePoint = require('../models/RoutePoint');
const { Expense } = require('../models/Expense');
const { Alert } = require('../models/Alert');
const { haversineKm } = require('../utils/haversine');

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseArgs(argv) {
  const opts = { tripCode: null, delayMs: 6000, fast: false };
  for (const arg of argv) {
    if (arg.startsWith('--trip=')) opts.tripCode = arg.slice(7).trim();
    if (arg.startsWith('--delay=')) {
      const n = Number(arg.slice(8));
      if (Number.isFinite(n) && n >= 1000) opts.delayMs = n;
    }
    if (arg === '--fast') opts.delayMs = 1500;
  }
  return opts;
}

function buildWaypoints(trip) {
  if (Array.isArray(trip.plannedPath) && trip.plannedPath.length >= 2) {
    const path = trip.plannedPath.map((p) => ({ lat: p.lat, lng: p.lng }));
    if (typeof trip.to?.lat === 'number' && typeof trip.to?.lng === 'number') {
      path[path.length - 1] = { lat: trip.to.lat, lng: trip.to.lng };
    }
    return path;
  }

  const fLat = typeof trip.from?.lat === 'number' ? trip.from.lat : 23.0736;
  const fLng = typeof trip.from?.lng === 'number' ? trip.from.lng : 72.6626;
  const tLat = typeof trip.to?.lat === 'number' ? trip.to.lat : 22.2484;
  const tLng = typeof trip.to?.lng === 'number' ? trip.to.lng : 73.1886;

  const pts = [];
  const steps = 6;
  for (let i = 0; i < steps; i += 1) {
    const t = i / (steps - 1);
    pts.push({
      lat: Number((fLat + (tLat - fLat) * t).toFixed(6)),
      lng: Number((fLng + (tLng - fLng) * t).toFixed(6)),
    });
  }
  return pts;
}

/**
 * Streams a realistic live trip lifecycle into MongoDB while you record a demo video:
 * 1) Accepts & starts the target trip (default TR-5590, or most recent active/assigned trip)
 * 2) Streams highway GPS waypoints so the Admin Dashboard auto-focuses and moves live
 * 3) Injects a mid-route fuel receipt + off-route alert badge
 * 4) Triggers geofence arrival (`arrived_drop`) at the destination
 */
async function runLiveVideoDemo() {
  const opts = parseArgs(process.argv.slice(2));
  const ok = await connectDB();
  if (!ok) process.exit(1);

  let trip = null;
  if (opts.tripCode) {
    trip = await Trip.findOne({ tripCode: opts.tripCode });
  } else {
    trip =
      (await Trip.findOne({ tripCode: 'TR-5590' })) ||
      (await Trip.findOne({ status: { $in: ['assigned', 'accepted'] } }).sort({
        createdAt: -1,
      })) ||
      (await Trip.findOne({ status: 'in_progress' }).sort({ createdAt: -1 }));
  }

  if (!trip) {
    console.error('[demo:live] No eligible trip found. Run `npm run seed:demo` first.');
    await mongoose.disconnect();
    process.exit(1);
  }

  console.log(`\n[demo:live] Starting live video stream for ${trip.tripCode}:`);
  console.log(`            ${trip.from.address} -> ${trip.to.address}\n`);

  const waypoints = buildWaypoints(trip);

  // Clean existing points on this trip for a crisp playback
  await RoutePoint.deleteMany({ trip: trip._id });

  // Step 1: Move trip to accepted -> in_progress with first GPS ping
  if (trip.status === 'assigned') {
    trip.conditionPhotos = ['/uploads/demo-condition.png'];
    trip.acceptedAt = new Date();
    trip.statusHistory.push({
      status: 'accepted',
      changedAt: new Date(),
      changedBy: trip.driver,
      note: 'Accepted with vehicle condition photo',
    });
  }

  const startPt = waypoints[0];
  trip.status = 'in_progress';
  trip.startedAt = new Date();
  trip.distanceKm = 0;
  trip.currentLocation = {
    lat: startPt.lat,
    lng: startPt.lng,
    updatedAt: new Date(),
  };
  trip.statusHistory.push({
    status: 'in_progress',
    changedAt: new Date(),
    changedBy: trip.driver,
    note: 'Driver started live trip',
  });
  await trip.save();

  await RoutePoint.create({
    trip: trip._id,
    location: { type: 'Point', coordinates: [startPt.lng, startPt.lat] },
    accuracy: 8,
    speed: 14,
    recordedAt: new Date(),
  });
  console.log(
    `[demo:live] Step 1/${waypoints.length + 1}: ${trip.tripCode} is NOW IN_PROGRESS at pickup (${startPt.lat}, ${startPt.lng})`
  );

  // Step 2: Stream highway waypoints
  let prev = startPt;
  let injectedExpense = false;

  for (let i = 1; i < waypoints.length; i += 1) {
    await sleep(opts.delayMs);
    const pt = waypoints[i];
    const legKm = haversineKm(prev.lat, prev.lng, pt.lat, pt.lng);
    trip.distanceKm = Number((trip.distanceKm + legKm).toFixed(2));
    trip.currentLocation = {
      lat: pt.lat,
      lng: pt.lng,
      updatedAt: new Date(),
    };

    const isLast = i === waypoints.length - 1;
    if (isLast) {
      trip.status = 'arrived_drop';
      trip.arrivedAt = new Date();
      trip.statusHistory.push({
        status: 'arrived_drop',
        changedAt: new Date(),
        changedBy: trip.driver,
        note: 'Auto-marked arrived at drop geofence',
      });
    }

    await trip.save();
    await RoutePoint.create({
      trip: trip._id,
      location: { type: 'Point', coordinates: [pt.lng, pt.lat] },
      accuracy: 9,
      speed: 18,
      recordedAt: new Date(),
    });

    console.log(
      `[demo:live] Step ${i + 1}/${waypoints.length + 1}: ${trip.tripCode} moved to (${pt.lat}, ${pt.lng}) · ${trip.distanceKm} km${isLast ? ' [ARRIVED DROP]' : ''}`
    );

    // Inject a realistic fuel bill + live alert mid-route
    if (!injectedExpense && i === Math.floor(waypoints.length / 2)) {
      injectedExpense = true;
      const exp = await Expense.create({
        trip: trip._id,
        driver: trip.driver,
        type: 'petrol',
        amount: 2850,
        litres: 30,
        paymentMode: 'cash_advance',
        note: 'Expressway Diesel Refill',
        receiptUrl: '/uploads/demo-receipt.png',
        location: { lat: pt.lat, lng: pt.lng, accuracy: 12 },
        flags: {
          offRoute: true,
          offRouteKm: 18.4,
          lowConfidenceGps: false,
          mileageAlert: false,
          mileageNote: null,
        },
        capturedAt: new Date(),
      });

      await Alert.create({
        type: 'off_route_fuel',
        severity: 'warning',
        title: `Route deviation alert · ${trip.tripCode}`,
        message: `Diesel bill ₹2850 logged 18.4 km from planned expressway corridor.`,
        trip: trip._id,
        expense: exp._id,
        vehicle: trip.vehicle,
        driver: trip.driver,
        resolved: false,
      });

      console.log(
        `[demo:live] + Injected live fuel expense (₹2850) and alert on ${trip.tripCode}`
      );
    }

    prev = pt;
  }

  console.log(
    `\n[demo:live] Finished! ${trip.tripCode} has arrived at ${trip.to.address}.`
  );
  console.log(
    `[demo:live] Ready on camera: complete trip with POD photo or settle it in Admin Trip File.\n`
  );
  await mongoose.disconnect();
}

runLiveVideoDemo().catch(async (err) => {
  console.error('[demo:live] Error:', err);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
