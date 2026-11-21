const express = require('express');
const auth = require('../middleware/auth');
const { adminOnly } = require('../middleware/role');
const { listAlerts, resolveAlert } = require('../controllers/alertController');

const router = express.Router();

router.use(auth, adminOnly);

router.get('/', listAlerts);
router.patch('/:id/resolve', resolveAlert);

module.exports = router;
