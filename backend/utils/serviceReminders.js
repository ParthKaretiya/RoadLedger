const Vehicle = require('../models/Vehicle');
const { Alert } = require('../models/Alert');
const { sendPushToAdmins } = require('./push');

const DUE_WARNING_DAYS = 7;
const REMINDER_COOLDOWN_MS = 5 * 60 * 1000;
let lastCheckedAtMs = 0;

/**
 * Checks active vehicles for service or insurance due within 7 days (or overdue)
 * and creates unresolved alerts + sends admin push reminders once per vehicle/type.
 */
async function checkVehicleDueReminders() {
  const nowMs = Date.now();
  if (nowMs - lastCheckedAtMs < REMINDER_COOLDOWN_MS) {
    return [];
  }
  lastCheckedAtMs = nowMs;

  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() + DUE_WARNING_DAYS);

  const vehicles = await Vehicle.find({
    isActive: true,
    $or: [
      { serviceDue: { $lte: cutoff } },
      { insuranceDue: { $lte: cutoff } },
    ],
  });

  const newAlerts = [];

  for (const v of vehicles) {
    if (v.serviceDue && new Date(v.serviceDue) <= cutoff) {
      const existing = await Alert.findOne({
        vehicle: v._id,
        type: 'service_due',
        resolved: false,
      });
      if (!existing) {
        const overdue = new Date(v.serviceDue) < new Date();
        const alert = await Alert.create({
          type: 'service_due',
          severity: overdue ? 'critical' : 'warning',
          title: `Service ${overdue ? 'Overdue' : 'Due Soon'}: ${v.number}`,
          message: `${v.model} (${v.number}) service date is ${new Date(v.serviceDue).toISOString().slice(0, 10)}.`,
          vehicle: v._id,
        });
        newAlerts.push(alert);
      }
    }

    if (v.insuranceDue && new Date(v.insuranceDue) <= cutoff) {
      const existing = await Alert.findOne({
        vehicle: v._id,
        type: 'insurance_due',
        resolved: false,
      });
      if (!existing) {
        const overdue = new Date(v.insuranceDue) < new Date();
        const alert = await Alert.create({
          type: 'insurance_due',
          severity: overdue ? 'critical' : 'warning',
          title: `Insurance ${overdue ? 'Expired' : 'Expiring Soon'}: ${v.number}`,
          message: `${v.model} (${v.number}) insurance date is ${new Date(v.insuranceDue).toISOString().slice(0, 10)}.`,
          vehicle: v._id,
        });
        newAlerts.push(alert);
      }
    }
  }

  if (newAlerts.length > 0) {
    await sendPushToAdmins({
      title: 'Vehicle Reminder',
      body: newAlerts[0].message,
      data: { type: newAlerts[0].type },
    });
  }

  return newAlerts;
}

module.exports = {
  checkVehicleDueReminders,
};
