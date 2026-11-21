const mongoose = require('mongoose');

const EXPENSE_TYPES = ['petrol', 'toll', 'food', 'repair', 'other'];
const PAYMENT_MODES = ['cash_advance', 'fastag', 'owner_paid'];

const expenseSchema = new mongoose.Schema(
  {
    trip: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Trip',
      required: true,
      index: true,
    },
    driver: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    type: {
      type: String,
      enum: EXPENSE_TYPES,
      required: true,
    },
    amount: {
      type: Number,
      required: [true, 'Amount is required'],
      min: [0.01, 'Amount must be greater than 0'],
    },
    litres: {
      type: Number,
      default: null,
      min: [0, 'Litres cannot be negative'],
    },
    paymentMode: {
      type: String,
      enum: PAYMENT_MODES,
      default: 'cash_advance',
      required: true,
    },
    note: {
      type: String,
      trim: true,
      default: '',
    },
    receiptUrl: {
      type: String,
      required: [true, 'Receipt photo is required'],
    },
    location: {
      lat: { type: Number, default: null },
      lng: { type: Number, default: null },
      accuracy: { type: Number, default: null },
    },
    flags: {
      offRoute: { type: Boolean, default: false },
      offRouteKm: { type: Number, default: null },
      lowConfidenceGps: { type: Boolean, default: false },
      mileageAlert: { type: Boolean, default: false },
      mileageNote: { type: String, default: null },
    },
    capturedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

expenseSchema.methods.toPublicJSON = function toPublicJSON() {
  return {
    id: this._id.toString(),
    trip: this.trip?.toString() || '',
    driver: this.driver?.toString() || '',
    type: this.type,
    amount: this.amount,
    litres: this.litres,
    paymentMode: this.paymentMode,
    note: this.note,
    receiptUrl: this.receiptUrl,
    location: this.location,
    flags: this.flags,
    capturedAt: this.capturedAt,
    createdAt: this.createdAt,
  };
};

module.exports = {
  Expense: mongoose.model('Expense', expenseSchema),
  EXPENSE_TYPES,
  PAYMENT_MODES,
};
