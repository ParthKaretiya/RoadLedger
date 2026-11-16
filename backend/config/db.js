const mongoose = require('mongoose');

/**
 * Connects Mongoose to the MongoDB Atlas URI configured in MONGO_URI.
 */
async function connectDB() {
  const uri = process.env.MONGO_URI;

  if (!uri || uri.includes('<db_password>')) {
    console.warn(
      '[db] MONGO_URI is missing or still contains <db_password>. Update backend/.env with your Atlas password to connect.'
    );
    return false;
  }

  try {
    const conn = await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 8000,
    });
    console.log(`[db] MongoDB connected: ${conn.connection.host}/${conn.connection.name}`);
    return true;
  } catch (err) {
    console.error('[db] MongoDB connection error:', err.message);
    return false;
  }
}

module.exports = connectDB;
