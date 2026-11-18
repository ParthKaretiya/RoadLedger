const Vehicle = require('../models/Vehicle');

/**
 * Lists all vehicles sorted by newest first.
 */
async function listVehicles(req, res) {
  try {
    const vehicles = await Vehicle.find().sort({ createdAt: -1 });
    return res.json({ vehicles: vehicles.map((v) => v.toPublicJSON()) });
  } catch (err) {
    console.error('[vehicles] list error:', err.message);
    return res.status(500).json({ error: 'Failed to load vehicles' });
  }
}

/**
 * Creates a new vehicle record.
 */
async function createVehicle(req, res) {
  try {
    const number = String(req.body?.number || '').toUpperCase().trim();
    const model = String(req.body?.model || '').trim();
    const avgKmPerL = Number(req.body?.avgKmPerL);
    const serviceDue = req.body?.serviceDue ? new Date(req.body.serviceDue) : null;
    const insuranceDue = req.body?.insuranceDue
      ? new Date(req.body.insuranceDue)
      : null;

    if (
      !number ||
      !model ||
      !Number.isFinite(avgKmPerL) ||
      avgKmPerL <= 0 ||
      !serviceDue ||
      Number.isNaN(serviceDue.getTime()) ||
      !insuranceDue ||
      Number.isNaN(insuranceDue.getTime())
    ) {
      return res.status(400).json({
        error:
          'Valid vehicle number, model, average km/L, serviceDue, and insuranceDue dates are required',
      });
    }

    const existing = await Vehicle.findOne({ number });
    if (existing) {
      return res
        .status(409)
        .json({ error: 'A vehicle with this registration number already exists' });
    }

    const vehicle = await Vehicle.create({
      number,
      model,
      avgKmPerL,
      serviceDue,
      insuranceDue,
    });

    return res.status(201).json({ vehicle: vehicle.toPublicJSON() });
  } catch (err) {
    console.error('[vehicles] create error:', err.message);
    return res.status(500).json({ error: 'Failed to create vehicle' });
  }
}

/**
 * Updates an existing vehicle record.
 */
async function updateVehicle(req, res) {
  try {
    const updates = {};

    if (typeof req.body?.number === 'string' && req.body.number.trim()) {
      updates.number = req.body.number.toUpperCase().trim();
    }
    if (typeof req.body?.model === 'string' && req.body.model.trim()) {
      updates.model = req.body.model.trim();
    }
    if (req.body?.avgKmPerL !== undefined) {
      const avgKmPerL = Number(req.body.avgKmPerL);
      if (!Number.isFinite(avgKmPerL) || avgKmPerL <= 0) {
        return res.status(400).json({ error: 'avgKmPerL must be greater than 0' });
      }
      updates.avgKmPerL = avgKmPerL;
    }
    if (req.body?.serviceDue !== undefined) {
      const d = new Date(req.body.serviceDue);
      if (Number.isNaN(d.getTime())) {
        return res.status(400).json({ error: 'Invalid serviceDue date' });
      }
      updates.serviceDue = d;
    }
    if (req.body?.insuranceDue !== undefined) {
      const d = new Date(req.body.insuranceDue);
      if (Number.isNaN(d.getTime())) {
        return res.status(400).json({ error: 'Invalid insuranceDue date' });
      }
      updates.insuranceDue = d;
    }
    if (typeof req.body?.isActive === 'boolean') {
      updates.isActive = req.body.isActive;
    }

    const vehicle = await Vehicle.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    });

    if (!vehicle) {
      return res.status(404).json({ error: 'Vehicle not found' });
    }

    return res.json({ vehicle: vehicle.toPublicJSON() });
  } catch (err) {
    if (err.code === 11000) {
      return res
        .status(409)
        .json({ error: 'A vehicle with this registration number already exists' });
    }
    console.error('[vehicles] update error:', err.message);
    return res.status(500).json({ error: 'Failed to update vehicle' });
  }
}

/**
 * Deletes a vehicle record by ID.
 */
async function deleteVehicle(req, res) {
  try {
    const vehicle = await Vehicle.findByIdAndDelete(req.params.id);
    if (!vehicle) {
      return res.status(404).json({ error: 'Vehicle not found' });
    }
    return res.json({ ok: true });
  } catch (err) {
    console.error('[vehicles] delete error:', err.message);
    return res.status(500).json({ error: 'Failed to delete vehicle' });
  }
}

module.exports = {
  listVehicles,
  createVehicle,
  updateVehicle,
  deleteVehicle,
};
