const { Trip } = require('../models/Trip');
const { Expense, EXPENSE_TYPES, PAYMENT_MODES } = require('../models/Expense');
const { Alert } = require('../models/Alert');
const {
  checkOffRouteFuel,
  checkMileageAnomaly,
} = require('../utils/fraudChecks');
const { sendPushToAdmins } = require('../utils/push');

function computeWallet(trip, expenses) {
  let cashSpent = 0;
  let totalExpenses = 0;
  for (const exp of expenses) {
    totalExpenses += Number(exp.amount) || 0;
    if (exp.paymentMode === 'cash_advance') {
      cashSpent += Number(exp.amount) || 0;
    }
  }

  return {
    advanceGiven: Number(trip.advance) || 0,
    cashSpent: Number(cashSpent.toFixed(2)),
    totalExpenses: Number(totalExpenses.toFixed(2)),
    remainingAdvance: Number(((Number(trip.advance) || 0) - cashSpent).toFixed(2)),
  };
}

/**
 * Driver logs an expense with receipt photo and location tagging.
 * Runs off-route $geoNear verification and soft mileage anomaly checks for petrol.
 */
async function addTripExpense(req, res) {
  try {
    const trip = await Trip.findById(req.params.id).populate(
      'vehicle',
      'number model avgKmPerL'
    );
    if (!trip) {
      return res.status(404).json({ error: 'Trip not found' });
    }

    if (trip.driver.toString() !== req.user.id) {
      return res.status(403).json({ error: 'You are not assigned to this trip' });
    }

    if (!['accepted', 'in_progress', 'arrived_drop'].includes(trip.status)) {
      return res.status(400).json({
        error: `Expenses cannot be logged while trip status is "${trip.status}"`,
      });
    }

    if (!req.file) {
      return res.status(400).json({ error: 'Receipt photo is required' });
    }

    const type = String(req.body?.type || '').trim();
    const paymentMode = String(req.body?.paymentMode || 'cash_advance').trim();
    const amount = Number(req.body?.amount);
    const litres =
      req.body?.litres !== undefined &&
      req.body?.litres !== null &&
      req.body?.litres !== ''
        ? Number(req.body.litres)
        : null;
    const note = String(req.body?.note || '').trim();

    if (!EXPENSE_TYPES.includes(type)) {
      return res.status(400).json({ error: 'Invalid expense type' });
    }
    if (!PAYMENT_MODES.includes(paymentMode)) {
      return res.status(400).json({ error: 'Invalid payment mode' });
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ error: 'Amount must be greater than 0' });
    }
    if (type === 'petrol' && (!Number.isFinite(litres) || litres <= 0)) {
      return res.status(400).json({
        error: 'Litres of fuel must be provided for petrol bills',
      });
    }

    const lat =
      req.body?.lat !== undefined && req.body?.lat !== null && req.body?.lat !== ''
        ? Number(req.body.lat)
        : null;
    const lng =
      req.body?.lng !== undefined && req.body?.lng !== null && req.body?.lng !== ''
        ? Number(req.body.lng)
        : null;
    const accuracy =
      req.body?.accuracy !== undefined &&
      req.body?.accuracy !== null &&
      req.body?.accuracy !== ''
        ? Number(req.body.accuracy)
        : null;

    let flags = {
      offRoute: false,
      offRouteKm: null,
      lowConfidenceGps: false,
      mileageAlert: false,
      mileageNote: null,
    };

    if (type === 'petrol') {
      const offRouteCheck = await checkOffRouteFuel({
        trip,
        lat,
        lng,
        accuracy,
      });
      const mileageCheck = await checkMileageAnomaly({
        trip,
        vehicle: trip.vehicle,
        addedLitres: litres,
      });
      flags = {
        ...offRouteCheck,
        ...mileageCheck,
      };
    } else if (typeof accuracy === 'number' && accuracy > 150) {
      flags.lowConfidenceGps = true;
    }

    const expense = await Expense.create({
      trip: trip._id,
      driver: req.user.id,
      type,
      amount,
      litres: type === 'petrol' ? litres : null,
      paymentMode,
      note,
      receiptUrl: `/uploads/${req.file.filename}`,
      location: { lat, lng, accuracy },
      flags,
      capturedAt: new Date(),
    });

    const createdAlerts = [];

    if (flags.offRoute) {
      const confidenceSuffix = flags.lowConfidenceGps
        ? ' (low confidence GPS)'
        : '';
      const alert = await Alert.create({
        type: 'off_route_fuel',
        severity: flags.lowConfidenceGps ? 'warning' : 'critical',
        title: `Off-route fuel bill on ${trip.tripCode}`,
        message: `Petrol bill of ₹${amount} captured ${flags.offRouteKm} km off route${confidenceSuffix}.`,
        trip: trip._id,
        expense: expense._id,
        vehicle: trip.vehicle?._id || trip.vehicle,
        driver: req.user.id,
      });
      createdAlerts.push(alert.toPublicJSON());
    } else if (type === 'petrol' && flags.lowConfidenceGps) {
      const alert = await Alert.create({
        type: 'low_confidence_gps',
        severity: 'warning',
        title: `Low-confidence GPS on ${trip.tripCode}`,
        message: `Petrol bill of ₹${amount} logged with weak/missing GPS (${accuracy ? `±${Math.round(accuracy)}m` : 'no fix'}).`,
        trip: trip._id,
        expense: expense._id,
        vehicle: trip.vehicle?._id || trip.vehicle,
        driver: req.user.id,
      });
      createdAlerts.push(alert.toPublicJSON());
    }

    if (flags.mileageAlert) {
      const alert = await Alert.create({
        type: 'low_mileage',
        severity: 'warning',
        title: `Low mileage alert on ${trip.tripCode}`,
        message: flags.mileageNote,
        trip: trip._id,
        expense: expense._id,
        vehicle: trip.vehicle?._id || trip.vehicle,
        driver: req.user.id,
      });
      createdAlerts.push(alert.toPublicJSON());
    }

    const allTripExpenses = await Expense.find({ trip: trip._id }).sort({
      capturedAt: -1,
    });

    if (createdAlerts.length > 0) {
      sendPushToAdmins({
        title: createdAlerts[0].title,
        body: createdAlerts[0].message,
        data: { tripId: trip._id.toString(), type: 'bill_flagged' },
      });
    }

    return res.status(201).json({
      expense: expense.toPublicJSON(),
      wallet: computeWallet(trip, allTripExpenses),
      alerts: createdAlerts,
    });
  } catch (err) {
    console.error('[expenses] addTripExpense error:', err.message);
    return res.status(500).json({ error: 'Failed to log expense' });
  }
}

