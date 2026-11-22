const { Trip } = require('../models/Trip');
const { Expense, EXPENSE_TYPES } = require('../models/Expense');
const User = require('../models/User');

function computeTripSettlement(trip, expenses) {
  const byCategory = {};
  for (const cat of EXPENSE_TYPES) {
    byCategory[cat] = 0;
  }

  let cashSpent = 0;
  let nonCashExpenses = 0;
  let flaggedCount = 0;
  let mileageAlertCount = 0;

  for (const exp of expenses) {
    const amt = Number(exp.amount) || 0;
    byCategory[exp.type] = Number(((byCategory[exp.type] || 0) + amt).toFixed(2));
    if (exp.paymentMode === 'cash_advance') {
      cashSpent += amt;
    } else {
      nonCashExpenses += amt;
    }
    if (exp.flags?.offRoute) flaggedCount += 1;
    if (exp.flags?.mileageAlert) mileageAlertCount += 1;
  }

  const totalExpenses = Number((cashSpent + nonCashExpenses).toFixed(2));
  const freight = Number(trip.freight) || 0;
  const driverPay = Number(trip.driverPay) || 0;
  const advanceGiven = Number(trip.advance) || 0;
  const profit = Number((freight - totalExpenses - driverPay).toFixed(2));
  const remainingAdvance = Number((advanceGiven - cashSpent).toFixed(2));

  return {
    freight,
    totalExpenses,
    cashSpent: Number(cashSpent.toFixed(2)),
    nonCashExpenses: Number(nonCashExpenses.toFixed(2)),
    driverPay,
    profit,
    advanceGiven,
    remainingAdvance,
    expensesByCategory: byCategory,
    flaggedCount,
    mileageAlertCount,
  };
}

/**
 * Admin: detailed P&L and settlement sheet for a single trip.
 */
async function getTripReport(req, res) {
  try {
    const trip = await Trip.findById(req.params.id)
      .populate('driver', 'name phone')
      .populate('vehicle', 'number model avgKmPerL');

    if (!trip) {
      return res.status(404).json({ error: 'Trip not found' });
    }

    const expenses = await Expense.find({ trip: trip._id }).sort({
      capturedAt: -1,
    });

    return res.json({
      trip: trip.toPublicJSON('admin'),
      settlement: computeTripSettlement(trip, expenses),
      expenses: expenses.map((e) => e.toPublicJSON()),
    });
  } catch (err) {
    console.error('[reports] trip report error:', err.message);
    return res.status(500).json({ error: 'Failed to generate trip report' });
  }
}

/**
 * Admin: monthly P&L summary, category breakdown, on-time rate,
 * driver trust-score leaderboard, and settled/completed trip list.
 */
