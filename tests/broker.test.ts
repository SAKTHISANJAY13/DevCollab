import { afterEach, describe, expect, it, vi } from "vitest";

const emit = vi.fn();
const emitUser = vi.fn();
vi.mock("@/lib/server/realtime/socket", () => ({ emitLocal: emit, emitUserLocal: emitUser, evictLocal: vi.fn(), admitLocal: vi.fn() }));

const payload = { taskId: "t", projectId: "p" };

async function freshBroker(redisUrl: string) {
  vi.resetModules();
  delete (globalThis as { __devcollabBroker?: unknown }).__devcollabBroker;
  process.env.REDIS_URL = redisUrl;
  return import("@/lib/server/realtime/broker");
}

afterEach(() => {
  emit.mockClear();
  delete process.env.REDIS_URL;
});

describe("real-time broker", () => {
  it("still delivers locally when Redis is unreachable, without hanging", async () => {
    const { publish } = await freshBroker("redis://127.0.0.1:1");
    const started = Date.now();
    await Promise.all([publish("w", "task.deleted", payload), publish("w", "task.deleted", payload)]);
    expect(Date.now() - started).toBeLessThan(10_000);
    expect(emit).toHaveBeenCalledTimes(2);
  });

  // Run with TEST_REDIS_URL pointing at a disposable Redis.
  it.skipIf(!process.env.TEST_REDIS_URL)("delivers each event exactly once through Redis", async () => {
    const { publish, publishToUser, initBroker } = await freshBroker(process.env.TEST_REDIS_URL!);
    await Promise.all([publish("w", "task.deleted", payload), publish("w", "task.deleted", payload), publish("w", "task.deleted", payload)]);
    await publishToUser("u1", "notifications.changed", {});
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(emit).toHaveBeenCalledTimes(3);
    expect(emitUser).toHaveBeenCalledExactlyOnceWith("u1", "notifications.changed", {});
    const connection = await initBroker();
    expect(connection).not.toBeNull();
    connection!.pub.destroy();
    connection!.sub.destroy();
  });
});
