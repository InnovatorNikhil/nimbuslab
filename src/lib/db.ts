import mongoose from 'mongoose';

export type DbSession = mongoose.ClientSession | null;

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
  supportsTransactions: boolean | null;
}

declare global {
  var __nimbusMongoose: MongooseCache | undefined;
}

const cached: MongooseCache = global.__nimbusMongoose ?? {
  conn: null,
  promise: null,
  supportsTransactions: null,
};
global.__nimbusMongoose = cached;

/**
 * Helper to avoid passing `{ session: null }` explicitly to Mongoose write methods.
 */
export function sessionOptions(
  session: DbSession
): { session: mongoose.ClientSession } | undefined {
  return session ? { session } : undefined;
}

/**
 * Serverless-safe cached MongoDB Atlas connection.
 * Prevents connection storms across Vercel function invocations and HMR reloads.
 */
export async function connectDB(): Promise<typeof mongoose> {
  if (cached.conn) {
    return cached.conn;
  }

  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGODB_URI environment variable is not defined.');
  }

  if (!cached.promise) {
    cached.promise = mongoose
      .connect(uri, {
        bufferCommands: false,
        maxPoolSize: 10,
        serverSelectionTimeoutMS: 5000,
      })
      .then((instance) => instance);
  }

  try {
    cached.conn = await cached.promise;
  } catch (error) {
    cached.promise = null;
    throw error;
  }

  return cached.conn;
}

async function detectTransactionSupport(instance: typeof mongoose): Promise<boolean> {
  if (cached.supportsTransactions !== null) {
    return cached.supportsTransactions;
  }

  try {
    const db = instance.connection.db;
    if (!db) {
      return false;
    }
    const hello = await db.admin().command({ hello: 1 });
    const supported = Boolean(hello.setName || hello.msg === 'isdbgrid');
    cached.supportsTransactions = supported;
    return supported;
  } catch {
    return false;
  }
}

/**
 * Runs a callback inside a MongoDB multi-document ACID transaction when connected
 * to a replica set (e.g., MongoDB Atlas) or mongos.
 *
 * When running against a standalone local MongoDB instance (no replica set),
 * executes with `session = null` so services rely on their conditional atomic
 * `$inc`/status guards and compensating rollback logic instead of throwing
 * `IllegalOperation: Transaction numbers are only allowed on a replica set member or mongos`.
 */
export async function withTransaction<T>(fn: (session: DbSession) => Promise<T>): Promise<T> {
  const instance = await connectDB();
  const useTransactions = await detectTransactionSupport(instance);

  if (!useTransactions) {
    return fn(null);
  }

  const session = await mongoose.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}
