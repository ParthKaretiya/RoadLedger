const mongoose = require('mongoose');

const vehicleSchema = new mongoose.Schema(
  {
    number: {
      type: String,
      required: [true, 'Vehicle number is required'],
      unique: true,
      uppercase: true,
      trim: true,
    },
    model: {
      type: String,
      required: [true, 'Vehicle model is required'],
      trim: true,
    },
    avgKmPerL: {
      type: Number,
      required: [true, 'Average km per litre is required'],
      min: [0.5, 'Average km per litre must be greater than 0.5'],
    },
    serviceDue: {
      type: Date,
      required: [true, 'Service due date is required'],
    },
    insuranceDue: {
      type: Date,
      required: [true, 'Insurance due date is required'],
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

vehicleSchema.methods.toPublicJSON = function toPublicJSON() {
  return {
    id: this._id.toString(),
    number: this.number,
    model: this.model,
    avgKmPerL: this.avgKmPerL,
    serviceDue: this.serviceDue,
    insuranceDue: this.insuranceDue,
    isActive: this.isActive,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

module.exports = mongoose.model('Vehicle', vehicleSchema);
