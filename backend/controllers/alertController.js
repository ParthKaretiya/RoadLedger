const { Alert } = require('../models/Alert');
const { checkVehicleDueReminders } = require('../utils/serviceReminders');

/**
 * Lists recent alerts for the admin dashboard feed, checking vehicle
 * service/insurance due dates first.
 */
async function listAlerts(req, res) {
  try {
    await checkVehicleDueReminders();

    const [alerts, unresolvedCount] = await Promise.all([
      Alert.find()
        .populate('trip', 'tripCode')
        .populate('driver', 'name')
        .populate('vehicle', 'number')
        .sort({ resolved: 1, createdAt: -1 })
        .limit(50),
      Alert.countDocuments({ resolved: false }),
    ]);

    return res.json({
      alerts: alerts.map((a) => a.toPublicJSON()),
      unresolvedCount,
    });
  } catch (err) {
    console.error('[alerts] list error:', err.message);
    return res.status(500).json({ error: 'Failed to load alerts' });
  }
}

/**
 * Marks an alert as resolved.
 */
async function resolveAlert(req, res) {
  try {
    const alert = await Alert.findByIdAndUpdate(
      req.params.id,
      { resolved: true },
      { new: true }
    )
      .populate('trip', 'tripCode')
      .populate('driver', 'name')
      .populate('vehicle', 'number');

    if (!alert) {
      return res.status(404).json({ error: 'Alert not found' });
    }

    return res.json({ alert: alert.toPublicJSON() });
  } catch (err) {
    console.error('[alerts] resolve error:', err.message);
    return res.status(500).json({ error: 'Failed to resolve alert' });
  }
}

module.exports = {
  listAlerts,
  resolveAlert,
};
