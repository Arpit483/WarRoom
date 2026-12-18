import 'dotenv/config';
import mongoose from 'mongoose';

export async function connectDB() {
  const { MONGODB_URI } = process.env;

  if (!MONGODB_URI) {
    const error = new Error('MONGODB_URI is not set');
    console.error(`MongoDB connection failed: ${error.message}`);
    throw error;
  }

  try {
    await mongoose.connect(MONGODB_URI);
    console.log('MongoDB connected successfully');
  } catch (error) {
    console.error(`MongoDB connection failed: ${error.message}`);
    throw error;
  }
}
