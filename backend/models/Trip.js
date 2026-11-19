const mongoose = require('mongoose');

const TRIP_STATUSES = [
  'assigned',
  'accepted',
  'rejected',
  'in_progress',
  'arrived_drop',
  'completed',
  'settled',
];

const locationPointSchema = new mongoose.Schema(
  {
    address: {
      type: String,
      required: [true, 'Address is required'],
      trim: true,
    },
    lat: {
      type: Number,
      default: null,
    },
    lng: {
      type: Number,
      default: null,
    },
  },
  { _id: false }
);

const statusHistorySchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: TRIP_STATUSES,
      required: true,
    },
    changedAt: {
      type: Date,
      default: Date.now,
    },
    changedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    note: {
      type: String,
      default: null,
    },
  },
  { _id: false }
);

const tripSchema = new mongoose.Schema(
  {
    tripCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    from: {
      type: locationPointSchema,
      required: true,
    },
    to: {
      type: locationPointSchema,
      required: true,
    },
    loadDescription: {
      type: String,
      trim: true,
      default: '',
    },
    deadline: {
      type: Date,
      default: null,
    },
    driver: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Driver is required'],
    },
    vehicle: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Vehicle',
      required: [true, 'Vehicle is required'],
    },
    freight: {
      type: Number,
      required: [true, 'Freight amount is required'],
      min: [0, 'Freight cannot be negative'],
    },
    advance: {
      type: Number,
      required: [true, 'Advance amount is required'],
      min: [0, 'Advance cannot be negative'],
      default: 0,
    },
    driverPay: {
      type: Number,
      required: [true, 'Driver pay is required'],
      min: [0, 'Driver pay cannot be negative'],
      default: 0,
    },
    status: {
      type: String,
      enum: TRIP_STATUSES,
      default: 'assigned',
      required: true,
    },
    rejectionReason: {
      type: String,
      default: null,
    },
    conditionPhotos: {
      type: [String],
      default: [],
    },
    podPhotoUrl: {
      type: String,
      default: null,
    },
    distanceKm: {
      type: Number,
      default: 0,
    },
    plannedDistanceKm: {
      type: Number,
      default: null,
    },
    plannedDurationMinutes: {
      type: Number,
      default: null,
    },
    plannedPath: {
      type: [
        {
          lat: { type: Number, required: true },
          lng: { type: Number, required: true },
          _id: false,
        },
      ],
      default: [],
    },
    currentLocation: {
      lat: { type: Number, default: null },
      lng: { type: Number, default: null },
      updatedAt: { type: Date, default: null },
    },
    statusHistory: {
      type: [statusHistorySchema],
      default: [],
    },
    acceptedAt: { type: Date, default: null },
    startedAt: { type: Date, default: null },
    arrivedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    settledAt: { type: Date, default: null },
    rejectedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
  }
);

tripSchema.methods.toPublicJSON = function toPublicJSON(viewerRole = 'admin') {
  const driverObj =
    this.driver && this.driver._id
      ? {
          id: this.driver._id.toString(),
          name: this.driver.name,
          phone: this.driver.phone,
        }
      : { id: this.driver?.toString() || '' };

  const vehicleObj =
    this.vehicle && this.vehicle._id
      ? {
          id: this.vehicle._id.toString(),
          number: this.vehicle.number,
          model: this.vehicle.model,
          avgKmPerL: this.vehicle.avgKmPerL,
        }
      : { id: this.vehicle?.toString() || '' };

  const payload = {
    id: this._id.toString(),
    tripCode: this.tripCode,
    from: this.from,
    to: this.to,
    loadDescription: this.loadDescription,
    deadline: this.deadline,
    driver: driverObj,
    vehicle: vehicleObj,
    advance: this.advance,
    driverPay: this.driverPay,
    status: this.status,
    rejectionReason: this.rejectionReason,
    conditionPhotos: this.conditionPhotos || [],
    podPhotoUrl: this.podPhotoUrl,
    distanceKm: this.distanceKm,
    plannedDistanceKm: this.plannedDistanceKm,
    plannedDurationMinutes: this.plannedDurationMinutes,
    plannedPath: this.plannedPath || [],
    currentLocation: this.currentLocation,
    statusHistory: (this.statusHistory || []).map((entry) => ({
      status: entry.status,
      changedAt: entry.changedAt,
      note: entry.note,
    })),
    acceptedAt: this.acceptedAt,
    startedAt: this.startedAt,
    arrivedAt: this.arrivedAt,
    completedAt: this.completedAt,
    settledAt: this.settledAt,
    rejectedAt: this.rejectedAt,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };

  if (viewerRole === 'admin') {
    payload.freight = this.freight;
  }

  return payload;
};

module.exports = {
  Trip: mongoose.model('Trip', tripSchema),
  TRIP_STATUSES,
};
