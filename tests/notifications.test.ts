import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { io as connect, type Socket } from "socket.io-client";
import { Types } from "mongoose";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { call, makeUser, makeWorkspace, params, request, resetDatabase, signIn, type TestUser } from "./helpers";

import * as list from "@/app/api/notifications/route";
import * as count from "@/app/api/notifications/unread-count/route";
import * as one from "@/app/api/notifications/[notificationId]/route";
import * as all from "@/app/api/notifications/read-all/route";
import * as projects from "@/app/api/projects/route";
import * as tasks from "@/app/api/tasks/route";
import * as task from "@/app/api/tasks/[taskId]/route";
import * as comments from "@/app/api/tasks/[taskId]/comments/route";
import * as invite from "@/app/api/workspaces/[workspaceId]/invite/route";
import * as member from "@/app/api/workspaces/[workspaceId]/members/[userId]/route";
import * as byToken from "@/app/api/invitations/[token]/route";
import { SOCKET_PATH } from "@/events/realtime";
import { NotificationModel, TaskModel } from "@/lib/db/models";
import { getIO, initSocketServer } from "@/lib/server/realtime/socket";
import { notifyComment, notifyTaskChange } from "@/lib/server/services/notification.service";
import type { AppNotification } from "@/types";

let owner: TestUser, dev: TestUser, qa: TestUser, bystander: TestUser, outsider: TestUser;
let acme: string, projectId: string;

beforeEach(async () => {
  await resetDatabase();
  [owner, dev, qa, bystander, outsider] = await Promise.all(["olive", "dev", "quinn", "bea", "oscar"].map(makeUser));
  acme = await makeWorkspace("Acme", owner, [[dev, "member"], [qa, "member"], [bystander, "member"]]);
  await makeWorkspace("Elsewhere", outsider);
  signIn(owner);
  projectId = (await call(projects.POST, request({ name: "Board" }))).body.project.id;
});

const newTask = async (extra: object = {}) => (await call(tasks.POST, request({ projectId, title: "Fix login", ...extra }))).body.task.id as string;
const patch = (taskId: string, body: object) => call(task.PATCH, request(body), params({ taskId }));
const comment = (taskId: string) => call(comments.POST, request({ content: "looks good" }), params({ taskId }));
const inviteByEmail = (email: string) => call(invite.POST, request({ email }), params({ workspaceId: acme }));

async function inbox(user: TestUser, query = "") {
  signIn(user);
  const { body } = await call(list.GET, request(undefined, `http://test.local/api/notifications${query}`));
  return body as { notifications: AppNotification[]; nextCursor: string | null };
}
const types = async (user: TestUser) => (await inbox(user)).notifications.map((n) => n.type);
const unread = async (user: TestUser) => (signIn(user), (await call(count.GET)).body.count as number);

