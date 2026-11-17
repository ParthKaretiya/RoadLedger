const express = require('express');
const auth = require('../middleware/auth');
const { adminOnly, driverOnly } = require('../middleware/role');
const { login, me, updatePushToken } = require('../controllers/authController');

const router = express.Router();

router.post('/login', login);
router.get('/me', auth, me);
router.patch('/push-token', auth, updatePushToken);

// Role verification routes for testing role-based access control
router.get('/admin-check', auth, adminOnly, (req, res) => {
  res.json({ ok: true, role: req.user.role, panel: 'admin' });
});

router.get('/driver-check', auth, driverOnly, (req, res) => {
  res.json({ ok: true, role: req.user.role, panel: 'driver' });
});

module.exports = router;
