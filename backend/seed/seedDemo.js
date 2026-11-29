require('dotenv').config();
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const User = require('../models/User');
const Vehicle = require('../models/Vehicle');
const { Trip } = require('../models/Trip');
const RoutePoint = require('../models/RoutePoint');
const { Expense } = require('../models/Expense');
const { Alert } = require('../models/Alert');

/**
 * Generates a minimal valid solid-color PNG buffer using Node built-in zlib
 * so seeded receipt, condition, and POD image URLs render cleanly without 404s.
 */
function createSolidPng(width, height, [r, g, b]) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  function crc32(buf) {
    let crc = 0xffffffff;
    for (let i = 0; i < buf.length; i += 1) {
      crc ^= buf[i];
      for (let j = 0; j < 8; j += 1) {
        crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
      }
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function makeChunk(type, data) {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const typeBuf = Buffer.from(type, 'ascii');
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
    return Buffer.concat([len, typeBuf, data, crcBuf]);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const rowSize = 1 + width * 3;
  const raw = Buffer.alloc(rowSize * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * rowSize;
    raw[rowStart] = 0; // no filter
    for (let x = 0; x < width; x += 1) {
      const px = rowStart + 1 + x * 3;
      raw[px] = r;
      raw[px + 1] = g;
      raw[px + 2] = b;
    }
  }

  const idat = zlib.deflateSync(raw);
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', idat),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function resetUploadsWithDemoImages() {
  const uploadsDir = path.join(__dirname, '..', 'uploads');
  fs.mkdirSync(uploadsDir, { recursive: true });

  for (const file of fs.readdirSync(uploadsDir)) {
    fs.unlinkSync(path.join(uploadsDir, file));
  }

  fs.writeFileSync(
    path.join(uploadsDir, 'demo-condition.png'),
    createSolidPng(320, 200, [30, 64, 175])
  );
  fs.writeFileSync(
    path.join(uploadsDir, 'demo-pod.png'),
    createSolidPng(320, 200, [5, 150, 105])
  );
  fs.writeFileSync(
    path.join(uploadsDir, 'demo-receipt.png'),
    createSolidPng(240, 300, [217, 119, 6])
  );
}

function daysFromNow(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d;
}

function hoursAgo(hours) {
  return new Date(Date.now() - hours * 60 * 60 * 1000);
}

async function seedDemo() {
  const connected = await connectDB();
  if (!connected) process.exit(1);

  console.log('[seed:demo] Clearing existing data...');
  await Promise.all([
    RoutePoint.deleteMany({}),
    Expense.deleteMany({}),
    Alert.deleteMany({}),
    Trip.deleteMany({}),
    Vehicle.deleteMany({}),
    User.deleteMany({}),
  ]);

  resetUploadsWithDemoImages();

  const [adminHash, driverHash] = await Promise.all([
    bcrypt.hash('admin123', 10),
    bcrypt.hash('driver123', 10),
  ]);

  console.log('[seed:demo] Creating users...');
  const [owner, vikram, suresh, manpreet, arjun, rohan] = await User.create([
    {
      name: 'Rajesh Deshmukh',
      phone: '9999999999',
      passwordHash: adminHash,
      role: 'admin',
      isActive: true,
    },
    {
      name: 'Vikram Patel',
      phone: '8888888888',
      passwordHash: driverHash,
      role: 'driver',
      licensePhotoUrl: '/uploads/demo-condition.png',
      isActive: true,
    },
    {
      name: 'Suresh Yadav',
      phone: '9823011223',
      passwordHash: driverHash,
      role: 'driver',
      licensePhotoUrl: '/uploads/demo-condition.png',
      isActive: true,
    },
    {
      name: 'Manpreet Singh',
      phone: '9811445566',
      passwordHash: driverHash,
      role: 'driver',
      licensePhotoUrl: '/uploads/demo-condition.png',
      isActive: true,
    },
    {
      name: 'Arjun Nair',
      phone: '9845099887',
      passwordHash: driverHash,
      role: 'driver',
      isActive: true,
    },
    {
      name: 'Rohan Kulkarni',
      phone: '9890123456',
      passwordHash: driverHash,
      role: 'driver',
      licensePhotoUrl: '/uploads/demo-condition.png',
      isActive: true,
    },
  ]);

  console.log('[seed:demo] Creating vehicles...');
  const [truck1, truck2, truck3, truck4, truck5] = await Vehicle.create([
    {
      number: 'MH12TR4821',
      model: 'Tata Prima 5530.S',
      avgKmPerL: 4.2,
      serviceDue: daysFromNow(45),
      insuranceDue: daysFromNow(180),
      isActive: true,
    },
    {
      number: 'GJ05BX9034',
      model: 'Ashok Leyland 4825',
      avgKmPerL: 4.5,
      serviceDue: daysFromNow(5), // triggers upcoming service reminder
      insuranceDue: daysFromNow(210),
      isActive: true,
    },
    {
      number: 'KA01HG7712',
      model: 'BharatBenz 5528TT',
      avgKmPerL: 4.0,
      serviceDue: daysFromNow(60),
      insuranceDue: daysFromNow(120),
      isActive: true,
    },
    {
      number: 'DL1GC5590',
      model: 'Eicher Pro 6048',
      avgKmPerL: 4.8,
      serviceDue: daysFromNow(30),
      insuranceDue: daysFromNow(90),
      isActive: true,
    },
    {
      number: 'RJ14GC6105',
      model: 'Volvo FM 460',
      avgKmPerL: 3.9,
      serviceDue: daysFromNow(55),
      insuranceDue: daysFromNow(240),
      isActive: true,
    },
  ]);

  console.log('[seed:demo] Creating trips...');

  // Trip 1: Active in_progress (Vikram Patel) Pune -> JNPT Mumbai
  const trip1 = await Trip.create({
    tripCode: 'TR-4821',
    from: { address: 'Chakan MIDC, Pune', lat: 18.7606, lng: 73.8636 },
    to: { address: 'JNPT Container Yard, Navi Mumbai', lat: 18.9499, lng: 72.9512 },
    loadDescription: 'Automotive Forgings - 18 Ton',
    deadline: daysFromNow(1),
    driver: vikram._id,
    vehicle: truck1._id,
    freight: 22000,
    advance: 6000,
    driverPay: 3500,
    status: 'in_progress',
    conditionPhotos: ['/uploads/demo-condition.png'],
    distanceKm: 112.4,
    plannedDistanceKm: 132.0,
    plannedDurationMinutes: 165,
    plannedPath: [
      { lat: 18.7606, lng: 73.8636 },
      { lat: 18.7376, lng: 73.6758 },
      { lat: 18.7557, lng: 73.4072 },
      { lat: 18.7885, lng: 73.3456 },
      { lat: 18.8266, lng: 73.2683 },
      { lat: 18.9894, lng: 73.1175 },
      { lat: 18.965, lng: 73.02 },
      { lat: 18.9499, lng: 72.9512 },
    ],
    currentLocation: { lat: 18.9894, lng: 73.1175, updatedAt: hoursAgo(0.01) },
    acceptedAt: hoursAgo(5),
    startedAt: hoursAgo(4),
    statusHistory: [
      { status: 'assigned', changedAt: hoursAgo(6), changedBy: owner._id, note: 'Assigned to Vikram Patel (MH12TR4821)' },
      { status: 'accepted', changedAt: hoursAgo(5), changedBy: vikram._id, note: 'Accepted with 1 condition photo(s)' },
      { status: 'in_progress', changedAt: hoursAgo(4), changedBy: vikram._id, note: 'Moved to in_progress' },
    ],
  });

  // Trip 2: Active in_progress (Suresh Yadav) Surat -> Bhiwandi
  const trip2 = await Trip.create({
    tripCode: 'TR-9034',
    from: { address: 'Hazira Port, Surat', lat: 21.1161, lng: 72.6427 },
    to: { address: 'Bhiwandi Logistics Park, MH', lat: 19.2813, lng: 73.0483 },
    loadDescription: 'Textile Bales - 15 Ton',
    deadline: daysFromNow(1),
    driver: suresh._id,
    vehicle: truck2._id,
    freight: 28500,
    advance: 7500,
    driverPay: 4200,
    status: 'in_progress',
    conditionPhotos: ['/uploads/demo-condition.png'],
    distanceKm: 234.8,
    plannedDistanceKm: 268.0,
    plannedDurationMinutes: 310,
    plannedPath: [
      { lat: 21.1161, lng: 72.6427 },
      { lat: 20.9467, lng: 72.928 },
      { lat: 20.5992, lng: 72.9342 },
      { lat: 20.3893, lng: 72.9106 },
      { lat: 19.7235, lng: 72.912 },
      { lat: 19.3919, lng: 72.8397 },
      { lat: 19.32, lng: 72.95 },
      { lat: 19.2813, lng: 73.0483 },
    ],
    currentLocation: { lat: 19.3919, lng: 72.8397, updatedAt: hoursAgo(0.02) },
    acceptedAt: hoursAgo(8),
    startedAt: hoursAgo(7),
    statusHistory: [
      { status: 'assigned', changedAt: hoursAgo(9), changedBy: owner._id, note: 'Assigned to Suresh Yadav (GJ05BX9034)' },
      { status: 'accepted', changedAt: hoursAgo(8), changedBy: suresh._id, note: 'Accepted with 1 condition photo(s)' },
      { status: 'in_progress', changedAt: hoursAgo(7), changedBy: suresh._id, note: 'Moved to in_progress' },
    ],
  });

  // Trip 3: Active in_progress (Manpreet Singh) Nashik -> Thane
  const trip3 = await Trip.create({
    tripCode: 'TR-7712',
    from: { address: 'Ambad MIDC, Nashik', lat: 19.9579, lng: 73.7336 },
    to: { address: 'Ghodbunder Depot, Thane', lat: 19.2403, lng: 72.9776 },
    loadDescription: 'Pharma Crates - 10 Ton',
    deadline: daysFromNow(1),
    driver: manpreet._id,
    vehicle: truck3._id,
    freight: 19000,
    advance: 5000,
    driverPay: 3000,
    status: 'in_progress',
    conditionPhotos: ['/uploads/demo-condition.png'],
    distanceKm: 138.2,
    plannedDistanceKm: 152.0,
    plannedDurationMinutes: 190,
    plannedPath: [
      { lat: 19.9579, lng: 73.7336 },
      { lat: 19.6967, lng: 73.5629 },
      { lat: 19.6484, lng: 73.4748 },
      { lat: 19.4526, lng: 73.3304 },
      { lat: 19.2952, lng: 73.0631 },
      { lat: 19.2403, lng: 72.9776 },
    ],
    currentLocation: { lat: 19.2952, lng: 73.0631, updatedAt: hoursAgo(0.02) },
    acceptedAt: hoursAgo(4.5),
    startedAt: hoursAgo(3.5),
    statusHistory: [
      { status: 'assigned', changedAt: hoursAgo(5.5), changedBy: owner._id, note: 'Assigned to Manpreet Singh (KA01HG7712)' },
      { status: 'accepted', changedAt: hoursAgo(4.5), changedBy: manpreet._id, note: 'Accepted with 1 condition photo(s)' },
      { status: 'in_progress', changedAt: hoursAgo(3.5), changedBy: manpreet._id, note: 'Moved to in_progress' },
    ],
  });

  // Trip 4: Newly assigned (Arjun Nair) Ahmedabad -> Vadodara
  await Trip.create({
    tripCode: 'TR-5590',
    from: { address: 'Naroda GIDC, Ahmedabad', lat: 23.0736, lng: 72.6626 },
    to: { address: 'Makarpura Estate, Vadodara', lat: 22.2484, lng: 73.1886 },
    loadDescription: 'Industrial Valves - 12 Ton',
    deadline: daysFromNow(2),
    driver: arjun._id,
    vehicle: truck4._id,
    freight: 14500,
    advance: 3500,
    driverPay: 2200,
    plannedDistanceKm: 112.5,
    plannedDurationMinutes: 135,
    plannedPath: [
      { lat: 23.0736, lng: 72.6626 },
      { lat: 22.8852, lng: 72.7351 },
      { lat: 22.6916, lng: 72.8634 },
      { lat: 22.4956, lng: 73.0124 },
      { lat: 22.3072, lng: 73.1812 },
      { lat: 22.2484, lng: 73.1886 },
    ],
    status: 'assigned',
    statusHistory: [
      { status: 'assigned', changedAt: hoursAgo(1), changedBy: owner._id, note: 'Assigned to Arjun Nair (DL1GC5590)' },
    ],
  });

  // Trip 5: Settled (Vikram Patel) Bengaluru -> Hosur
  const trip5 = await Trip.create({
    tripCode: 'TR-3104',
    from: { address: 'Peenya Industrial Area, Bengaluru', lat: 13.0285, lng: 77.5197 },
    to: { address: 'SIPCOT Phase 2, Hosur', lat: 12.7409, lng: 77.8253 },
    loadDescription: 'CNC Machine Parts - 8 Ton',
    deadline: hoursAgo(48),
    driver: vikram._id,
    vehicle: truck1._id,
    freight: 16000,
    advance: 4000,
    driverPay: 2500,
    status: 'settled',
    conditionPhotos: ['/uploads/demo-condition.png'],
    podPhotoUrl: '/uploads/demo-pod.png',
    distanceKm: 64.5,
    currentLocation: { lat: 12.7409, lng: 77.8253, updatedAt: hoursAgo(60) },
    acceptedAt: hoursAgo(65),
    startedAt: hoursAgo(64),
    arrivedAt: hoursAgo(61),
    completedAt: hoursAgo(60),
    settledAt: hoursAgo(50),
    statusHistory: [
      { status: 'assigned', changedAt: hoursAgo(66), changedBy: owner._id, note: 'Assigned to Vikram Patel (MH12TR4821)' },
      { status: 'accepted', changedAt: hoursAgo(65), changedBy: vikram._id, note: 'Accepted with 1 condition photo(s)' },
      { status: 'in_progress', changedAt: hoursAgo(64), changedBy: vikram._id, note: 'Moved to in_progress' },
      { status: 'arrived_drop', changedAt: hoursAgo(61), changedBy: vikram._id, note: 'Auto-marked arrived at drop geofence' },
      { status: 'completed', changedAt: hoursAgo(60), changedBy: vikram._id, note: 'Proof of delivery captured' },
      { status: 'settled', changedAt: hoursAgo(50), changedBy: owner._id, note: 'Settled by owner' },
    ],
  });

  // Trip 6: Completed awaiting settlement (Suresh Yadav) Indore -> Pune
  const trip6 = await Trip.create({
    tripCode: 'TR-6289',
    from: { address: 'Pithampur SEZ, Indore', lat: 22.613, lng: 75.6763 },
    to: { address: 'Ranjangaon MIDC, Pune', lat: 18.7544, lng: 74.2489 },
    loadDescription: 'Steel Coils - 20 Ton',
    deadline: hoursAgo(10),
    driver: suresh._id,
    vehicle: truck2._id,
    freight: 46000,
    advance: 12000,
    driverPay: 6800,
    status: 'completed',
    conditionPhotos: ['/uploads/demo-condition.png'],
    podPhotoUrl: '/uploads/demo-pod.png',
    distanceKm: 582.0,
    currentLocation: { lat: 18.7544, lng: 74.2489, updatedAt: hoursAgo(14) },
    acceptedAt: hoursAgo(36),
    startedAt: hoursAgo(34),
    arrivedAt: hoursAgo(15),
    completedAt: hoursAgo(14),
    statusHistory: [
      { status: 'assigned', changedAt: hoursAgo(38), changedBy: owner._id, note: 'Assigned to Suresh Yadav (GJ05BX9034)' },
      { status: 'accepted', changedAt: hoursAgo(36), changedBy: suresh._id, note: 'Accepted with 1 condition photo(s)' },
      { status: 'in_progress', changedAt: hoursAgo(34), changedBy: suresh._id, note: 'Moved to in_progress' },
      { status: 'arrived_drop', changedAt: hoursAgo(15), changedBy: suresh._id, note: 'Moved to arrived_drop' },
      { status: 'completed', changedAt: hoursAgo(14), changedBy: suresh._id, note: 'Proof of delivery captured' },
    ],
  });

  // Trip 7: Settled (Manpreet Singh) Hyderabad -> Nagpur
  const trip7 = await Trip.create({
    tripCode: 'TR-7415',
    from: { address: 'Patancheru Industrial Estate, Hyderabad', lat: 17.5326, lng: 78.2642 },
    to: { address: 'Hingna MIDC, Nagpur', lat: 21.0964, lng: 78.9838 },
    loadDescription: 'Solar Inverter Racks - 16 Ton',
    deadline: hoursAgo(80),
    driver: manpreet._id,
    vehicle: truck3._id,
    freight: 42000,
    advance: 11000,
    driverPay: 6200,
    status: 'settled',
    conditionPhotos: ['/uploads/demo-condition.png'],
    podPhotoUrl: '/uploads/demo-pod.png',
    distanceKm: 504.0,
    currentLocation: { lat: 21.0964, lng: 78.9838, updatedAt: hoursAgo(90) },
    acceptedAt: hoursAgo(110),
    startedAt: hoursAgo(108),
    arrivedAt: hoursAgo(91),
    completedAt: hoursAgo(90),
    settledAt: hoursAgo(82),
    statusHistory: [
      { status: 'assigned', changedAt: hoursAgo(112), changedBy: owner._id, note: 'Assigned to Manpreet Singh (KA01HG7712)' },
      { status: 'accepted', changedAt: hoursAgo(110), changedBy: manpreet._id, note: 'Accepted with 1 condition photo(s)' },
      { status: 'in_progress', changedAt: hoursAgo(108), changedBy: manpreet._id, note: 'Moved to in_progress' },
      { status: 'arrived_drop', changedAt: hoursAgo(91), changedBy: manpreet._id, note: 'Moved to arrived_drop' },
      { status: 'completed', changedAt: hoursAgo(90), changedBy: manpreet._id, note: 'Proof of delivery captured' },
      { status: 'settled', changedAt: hoursAgo(82), changedBy: owner._id, note: 'Settled by owner' },
    ],
  });

  // Trip 8: Settled (Rohan Kulkarni - currently free for new assignments) Jaipur -> Kishangarh
  await Trip.create({
    tripCode: 'TR-8240',
    from: { address: 'Vishwakarma Industrial Area, Jaipur', lat: 26.9896, lng: 75.7812 },
    to: { address: 'RIICO Marble Hub, Kishangarh', lat: 26.5784, lng: 74.8535 },
    loadDescription: 'Marble Slabs - 22 Ton',
    deadline: hoursAgo(96),
    driver: rohan._id,
    vehicle: truck5._id,
    freight: 19500,
    advance: 4500,
    driverPay: 2800,
    status: 'settled',
    conditionPhotos: ['/uploads/demo-condition.png'],
    podPhotoUrl: '/uploads/demo-pod.png',
    distanceKm: 112.0,
    currentLocation: { lat: 26.5784, lng: 74.8535, updatedAt: hoursAgo(100) },
    acceptedAt: hoursAgo(124),
    startedAt: hoursAgo(122),
    arrivedAt: hoursAgo(101),
    completedAt: hoursAgo(100),
    settledAt: hoursAgo(92),
    statusHistory: [
      { status: 'assigned', changedAt: hoursAgo(126), changedBy: owner._id, note: 'Assigned to Rohan Kulkarni (RJ14GC6105)' },
      { status: 'accepted', changedAt: hoursAgo(124), changedBy: rohan._id, note: 'Accepted with 1 condition photo(s)' },
      { status: 'in_progress', changedAt: hoursAgo(122), changedBy: rohan._id, note: 'Moved to in_progress' },
      { status: 'arrived_drop', changedAt: hoursAgo(101), changedBy: rohan._id, note: 'Moved to arrived_drop' },
      { status: 'completed', changedAt: hoursAgo(100), changedBy: rohan._id, note: 'Proof of delivery captured' },
      { status: 'settled', changedAt: hoursAgo(92), changedBy: owner._id, note: 'Settled by owner' },
    ],
  });

  console.log('[seed:demo] Creating route breadcrumbs...');
  const trip1Coords = [
    [73.8636, 18.7606],
    [73.6758, 18.7376],
    [73.4072, 18.7557],
    [73.3456, 18.7885],
    [73.2683, 18.8266],
    [73.1175, 18.9894],
  ];
  const trip2Coords = [
    [72.6427, 21.1161],
    [72.928, 20.9467],
    [72.9342, 20.5992],
    [72.9106, 20.3893],
    [72.912, 19.7235],
    [72.8397, 19.3919],
  ];
  const trip3Coords = [
    [73.7336, 19.9579],
    [73.5629, 19.6967],
    [73.4748, 19.6484],
    [73.3304, 19.4526],
    [73.0631, 19.2952],
  ];

  const routePointDocs = [
    ...trip1Coords.map((coords, i) => ({
      trip: trip1._id,
      location: { type: 'Point', coordinates: coords },
      accuracy: 10,
      speed: 15,
      recordedAt: hoursAgo(4 - i * 0.6),
    })),
    ...trip2Coords.map((coords, i) => ({
      trip: trip2._id,
      location: { type: 'Point', coordinates: coords },
      accuracy: 12,
      speed: 17,
      recordedAt: hoursAgo(7 - i * 1.1),
    })),
    ...trip3Coords.map((coords, i) => ({
      trip: trip3._id,
      location: { type: 'Point', coordinates: coords },
      accuracy: 11,
      speed: 14,
      recordedAt: hoursAgo(3.5 - i * 0.7),
    })),
  ];
  await RoutePoint.insertMany(routePointDocs);

  console.log('[seed:demo] Creating expenses and alerts...');
  const [flaggedFuelExp] = await Expense.create([
    // Trip 1 (includes 1 flagged off-route petrol bill)
    {
      trip: trip1._id,
      driver: vikram._id,
      type: 'petrol',
      amount: 1900,
      litres: 20,
      paymentMode: 'cash_advance',
      note: 'Highway Fuel Station (Off-Route)',
      receiptUrl: '/uploads/demo-receipt.png',
      location: { lat: 19.28, lng: 73.45, accuracy: 14 },
      flags: {
        offRoute: true,
        offRouteKm: 38.2,
        lowConfidenceGps: false,
        mileageAlert: false,
        mileageNote: null,
      },
      capturedAt: hoursAgo(1.2),
    },
    {
      trip: trip1._id,
      driver: vikram._id,
      type: 'petrol',
      amount: 2400,
      litres: 25.5,
      paymentMode: 'cash_advance',
      note: 'HPCL Express Pump, Khopoli',
      receiptUrl: '/uploads/demo-receipt.png',
      location: { lat: 18.7885, lng: 73.3456, accuracy: 9 },
      flags: { offRoute: false, offRouteKm: 0.1, lowConfidenceGps: false, mileageAlert: false, mileageNote: null },
      capturedAt: hoursAgo(2.4),
    },
    {
      trip: trip1._id,
      driver: vikram._id,
      type: 'toll',
      amount: 580,
      paymentMode: 'fastag',
      note: 'Khalapur Toll Plaza',
      receiptUrl: '/uploads/demo-receipt.png',
      location: { lat: 18.8266, lng: 73.2683, accuracy: 10 },
      capturedAt: hoursAgo(1.8),
    },
    {
      trip: trip1._id,
      driver: vikram._id,
      type: 'food',
      amount: 320,
      paymentMode: 'cash_advance',
      note: 'Driver meal stop',
      receiptUrl: '/uploads/demo-receipt.png',
      location: { lat: 18.8266, lng: 73.2683, accuracy: 12 },
      capturedAt: hoursAgo(1.5),
    },
    // Trip 2
    {
      trip: trip2._id,
      driver: suresh._id,
      type: 'petrol',
      amount: 4800,
      litres: 51,
      paymentMode: 'cash_advance',
      note: 'IOCL NH-48 Vapi',
      receiptUrl: '/uploads/demo-receipt.png',
      location: { lat: 20.3893, lng: 72.9106, accuracy: 10 },
      capturedAt: hoursAgo(3.2),
    },
    {
      trip: trip2._id,
      driver: suresh._id,
      type: 'toll',
      amount: 920,
      paymentMode: 'fastag',
      note: 'Charoti Toll Plaza',
      receiptUrl: '/uploads/demo-receipt.png',
      location: { lat: 20.05, lng: 72.92, accuracy: 11 },
      capturedAt: hoursAgo(2.2),
    },
    // Trip 3
    {
      trip: trip3._id,
      driver: manpreet._id,
      type: 'petrol',
      amount: 2700,
      litres: 28.8,
      paymentMode: 'cash_advance',
      note: 'BPCL Kasara Ghat',
      receiptUrl: '/uploads/demo-receipt.png',
      location: { lat: 19.6484, lng: 73.4748, accuracy: 14 },
      capturedAt: hoursAgo(2.0),
    },
    // Trip 5 (settled)
    {
      trip: trip5._id,
      driver: vikram._id,
      type: 'petrol',
      amount: 1450,
      litres: 15.2,
      paymentMode: 'cash_advance',
      note: 'Attibele Fuel Pump',
      receiptUrl: '/uploads/demo-receipt.png',
      location: { lat: 12.78, lng: 77.77, accuracy: 10 },
      capturedAt: hoursAgo(62),
    },
    {
      trip: trip5._id,
      driver: vikram._id,
      type: 'toll',
      amount: 240,
      paymentMode: 'fastag',
      note: 'Attibele Toll',
      receiptUrl: '/uploads/demo-receipt.png',
      capturedAt: hoursAgo(61.5),
    },
    {
      trip: trip5._id,
      driver: vikram._id,
      type: 'food',
      amount: 210,
      paymentMode: 'cash_advance',
      note: 'Lunch',
      receiptUrl: '/uploads/demo-receipt.png',
      capturedAt: hoursAgo(61),
    },
    // Trip 6 (completed)
    {
      trip: trip6._id,
      driver: suresh._id,
      type: 'petrol',
      amount: 11800,
      litres: 125,
      paymentMode: 'cash_advance',
      note: 'Dhule NH-52 Diesel Fill',
      receiptUrl: '/uploads/demo-receipt.png',
      capturedAt: hoursAgo(24),
    },
    {
      trip: trip6._id,
      driver: suresh._id,
      type: 'toll',
      amount: 1950,
      paymentMode: 'fastag',
      note: 'NH-52 & Samruddhi Tolls',
      receiptUrl: '/uploads/demo-receipt.png',
      capturedAt: hoursAgo(20),
    },
    {
      trip: trip6._id,
      driver: suresh._id,
      type: 'food',
      amount: 750,
      paymentMode: 'cash_advance',
      note: 'Meals en route',
      receiptUrl: '/uploads/demo-receipt.png',
      capturedAt: hoursAgo(18),
    },
    // Trip 7 (settled)
    {
      trip: trip7._id,
      driver: manpreet._id,
      type: 'petrol',
      amount: 11200,
      litres: 119,
      paymentMode: 'cash_advance',
      note: 'Adilabad Highway Pump',
      receiptUrl: '/uploads/demo-receipt.png',
      capturedAt: hoursAgo(99),
    },
    {
      trip: trip7._id,
      driver: manpreet._id,
      type: 'toll',
      amount: 1640,
      paymentMode: 'fastag',
      note: 'NH-44 Tolls',
      receiptUrl: '/uploads/demo-receipt.png',
      capturedAt: hoursAgo(96),
    },
  ]);

  await Alert.create([
    {
      type: 'off_route_fuel',
      severity: 'critical',
      title: 'Off-route fuel bill on TR-4821',
      message: 'Petrol bill of ₹1900 captured 38.2 km off route.',
      trip: trip1._id,
      expense: flaggedFuelExp._id,
      vehicle: truck1._id,
      driver: vikram._id,
      resolved: false,
    },
    {
      type: 'service_due',
      severity: 'warning',
      title: 'Service Due Soon: GJ05BX9034',
      message: `Ashok Leyland 4825 (GJ05BX9034) service date is ${truck2.serviceDue.toISOString().slice(0, 10)}.`,
      vehicle: truck2._id,
      resolved: false,
    },
  ]);

  console.log('[seed:demo] Injecting complete!');
  console.log('  Owner Login:  9999999999 / admin123   (Rajesh Deshmukh)');
  console.log('  Driver Login: 8888888888 / driver123  (Vikram Patel)');
  console.log('  Other Drivers (password: driver123):');
  console.log('    - Suresh Yadav   (9823011223)');
  console.log('    - Manpreet Singh (9811445566)');
  console.log('    - Arjun Nair     (9845099887)');
  console.log('    - Rohan Kulkarni (9890123456) [Free for new trip]');

  await mongoose.disconnect();
}

seedDemo().catch((err) => {
  console.error('[seed:demo] Failed:', err);
  process.exit(1);
});
