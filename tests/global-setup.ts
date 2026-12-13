import { MongoMemoryServer } from "mongodb-memory-server";

/** Tests only ever talk to a throwaway database started here, never to MONGODB_URI from .env files. */
export default async function setup() {
  const server = await MongoMemoryServer.create();
  process.env.MONGODB_URI = `${server.getUri()}devcollab-test`;
  return () => server.stop();
}
