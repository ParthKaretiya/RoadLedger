const mongoose = require('mongoose');

const ALERT_TYPES = [
  'off_route_fuel',
  'low_mileage',
  'low_confidence_gps',
  'service_due',
  'insurance_due',
];

const alertSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ALERT_TYPES,
      required: true,
    },
    severity: {
      type: String,
      enum: ['warning', 'critical'],
      default: 'warning',
    },
    title: {
      type: String,
      required: true,
    },
    message: {
      type: String,
      required: true,
    },
    trip: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Trip',
      default: null,
    },
    expense: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Expense',
      default: null,
    },
    vehicle: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Vehicle',
      default: null,
    },
    driver: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    resolved: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

alertSchema.methods.toPublicJSON = function toPublicJSON() {
  return {
    id: this._id.toString(),
    type: this.type,
    severity: this.severity,
    title: this.title,
    message: this.message,
    trip:
      this.trip && this.trip._id
        ? {
            id: this.trip._id.toString(),
            tripCode: this.trip.tripCode,
          }
        : this.trip
          ? { id: this.trip.toString() }
          : null,
    driver:
      this.driver && this.driver._id
        ? { id: this.driver._id.toString(), name: this.driver.name }
        : null,
    vehicle:
      this.vehicle && this.vehicle._id
        ? { id: this.vehicle._id.toString(), number: this.vehicle.number }
        : null,
    expenseId: this.expense ? this.expense.toString() : null,
    resolved: this.resolved,
    createdAt: this.createdAt,
  };
};

module.exports = {
  Alert: mongoose.model('Alert', alertSchema),
  ALERT_TYPES,
};
