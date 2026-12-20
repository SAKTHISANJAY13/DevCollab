import { createClient } from "redis";
import type { RealtimeEventName, RealtimeEvents, UserEventName, UserEvents } from "@/events/realtime";
import { admitLocal, emitLocal, emitUserLocal, evictLocal } from "./socket";

/**
 * Publishes real-time events. With REDIS_URL set, messages go through Redis so
 * every app instance delivers them to its own sockets. Without Redis, or while
 * Redis is unreachable, they are delivered by this process only.
 */

const CHANNEL = "devcollab:realtime";
const RETRY_AFTER_MS = 30_000;

type Message =
  | { type: "emit"; workspaceId: string; event: RealtimeEventName; payload: object }
  | { type: "user"; userId: string; event: UserEventName; payload: object }
  | { type: "evict" | "admit"; workspaceId: string; userId: string };

type RedisClient = ReturnType<typeof createClient>;
type Connection = { pub: RedisClient; sub: RedisClient };

type BrokerState = { connection: Promise<Connection | null> | null; failedAt: number };

// Kept on globalThis: the pages and app router bundles load separate module copies.
const globalForBroker = globalThis as typeof globalThis & { __devcollabBroker?: BrokerState };
const state: BrokerState = (globalForBroker.__devcollabBroker ??= { connection: null, failedAt: 0 });

function deliver(message: Message) {
  if (message.type === "emit") emitLocal(message.workspaceId, message.event, message.payload);
  else if (message.type === "user") emitUserLocal(message.userId, message.event, message.payload);
  else if (message.type === "evict") evictLocal(message.workspaceId, message.userId);
  else admitLocal(message.workspaceId, message.userId);
}

function createRedis(url: string, hasConnected: () => boolean): RedisClient {
  const client = createClient({
    url,
    disableOfflineQueue: true,
    socket: {
      connectTimeout: 3000,
      // Give up quickly on the first connection; afterwards keep trying with backoff.
      reconnectStrategy: (retries) =>
        !hasConnected() && retries >= 2 ? new Error("Redis unreachable") : Math.min(200 * (retries + 1), 5000),
    },
  });
  // Without an "error" listener a dropped connection would crash the process.
  client.on("error", (err: Error) => console.warn("[realtime] Redis error:", err.message));
  return client;
}

async function connect(url: string): Promise<Connection | null> {
  let connected = false;
  const pub = createRedis(url, () => connected);
  const sub = createRedis(url, () => connected);
  try {
    await Promise.all([pub.connect(), sub.connect()]);
    await sub.subscribe(CHANNEL, (raw) => {
      try {
        deliver(JSON.parse(raw) as Message);
      } catch (err) {
        console.warn("[realtime] ignored malformed message:", err);
      }
    });
    connected = true;
    return { pub, sub };
  } catch (err) {
    console.warn("[realtime] Redis unavailable, delivering locally:", err instanceof Error ? err.message : err);
    for (const client of [pub, sub]) if (client.isOpen) client.destroy();
    state.failedAt = Date.now();
    state.connection = null;
    return null;
  }
}

/** Concurrent callers share one connection attempt, so there is only ever one subscription. */
export function initBroker(): Promise<Connection | null> {
  const url = process.env.REDIS_URL;
  if (!url) return Promise.resolve(null);
  if (state.connection) return state.connection;
  if (Date.now() - state.failedAt < RETRY_AFTER_MS) return Promise.resolve(null);
  state.connection = connect(url);
  return state.connection;
}

async function send(message: Message) {
  try {
    const connection = await initBroker();
    if (connection?.pub.isReady && connection.sub.isReady) {
      await connection.pub.publish(CHANNEL, JSON.stringify(message));
      return;
    }
  } catch (err) {
    console.warn("[realtime] publish failed, delivering locally:", err instanceof Error ? err.message : err);
  }
  deliver(message);
}

/** Never throws: a real-time failure must not fail a write that already succeeded. */
export function publish<E extends RealtimeEventName>(workspaceId: string, event: E, payload: RealtimeEvents[E]) {
  return send({ type: "emit", workspaceId, event, payload });
}

/** A private event for one user. Never throws. */
export function publishToUser<E extends UserEventName>(userId: string, event: E, payload: UserEvents[E]) {
  return send({ type: "user", userId, event, payload });
}

export const evictMember = (workspaceId: string, userId: string) => send({ type: "evict", workspaceId, userId });
export const admitMember = (workspaceId: string, userId: string) => send({ type: "admit", workspaceId, userId });