async function getMonthlyReport(req, res) {
  try {
    const now = new Date();
    const monthParam = String(req.query.month || '').trim();
    const match = /^(\d{4})-(\d{2})$/.exec(monthParam);

    const year = match ? Number(match[1]) : now.getUTCFullYear();
    const monthIndex = match ? Number(match[2]) - 1 : now.getUTCMonth();

    const start = new Date(Date.UTC(year, monthIndex, 1, 0, 0, 0));
    const end = new Date(Date.UTC(year, monthIndex + 1, 1, 0, 0, 0));
    const monthLabel = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;

    const trips = await Trip.find({
      createdAt: { $gte: start, $lt: end },
    })
      .populate('driver', 'name phone')
      .populate('vehicle', 'number model')
      .sort({ createdAt: -1 });

    const tripIds = trips.map((t) => t._id);
    const expenses = await Expense.find({ trip: { $in: tripIds } });

    const expensesByTripId = new Map();
    for (const exp of expenses) {
      const key = exp.trip.toString();
      if (!expensesByTripId.has(key)) expensesByTripId.set(key, []);
      expensesByTripId.get(key).push(exp);
    }

    const totals = {
      totalTrips: trips.length,
      closedTrips: 0,
      totalDistanceKm: 0,
      totalFreight: 0,
      totalExpenses: 0,
      totalDriverPay: 0,
      netProfit: 0,
    };

    const expensesByCategory = {};
    for (const cat of EXPENSE_TYPES) expensesByCategory[cat] = 0;

    let deadlinedClosed = 0;
    let onTimeCount = 0;

    const driverStats = new Map();
    const tripSummaries = [];

    for (const trip of trips) {
      const tripExps = expensesByTripId.get(trip._id.toString()) || [];
      const settlement = computeTripSettlement(trip, tripExps);
      const isClosed = ['completed', 'settled'].includes(trip.status);

      totals.totalDistanceKm += Number(trip.distanceKm) || 0;

      if (isClosed) {
        totals.closedTrips += 1;
        totals.totalFreight += settlement.freight;
        totals.totalExpenses += settlement.totalExpenses;
        totals.totalDriverPay += settlement.driverPay;
        totals.netProfit += settlement.profit;

        if (trip.deadline && trip.completedAt) {
          deadlinedClosed += 1;
          if (new Date(trip.completedAt) <= new Date(trip.deadline)) {
            onTimeCount += 1;
          }
        }
      }

      for (const cat of EXPENSE_TYPES) {
        expensesByCategory[cat] = Number(
          (expensesByCategory[cat] + (settlement.expensesByCategory[cat] || 0)).toFixed(2)
        );
      }

      if (trip.driver?._id) {
        const dId = trip.driver._id.toString();
        if (!driverStats.has(dId)) {
          driverStats.set(dId, {
            id: dId,
            name: trip.driver.name,
            phone: trip.driver.phone,
            tripsCompleted: 0,
            distanceKm: 0,
            profitGenerated: 0,
            totalReceipts: 0,
            flaggedReceipts: 0,
            mileageAlerts: 0,
            deadlinedTrips: 0,
            onTimeTrips: 0,
          });
        }
        const ds = driverStats.get(dId);
        ds.distanceKm += Number(trip.distanceKm) || 0;
        ds.totalReceipts += tripExps.length;
        ds.flaggedReceipts += settlement.flaggedCount;
        ds.mileageAlerts += settlement.mileageAlertCount;

        if (isClosed) {
          ds.tripsCompleted += 1;
          ds.profitGenerated += settlement.profit;
          if (trip.deadline && trip.completedAt) {
            ds.deadlinedTrips += 1;
            if (new Date(trip.completedAt) <= new Date(trip.deadline)) {
              ds.onTimeTrips += 1;
            }
          }
        }
      }

      if (isClosed) {
        tripSummaries.push({
          id: trip._id.toString(),
          tripCode: trip.tripCode,
          from: trip.from.address,
          to: trip.to.address,
          status: trip.status,
          driverName: trip.driver?.name || '—',
          vehicleNumber: trip.vehicle?.number || '—',
          distanceKm: Number((trip.distanceKm || 0).toFixed(2)),
          freight: settlement.freight,
          totalExpenses: settlement.totalExpenses,
          driverPay: settlement.driverPay,
          profit: settlement.profit,
          remainingAdvance: settlement.remainingAdvance,
          completedAt: trip.completedAt,
          settledAt: trip.settledAt,
        });
      }
    }

    // Ensure active drivers appear even if 0 trips this month
    const allDrivers = await User.find({ role: 'driver', isActive: true }).select(
      'name phone'
    );
    for (const drv of allDrivers) {
      const dId = drv._id.toString();
      if (!driverStats.has(dId)) {
        driverStats.set(dId, {
          id: dId,
          name: drv.name,
          phone: drv.phone,
          tripsCompleted: 0,
          distanceKm: 0,
          profitGenerated: 0,
          totalReceipts: 0,
          flaggedReceipts: 0,
          mileageAlerts: 0,
          deadlinedTrips: 0,
          onTimeTrips: 0,
        });
      }
    }

    const driverLeaderboard = [...driverStats.values()]
      .map((ds) => {
        const penalty =
          ds.flaggedReceipts * 15 +
          ds.mileageAlerts * 10 +
          (ds.deadlinedTrips - ds.onTimeTrips) * 10;
        const trustScore = Math.max(0, Math.min(100, 100 - penalty));

        return {
          id: ds.id,
          name: ds.name,
          phone: ds.phone,
          tripsCompleted: ds.tripsCompleted,
          distanceKm: Number(ds.distanceKm.toFixed(1)),
          profitGenerated: Number(ds.profitGenerated.toFixed(2)),
          trustScore,
        };
      })
      .sort(
        (a, b) =>
          b.trustScore - a.trustScore || b.tripsCompleted - a.tripsCompleted
      );

    const onTimeRate =
      deadlinedClosed > 0
        ? Math.round((onTimeCount / deadlinedClosed) * 100)
        : null;

    return res.json({
      month: monthLabel,
      summary: {
        ...totals,
        totalDistanceKm: Number(totals.totalDistanceKm.toFixed(2)),
        totalFreight: Number(totals.totalFreight.toFixed(2)),
        totalExpenses: Number(totals.totalExpenses.toFixed(2)),
        totalDriverPay: Number(totals.totalDriverPay.toFixed(2)),
        netProfit: Number(totals.netProfit.toFixed(2)),
        onTimeRate,
        deadlinedClosed,
        onTimeCount,
      },
      expensesByCategory,
      driverLeaderboard,
      tripSummaries,
    });
  } catch (err) {
    console.error('[reports] monthly error:', err.message);
    return res.status(500).json({ error: 'Failed to load monthly report' });
  }
}

