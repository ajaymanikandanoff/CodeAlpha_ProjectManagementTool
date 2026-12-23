import mongoose from 'mongoose';
import { env } from './env.js';

let memoryServer;

export async function connectDB(uri = env.mongoUri) {
  if (mongoose.connection.readyState === 1) return mongoose.connection;

  let connectionString = uri;
  if (!connectionString && env.nodeEnv !== 'production') {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    memoryServer = await MongoMemoryServer.create({
      instance: { launchTimeout: 30000 },
    });
    connectionString = memoryServer.getUri('strata_pm');
  }

  if (!connectionString) {
    throw new Error('MONGODB_URI is required in production. See server/.env.example.');
  }

  mongoose.set('strictQuery', true);
  await mongoose.connect(connectionString, {
    maxPoolSize: 20,
    serverSelectionTimeoutMS: 10000,
  });
  return mongoose.connection;
}

export async function disconnectDB() {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = undefined;
  }
}
