const express = require('express');
const auth = require('../middleware/auth');
const { adminOnly, driverOnly } = require('../middleware/role');
const {
  getTripReport,
  getMonthlyReport,
  getDriverHistory,
} = require('../controllers/reportController');

const router = express.Router();

router.use(auth);

router.get('/driver/history', driverOnly, getDriverHistory);
router.get('/monthly', adminOnly, getMonthlyReport);
router.get('/trip/:id', adminOnly, getTripReport);

module.exports = router;
