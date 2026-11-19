const mongoose = require('mongoose');

const routePointSchema = new mongoose.Schema({
  trip: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Trip',
    required: true,
    index: true,
  },
  location: {
    type: {
      type: String,
      enum: ['Point'],
      default: 'Point',
      required: true,
    },
    // GeoJSON order: [longitude, latitude]
    coordinates: {
      type: [Number],
      required: true,
      validate: {
        validator: (coords) => Array.isArray(coords) && coords.length === 2,
        message: 'Coordinates must be [longitude, latitude]',
      },
    },
  },
  accuracy: {
    type: Number,
    default: null,
  },
  speed: {
    type: Number,
    default: null,
  },
  recordedAt: {
    type: Date,
    default: Date.now,
    index: true,
  },
});

routePointSchema.index({ location: '2dsphere' });
routePointSchema.index({ trip: 1, recordedAt: 1 });

routePointSchema.methods.toPublicJSON = function toPublicJSON() {
  const [lng, lat] = this.location.coordinates || [0, 0];
  return {
    id: this._id.toString(),
    lat,
    lng,
    accuracy: this.accuracy,
    speed: this.speed,
    recordedAt: this.recordedAt,
  };
};

module.exports = mongoose.model('RoutePoint', routePointSchema);
