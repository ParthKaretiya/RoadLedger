const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');

function signToken(user) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
    },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  );
}

/**
 * Authenticates a user by phone and password and returns a signed JWT.
 */
async function login(req, res) {
  try {
    const phone = String(req.body?.phone || '').trim();
    const password = String(req.body?.password || '');

    if (!phone || !password) {
      return res.status(400).json({ error: 'Phone and password are required' });
    }

    const user = await User.findOne({ phone }).select('+passwordHash');
    if (!user || !user.isActive) {
      return res.status(401).json({ error: 'Invalid phone number or password' });
    }

    const passwordMatches = await bcrypt.compare(password, user.passwordHash);
    if (!passwordMatches) {
      return res.status(401).json({ error: 'Invalid phone number or password' });
    }

    const token = signToken(user);
    return res.json({
      token,
      user: user.toPublicJSON(),
    });
  } catch (err) {
    console.error('[auth] login error:', err.message);
    return res.status(500).json({ error: 'Failed to sign in' });
  }
}

/**
 * Returns the currently authenticated user's profile and role.
 */
async function me(req, res) {
  return res.json({ user: req.user });
}

/**
 * Stores or updates the authenticated user's Expo push token.
 */
async function updatePushToken(req, res) {
  try {
    const pushToken = req.body?.pushToken ? String(req.body.pushToken).trim() : null;
    await User.findByIdAndUpdate(req.user.id, { pushToken });
    return res.json({ ok: true, pushToken });
  } catch (err) {
    console.error('[auth] updatePushToken error:', err.message);
    return res.status(500).json({ error: 'Failed to update push token' });
  }
}

module.exports = {
  login,
  me,
  updatePushToken,
};
