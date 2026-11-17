require('dotenv').config();
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const User = require('../models/User');

const SEED_USERS = [
  {
    name: process.env.SEED_ADMIN_NAME || 'Fleet Owner',
    phone: process.env.SEED_ADMIN_PHONE || '9999999999',
    password: process.env.SEED_ADMIN_PASSWORD || 'admin123',
    role: 'admin',
  },
  {
    name: process.env.SEED_DRIVER_NAME || 'Demo Driver',
    phone: process.env.SEED_DRIVER_PHONE || '8888888888',
    password: process.env.SEED_DRIVER_PASSWORD || 'driver123',
    role: 'driver',
  },
];

async function runSeed() {
  const connected = await connectDB();
  if (!connected) {
    process.exit(1);
  }

  for (const entry of SEED_USERS) {
    const existing = await User.findOne({ phone: entry.phone });
    if (existing) {
      console.log(`[seed] ${entry.role} already exists (${entry.phone})`);
      continue;
    }

    const passwordHash = await bcrypt.hash(entry.password, 10);
    await User.create({
      name: entry.name,
      phone: entry.phone,
      passwordHash,
      role: entry.role,
    });
    console.log(`[seed] Created ${entry.role}: ${entry.name} (${entry.phone} / ${entry.password})`);
  }

  await mongoose.disconnect();
  console.log('[seed] Done');
}

runSeed().catch((err) => {
  console.error('[seed] Failed:', err);
  process.exit(1);
});
