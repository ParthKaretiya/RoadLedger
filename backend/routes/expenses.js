const express = require('express');
const auth = require('../middleware/auth');
const { driverOnly } = require('../middleware/role');
const { listMyExpenses } = require('../controllers/expenseController');

const router = express.Router();

router.get('/mine', auth, driverOnly, listMyExpenses);

module.exports = router;
