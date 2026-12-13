import mongoose from "mongoose";

const globalForDb = globalThis as typeof globalThis & { __mongoosePromise?: Promise<typeof mongoose> };

/** Returns the shared connection, opening it on first use. Throws if the database is unreachable. */
export function connectDb(): Promise<typeof mongoose> {
  if (!globalForDb.__mongoosePromise) {
    const uri = process.env.MONGODB_URI;
    if (!uri) return Promise.reject(new Error("Missing environment variable: MONGODB_URI"));
    globalForDb.__mongoosePromise = mongoose
      .connect(uri, { bufferCommands: false, maxPoolSize: 10, serverSelectionTimeoutMS: 5000 })
      .catch((err) => {
        globalForDb.__mongoosePromise = undefined; // retry on the next request
        throw err;
      });
  }
  return globalForDb.__mongoosePromise;
}
