const express = require('express');
const auth = require('../middleware/auth');
const { adminOnly } = require('../middleware/role');
const {
  listVehicles,
  createVehicle,
  updateVehicle,
  deleteVehicle,
} = require('../controllers/vehicleController');

const router = express.Router();

router.use(auth, adminOnly);

router.get('/', listVehicles);
router.post('/', createVehicle);
router.patch('/:id', updateVehicle);
router.delete('/:id', deleteVehicle);

module.exports = router;