/**
 * Driver: past completed/settled/rejected trips and earnings summary.
 */
async function getDriverHistory(req, res) {
  try {
    const trips = await Trip.find({
      driver: req.user.id,
      status: { $in: ['completed', 'settled', 'rejected'] },
    })
      .populate('vehicle', 'number model')
      .sort({ updatedAt: -1 });

    const tripIds = trips.map((t) => t._id);
    const expenses = await Expense.find({ trip: { $in: tripIds } });

    const expensesByTrip = new Map();
    for (const exp of expenses) {
      const k = exp.trip.toString();
      if (!expensesByTrip.has(k)) expensesByTrip.set(k, []);
      expensesByTrip.get(k).push(exp);
    }

    let totalEarnings = 0;
    let totalDistanceKm = 0;
    let completedCount = 0;
    let penalty = 0;

    const history = trips.map((trip) => {
      const tripExps = expensesByTrip.get(trip._id.toString()) || [];
      let cashSpent = 0;
      let flaggedCount = 0;
      let mileageCount = 0;

      for (const e of tripExps) {
        if (e.paymentMode === 'cash_advance') cashSpent += Number(e.amount) || 0;
        if (e.flags?.offRoute) flaggedCount += 1;
        if (e.flags?.mileageAlert) mileageCount += 1;
      }

      const isClosed = ['completed', 'settled'].includes(trip.status);
      if (isClosed) {
        completedCount += 1;
        totalEarnings += Number(trip.driverPay) || 0;
        totalDistanceKm += Number(trip.distanceKm) || 0;
      }

      penalty += flaggedCount * 15 + mileageCount * 10;

      return {
        id: trip._id.toString(),
        tripCode: trip.tripCode,
        from: trip.from.address,
        to: trip.to.address,
        status: trip.status,
        vehicleNumber: trip.vehicle?.number || '—',
        distanceKm: Number((trip.distanceKm || 0).toFixed(2)),
        driverPay: Number(trip.driverPay) || 0,
        advanceGiven: Number(trip.advance) || 0,
        cashSpent: Number(cashSpent.toFixed(2)),
        remainingAdvance: Number(((Number(trip.advance) || 0) - cashSpent).toFixed(2)),
        completedAt: trip.completedAt,
        settledAt: trip.settledAt,
        updatedAt: trip.updatedAt,
      };
    });

    return res.json({
      summary: {
        completedCount,
        totalEarnings: Number(totalEarnings.toFixed(2)),
        totalDistanceKm: Number(totalDistanceKm.toFixed(2)),
        trustScore: Math.max(0, Math.min(100, 100 - penalty)),
      },
      history,
    });
  } catch (err) {
    console.error('[reports] driver history error:', err.message);
    return res.status(500).json({ error: 'Failed to load trip history' });
  }
}

module.exports = {
  computeTripSettlement,
  getTripReport,
  getMonthlyReport,
  getDriverHistory,
};