describe("who is notified", () => {
  it("tells the assignee, on creation and on reassignment, never the actor", async () => {
    const id = await newTask({ assigneeId: dev.id });
    signIn(owner);
    await patch(id, { assigneeId: qa.id });
    await patch(id, { assigneeId: owner.id }); // assigning yourself

    const [first] = (await inbox(dev)).notifications;
    expect(first).toMatchObject({ type: "task_assigned", isRead: false, href: `/dashboard/board?project=${projectId}&task=${id}` });
    expect(first.message).toContain("olive assigned you “Fix login”");
    expect(await types(qa)).toEqual(["task_assigned"]);
    expect(await types(owner)).toEqual([]);
    expect(await types(bystander)).toEqual([]);
  });

  it("tells the task's participants about a status change", async () => {
    const id = await newTask({ assigneeId: dev.id });
    signIn(qa);
    await comment(id);
    signIn(dev);
    await patch(id, { status: "done" });

    expect((await inbox(owner)).notifications[0]).toMatchObject({ type: "task_status", message: "dev moved “Fix login” to Done" }); // creator
    expect((await types(qa))[0]).toBe("task_status"); // commenter
    expect(await types(dev)).not.toContain("task_status"); // did it
    expect(await types(bystander)).toEqual([]);
    expect(await types(outsider)).toEqual([]);
  });

  it("sends one notification, not two, when assigning and moving at once", async () => {
    const id = await newTask();
    signIn(owner);
    await patch(id, { assigneeId: dev.id, status: "in-progress" });
    expect(await types(dev)).toEqual(["task_assigned"]);
  });

  it("is quiet when nothing relevant changed", async () => {
    const id = await newTask({ assigneeId: dev.id });
    signIn(owner);
    await patch(id, { title: "Renamed", assigneeId: dev.id, status: "todo" });
    await patch(id, { status: "todo", index: 0 });
    expect(await types(dev)).toEqual(["task_assigned"]);
  });

  it("tells the assignee, creator and earlier commenters about a comment", async () => {
    const id = await newTask({ assigneeId: dev.id });
    signIn(qa);
    await comment(id);
    signIn(dev);
    await comment(id);

    expect((await types(owner)).filter((t) => t === "comment")).toHaveLength(2);
    expect((await types(qa)).filter((t) => t === "comment")).toHaveLength(1); // dev's, not their own
    expect((await types(dev)).filter((t) => t === "comment")).toHaveLength(1);
    expect(await types(bystander)).toEqual([]);
  });

  it("invites an existing user with a working link, and drops stale ones", async () => {
    const first = (await inviteByEmail(outsider.email)).body.invitation.token;
    expect((await inbox(outsider)).notifications[0]).toMatchObject({ type: "invitation", href: `/invite/${first}`, message: "olive invited you to join Acme as a member" });
    expect(await types(owner)).toEqual([]);

    signIn(owner);
    const second = (await inviteByEmail(outsider.email)).body.invitation.token;
    expect((await inbox(outsider)).notifications.map((n) => n.href)).toEqual([`/invite/${second}`]);

    signIn(owner);
    await call(byToken.DELETE, request(), params({ token: second }));
    expect(await types(outsider)).toEqual([]);
  });

  it("forgets a workspace's notifications for someone removed from it, and a deleted task's", async () => {
    await newTask({ assigneeId: dev.id });
    signIn(owner);
    await patch(await newTask(), { assigneeId: qa.id });
    await call(member.DELETE, request(), params({ workspaceId: acme, userId: dev.id }));
    expect(await types(dev)).toEqual([]);
    expect(await types(qa)).toEqual(["task_assigned"]);

    signIn(owner);
    const [n] = await NotificationModel.find({ recipientId: qa.id });
    await call(task.DELETE, request(), params({ taskId: String(n.taskId) }));
    expect(await types(qa)).toEqual([]);

  });
});

describe("duplicates and failures", () => {
  it("handles the same event twice without notifying twice", async () => {
    const id = await newTask();
    const before = (await TaskModel.findById(id).lean())!;
    const actor = { _id: owner.id, name: "olive" };
    const change = { title: "Fix login", assigneeId: dev.id };
    await Promise.all([notifyTaskChange(before, actor, change), notifyTaskChange(before, actor, change)]);
    await notifyTaskChange(before, actor, change);
    expect(await NotificationModel.countDocuments({ recipientId: dev.id })).toBe(1);

    const commented = { ...before, assigneeId: new Types.ObjectId(dev.id) };
    await notifyComment(commented, actor, "c1");
    await notifyComment(commented, actor, "c1");
    expect(await NotificationModel.countDocuments({ recipientId: dev.id, type: "comment" })).toBe(1);
  });

  it("notifies again for a genuinely new change", async () => {
    const id = await newTask({ assigneeId: dev.id });
    signIn(owner);
    for (const status of ["done", "todo", "done"]) await patch(id, { status });
    expect((await types(dev)).filter((t) => t === "task_status")).toHaveLength(3);
  });

  it("never fails the task, comment or invitation when storing a notification fails", async () => {
    const id = await newTask();
    vi.spyOn(NotificationModel, "bulkWrite").mockRejectedValue(new Error("boom"));
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    signIn(owner);
    expect((await call(tasks.POST, request({ projectId, title: "extra", assigneeId: dev.id }))).status).toBe(201);
    expect((await patch(id, { assigneeId: dev.id, status: "done" })).status).toBe(200);
    signIn(dev);
    expect((await comment(id)).status).toBe(201);
    signIn(owner);
    expect((await inviteByEmail(outsider.email)).status).toBe(201);
    expect(quiet).toHaveBeenCalled();
  });

  afterEach(() => vi.restoreAllMocks());
});