/**
 * Lists all expenses and the advance wallet summary for a single trip.
 */
async function listTripExpenses(req, res) {
  try {
    const trip = await Trip.findById(req.params.id);
    if (!trip) {
      return res.status(404).json({ error: 'Trip not found' });
    }

    if (
      req.user.role === 'driver' &&
      trip.driver.toString() !== req.user.id
    ) {
      return res.status(403).json({ error: 'Access denied to this trip' });
    }

    const expenses = await Expense.find({ trip: trip._id }).sort({
      capturedAt: -1,
    });

    return res.json({
      expenses: expenses.map((e) => e.toPublicJSON()),
      wallet: computeWallet(trip, expenses),
    });
  } catch (err) {
    console.error('[expenses] listTripExpenses error:', err.message);
    return res.status(500).json({ error: 'Failed to load trip expenses' });
  }
}

/**
 * Returns expenses and wallet balance for the driver's current/latest trip.
 */
async function listMyExpenses(req, res) {
  try {
    const trips = await Trip.find({ driver: req.user.id }).sort({
      createdAt: -1,
    });

    const targetTrip =
      trips.find((t) =>
        ['accepted', 'in_progress', 'arrived_drop'].includes(t.status)
      ) ||
      trips[0] ||
      null;

    if (!targetTrip) {
      return res.json({ trip: null, expenses: [], wallet: null });
    }

    const expenses = await Expense.find({ trip: targetTrip._id }).sort({
      capturedAt: -1,
    });

    return res.json({
      trip: {
        id: targetTrip._id.toString(),
        tripCode: targetTrip.tripCode,
        status: targetTrip.status,
        from: targetTrip.from,
        to: targetTrip.to,
        advance: targetTrip.advance,
      },
      expenses: expenses.map((e) => e.toPublicJSON()),
      wallet: computeWallet(targetTrip, expenses),
    });
  } catch (err) {
    console.error('[expenses] listMyExpenses error:', err.message);
    return res.status(500).json({ error: 'Failed to load expenses' });
  }
}

module.exports = {
  computeWallet,
  addTripExpense,
  listTripExpenses,
  listMyExpenses,
};
