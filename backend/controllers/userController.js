const bcrypt = require('bcryptjs');
const User = require('../models/User');

function normalizePhone(raw) {
  return String(raw || '').replace(/[^\d+]/g, '').trim();
}

/**
 * Lists users (defaults to drivers) for the admin panel.
 */
async function listUsers(req, res) {
  try {
    const role = req.query.role ? String(req.query.role) : 'driver';
    const filter = role === 'all' ? {} : { role };
    const users = await User.find(filter).sort({ createdAt: -1 });
    return res.json({ users: users.map((u) => u.toPublicJSON()) });
  } catch (err) {
    console.error('[users] list error:', err.message);
    return res.status(500).json({ error: 'Failed to load users' });
  }
}

/**
 * Creates a new driver account with a temporary password set by admin.
 */
async function createUser(req, res) {
  try {
    const name = String(req.body?.name || '').trim();
    const phone = normalizePhone(req.body?.phone);
    const password = String(req.body?.password || '');
    const role = req.body?.role === 'admin' ? 'admin' : 'driver';

    if (!name || !phone || password.length < 4) {
      return res.status(400).json({
        error: 'Name, valid phone number, and password (min 4 chars) are required',
      });
    }

    const existing = await User.findOne({ phone });
    if (existing) {
      return res.status(409).json({
        error: 'A user with this phone number already exists',
      });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({
      name,
      phone,
      passwordHash,
      role,
    });

    return res.status(201).json({ user: user.toPublicJSON() });
  } catch (err) {
    console.error('[users] create error:', err.message);
    return res.status(500).json({ error: 'Failed to create user' });
  }
}

/**
 * Updates driver status or details by admin.
 */
async function updateUser(req, res) {
  try {
    const updates = {};
    if (typeof req.body?.name === 'string' && req.body.name.trim()) {
      updates.name = req.body.name.trim();
    }
    if (typeof req.body?.isActive === 'boolean') {
      updates.isActive = req.body.isActive;
    }
    if (typeof req.body?.password === 'string' && req.body.password.length >= 4) {
      updates.passwordHash = await bcrypt.hash(req.body.password, 10);
    }

    const user = await User.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    return res.json({ user: user.toPublicJSON() });
  } catch (err) {
    console.error('[users] update error:', err.message);
    return res.status(500).json({ error: 'Failed to update user' });
  }
}

/**
 * Saves the authenticated driver's uploaded license photo URL.
 */
async function uploadLicensePhoto(req, res) {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'License photo file is required' });
    }

    const licensePhotoUrl = `/uploads/${req.file.filename}`;
    const user = await User.findByIdAndUpdate(
      req.user.id,
      { licensePhotoUrl },
      { new: true }
    );

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    return res.json({ user: user.toPublicJSON() });
  } catch (err) {
    console.error('[users] uploadLicensePhoto error:', err.message);
    return res.status(500).json({ error: 'Failed to upload license photo' });
  }
}

module.exports = {
  listUsers,
  createUser,
  updateUser,
  uploadLicensePhoto,
};
