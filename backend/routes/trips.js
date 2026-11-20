const express = require('express');
const auth = require('../middleware/auth');
const { adminOnly, driverOnly } = require('../middleware/role');
const upload = require('../middleware/upload');
const {
  createTrip,
  listTrips,
  listMyTrips,
  getTripById,
  updateTripStatus,
} = require('../controllers/tripController');
const {
  postTripLocation,
  listActiveTrips,
  getTripPoints,
} = require('../controllers/locationController');
const {
  addTripExpense,
  listTripExpenses,
} = require('../controllers/expenseController');

const router = express.Router();

router.use(auth);

router.get('/mine', driverOnly, listMyTrips);
router.get('/active', adminOnly, listActiveTrips);
router.get('/', adminOnly, listTrips);
router.post('/', adminOnly, createTrip);
router.get('/:id', getTripById);
router.patch('/:id/status', upload.array('photos', 4), updateTripStatus);
router.post('/:id/location', driverOnly, postTripLocation);
router.get('/:id/points', getTripPoints);
router.get('/:id/expenses', listTripExpenses);
router.post(
  '/:id/expenses',
  driverOnly,
  upload.single('receipt'),
  addTripExpense
);

module.exports = router;