describe("reading", () => {
  const three = async () => {
    for (const title of ["one a", "two b", "six c"]) {
      signIn(owner);
      await newTask({ title, assigneeId: dev.id });
    }
  };

  it("needs sign-in", async () => {
    signIn(null);
    expect((await call(list.GET, request())).status).toBe(401);
    expect((await call(count.GET)).status).toBe(401);
    expect((await call(all.PATCH)).status).toBe(401);
    expect((await call(one.PATCH, request({}), params({ notificationId: String(new Types.ObjectId()) }))).status).toBe(401);
  });

  it("pages newest first, stays stored, and exposes no internal ids", async () => {
    await three();
    const first = await inbox(dev, "?limit=2");
    expect(first.notifications.map((n) => n.message.slice(-3))).toEqual([" c”", " b”"]);
    const rest = await inbox(dev, `?limit=2&cursor=${first.nextCursor}`);
    expect(rest.notifications.map((n) => n.message.slice(-3))).toEqual([" a”"]);
    expect(rest.nextCursor).toBeNull();
    expect((await inbox(dev)).notifications).toHaveLength(3); // a later visit
    expect(Object.keys(first.notifications[0]).sort()).toEqual(["createdAt", "href", "id", "isRead", "message", "title", "type", "workspaceId"]);
    for (const bad of ["?limit=0", "?limit=999", "?cursor=nope"]) {
      signIn(dev);
      expect((await call(list.GET, request(undefined, `http://test.local/api/notifications${bad}`))).status).toBe(400);
    }
  });

  it("counts unread and marks one or all as read", async () => {
    await three();
    expect(await unread(dev)).toBe(3);
    const [newest] = (await inbox(dev)).notifications;
    signIn(dev);
    expect((await call(one.PATCH, request({}), params({ notificationId: newest.id }))).status).toBe(200);
    expect((await call(one.PATCH, request({}), params({ notificationId: newest.id }))).status).toBe(200);
    expect(await unread(dev)).toBe(2);
    signIn(dev);
    await call(all.PATCH);
    expect(await unread(dev)).toBe(0);
    expect((await inbox(dev)).notifications.every((n) => n.isRead)).toBe(true);
  });

  it("keeps each user to their own notifications", async () => {
    await three();
    const [theirs] = (await inbox(dev)).notifications;
    expect((await inbox(qa)).notifications).toEqual([]);
    signIn(qa);
    expect((await call(one.PATCH, request({}), params({ notificationId: theirs.id }))).status).toBe(404);
    expect((await call(one.PATCH, request({}), params({ notificationId: "junk" }))).status).toBe(404);
    await call(all.PATCH);
    expect(await unread(dev)).toBe(3);
  });
});

describe("live delivery", () => {
  let server: Server, url: string;
  const clients: Socket[] = [];

  beforeAll(async () => {
    delete process.env.REDIS_URL;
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

  async function listen(token: string) {
    const client = connect(url, { path: SOCKET_PATH, addTrailingSlash: false, auth: { token, userId: dev.id }, reconnection: false });
    clients.push(client);
    const received: Array<[string, { notification?: AppNotification }]> = [];
    client.onAny((event: string, payload) => received.push([event, payload]));
    const result = await new Promise<string>((resolve) => {
      client.on("connect", () => resolve("connected"));
      client.on("connect_error", (err) => resolve(err.message));
    });
    return { client, received, result, mine: () => received.filter(([e]) => e.startsWith("notification")) };
  }
  const settle = () => new Promise((resolve) => setTimeout(resolve, 200));

  it("refuses unauthenticated sockets", async () => {
    expect((await listen("forged")).result).toBe("unauthorized");
  });

  it("reaches only the recipient, whatever a client claims or asks to join", async () => {
    const recipient = await listen(`token:${dev.clerkUserId}`);
    // Sends the recipient's id in the handshake and asks for their room.
    const snoop = await listen(`token:${qa.clerkUserId}`);
    snoop.client.emit("join", `user:${dev.id}`);
    snoop.client.emit("join-user", dev.id);
    await settle();

    signIn(owner);
    await newTask({ assigneeId: dev.id });
    await settle();

    expect(recipient.mine()).toHaveLength(1);
    expect(recipient.mine()[0][1].notification).toMatchObject({ type: "task_assigned", isRead: false });
    expect(snoop.mine()).toEqual([]);

    signIn(dev);
    await call(all.PATCH);
    await settle();
    expect(recipient.mine().at(-1)![0]).toBe("notifications.changed");
    expect(snoop.mine()).toEqual([]);
  });

  it("delivers an invitation to someone outside the workspace", async () => {
    const guest = await listen(`token:${outsider.clerkUserId}`);
    signIn(owner);
    await inviteByEmail(outsider.email);
    await settle();
    expect(guest.mine()[0][1].notification?.type).toBe("invitation");
  });
});
