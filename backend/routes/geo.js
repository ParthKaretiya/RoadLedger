const express = require('express');
const auth = require('../middleware/auth');
const { searchPlaces, getRoadRoute } = require('../controllers/geoController');

const router = express.Router();

router.use(auth);

router.get('/search', searchPlaces);
router.get('/route', getRoadRoute);

module.exports = router;
