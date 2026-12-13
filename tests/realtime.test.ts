import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { io as connect, type Socket } from "socket.io-client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { makeUser, makeWorkspace, resetDatabase, type TestUser } from "./helpers";

import { SOCKET_PATH } from "@/events/realtime";
import { getIO, initSocketServer } from "@/lib/server/realtime/socket";
import { evictMember, publish } from "@/lib/server/realtime/broker";

let server: Server, url: string;
let alice: TestUser, bob: TestUser, acme: string, other: string;
const clients: Socket[] = [];

beforeAll(async () => {
  delete process.env.REDIS_URL;
  await resetDatabase();
  [alice, bob] = await Promise.all(["alice", "bob"].map(makeUser));
  acme = await makeWorkspace("Acme", alice);
  other = await makeWorkspace("Other", bob);
  server = createServer();
  initSocketServer(server);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  url = `http://localhost:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  clients.forEach((c) => c.disconnect());
  await getIO()?.close();
  globalThis.__devcollabIO = undefined;
});

function open(token: string | undefined, origin?: string) {
  const client = connect(url, {
    path: SOCKET_PATH,
    addTrailingSlash: false,
    auth: { token },
    reconnection: false,
    extraHeaders: origin ? { origin } : undefined,
  });
  clients.push(client);
  const received: string[] = [];
  client.onAny((event: string, payload: { workspaceId: string }) => received.push(`${event}:${payload.workspaceId}`));
  const ready = new Promise<string>((resolve) => {
    client.on("connect", () => resolve("connected"));
    client.on("connect_error", (err) => resolve(err.message));
  });
  return { client, received, ready };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 150));
const deleted = { taskId: "t", projectId: "p" };

describe("socket authentication", () => {
  it("rejects missing or invalid tokens", async () => {
    expect(await open(undefined).ready).toBe("unauthorized");
    expect(await open("forged").ready).toBe("unauthorized");
    expect(await open("token:clerk_nobody").ready).toBe("unauthorized");
  });

  it("rejects other websites even with a valid token", async () => {
    expect(await open(`token:${alice.clerkUserId}`, "https://evil.example").ready).not.toBe("connected");
  });
});

describe("room authorization", () => {
  it("delivers only to members of the workspace, ignoring client join requests", async () => {
    const a = open(`token:${alice.clerkUserId}`);
    const b = open(`token:${bob.clerkUserId}`);
    expect(await a.ready).toBe("connected");
    expect(await b.ready).toBe("connected");

    b.client.emit("join-workspace", acme);
    b.client.emit("join-project", "p");
    await settle();

    await publish(acme, "task.deleted", deleted);
    await publish(other, "task.deleted", deleted);
    await settle();
    expect(a.received).toEqual([`task.deleted:${acme}`]);
    expect(b.received).toEqual([`task.deleted:${other}`]);

    await evictMember(acme, alice.id);
    await settle();
    await publish(acme, "task.deleted", deleted);
    await settle();
    expect(a.received).toHaveLength(1);
  });
});
