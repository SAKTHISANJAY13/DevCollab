/**
 * In-app notifications. The `notify*` and `remove*` functions run after the
 * operation that caused them has succeeded, so they log failures and never throw.
 */
import { Types } from "mongoose";
import { InvitationModel, NotificationModel, UserModel, WorkspaceModel, type NotificationType } from "@/lib/db/models";
import { STATUS_LABELS } from "@/lib/format";
import { HttpError } from "@/lib/server/http";
import { publishToUser } from "@/lib/server/realtime/broker";
import type { AppNotification, TaskStatus } from "@/types";

type Actor = { _id: unknown; name: string };
type Draft = {
  recipientId: string;
  actorId: string;
  workspaceId: string;
  projectId?: string;
  taskId?: string;
  invitationId?: string;
  type: NotificationType;
  title: string;
  message: string;
  dedupeKey: string;
};

/** The parts of a task document needed to decide who hears about it. */
export type TaskSnapshot = {
  _id: unknown;
  workspaceId: unknown;
  projectId: unknown;
  title: string;
  createdBy?: unknown;
  assigneeId?: unknown;
  comments?: Array<{ userId?: unknown }>;
  updatedAt?: Date;
};

/** A reference may be an id or a populated document. */
const idOf = (ref: unknown): string =>
  !ref ? "" : String((ref as { _id?: unknown })._id ?? ref);

async function safely(label: string, work: () => Promise<unknown>) {
  try {
    await work();
  } catch (err) {
    console.error(`[notifications] ${label} failed:`, err instanceof Error ? err.message : err);
  }
}

type Stored = Omit<Draft, "recipientId" | "actorId" | "dedupeKey" | "workspaceId" | "projectId" | "taskId" | "invitationId"> & {
  _id: unknown;
  workspaceId: unknown;
  projectId?: unknown;
  taskId?: unknown;
  invitationId?: unknown;
  isRead?: boolean | null;
  createdAt?: Date;
};

/** Adds each notification's destination. Only fields listed here leave the server. */
async function present(docs: Stored[]): Promise<AppNotification[]> {
  const invitationIds = docs.flatMap((d) => (d.invitationId ? [String(d.invitationId)] : []));
  const pending = invitationIds.length
    ? await InvitationModel.find({ _id: { $in: invitationIds }, status: "pending", expiresAt: { $gt: new Date() } }).select("token").lean()
    : [];
  const tokens = new Map(pending.map((i) => [String(i._id), i.token]));

  return docs.map((d) => {
    const token = tokens.get(String(d.invitationId));
    const href =
      d.type === "invitation"
        ? token
          ? `/invite/${token}`
          : null
        : d.taskId
          ? `/dashboard/board?project=${d.projectId}&task=${d.taskId}`
          : "/dashboard";
    return {
      id: String(d._id),
      type: d.type,
      title: d.title,
      message: d.message,
      isRead: Boolean(d.isRead),
      createdAt: new Date(d.createdAt ?? Date.now()).toISOString(),
      workspaceId: String(d.workspaceId),
      href,
    };
  });
}

/** Stores what hasn't been stored before, then pushes only that to each recipient. */
async function deliver(drafts: Draft[]) {
  if (!drafts.length) return;
  const result = await NotificationModel.bulkWrite(
    drafts.map((draft) => ({
      updateOne: {
        filter: { recipientId: draft.recipientId, dedupeKey: draft.dedupeKey },
        update: { $setOnInsert: draft },
        upsert: true,
      },
    })),
    { ordered: false },
  );
  const ids = Object.values(result.upsertedIds);
  if (!ids.length) return;

  const docs = await NotificationModel.find({ _id: { $in: ids } }).lean();
  const shaped = await present(docs);
  await Promise.all(docs.map((doc, i) => publishToUser(String(doc.recipientId), "notification.created", { notification: shaped[i] })));
}

/** Current members of the workspace among `candidates`, without the person who acted. */
async function membersAmong(workspaceId: string, candidates: unknown[], actorId: string) {
  const wanted = new Set(candidates.map(idOf).filter((id) => id && id !== actorId));
  if (!wanted.size) return [];
  const workspace = await WorkspaceModel.findById(workspaceId).select("members.userId").lean();
  return (workspace?.members ?? []).map((m) => String(m.userId)).filter((id) => wanted.has(id));
}

/** Assignee, creator and anyone who has commented. */
const participants = (task: TaskSnapshot) => [task.assigneeId, task.createdBy, ...(task.comments ?? []).map((c) => c.userId)];

function aboutTask(task: TaskSnapshot, actor: Actor) {
  return {
    actorId: String(actor._id),
    workspaceId: String(task.workspaceId),
    projectId: String(task.projectId),
    taskId: String(task._id),
  };
}

/**
 * Assignment and status changes to one task. `before` is the task as it was:
 * two requests that read the same version produce the same keys.
 */
export function notifyTaskChange(
  before: TaskSnapshot,
  actor: Actor,
  change: { title: string; assigneeId?: string; status?: TaskStatus },
) {
  return safely("task change", async () => {
    const base = aboutTask(before, actor);
    const version = before.updatedAt?.getTime() ?? 0;
    const drafts: Draft[] = [];

    const assigned = change.assigneeId ? await membersAmong(base.workspaceId, [change.assigneeId], base.actorId) : [];
    for (const recipientId of assigned) {
      drafts.push({
        ...base,
        recipientId,
        type: "task_assigned",
        title: "Task assigned to you",
        message: `${actor.name} assigned you “${change.title}”`,
        dedupeKey: `assigned:${base.taskId}:${version}`,
      });
    }

    if (change.status) {
      // The assignee after this change; whoever was just assigned already has a notification.
      const audience = participants({ ...before, assigneeId: change.assigneeId ?? before.assigneeId });
      const recipients = await membersAmong(base.workspaceId, audience, base.actorId);
      for (const recipientId of recipients.filter((id) => !assigned.includes(id))) {
        drafts.push({
          ...base,
          recipientId,
          type: "task_status",
          title: "Task status updated",
          message: `${actor.name} moved “${change.title}” to ${STATUS_LABELS[change.status]}`,
          dedupeKey: `status:${base.taskId}:${version}:${change.status}`,
        });
      }
    }
    await deliver(drafts);
  });
}

export function notifyNewTask(task: TaskSnapshot, actor: Actor) {
  return safely("new task", async () => {
    const base = aboutTask(task, actor);
    const recipients = await membersAmong(base.workspaceId, [task.assigneeId], base.actorId);
    await deliver(
      recipients.map((recipientId) => ({
        ...base,
        recipientId,
        type: "task_assigned" as const,
        title: "Task assigned to you",
        message: `${actor.name} assigned you “${task.title}”`,
        dedupeKey: `assigned:${base.taskId}:new`,
      })),
    );
  });
}

export function notifyComment(task: TaskSnapshot, actor: Actor, commentId: string) {
  return safely("comment", async () => {
    const base = aboutTask(task, actor);
    const recipients = await membersAmong(base.workspaceId, participants(task), base.actorId);
    await deliver(
      recipients.map((recipientId) => ({
        ...base,
        recipientId,
        type: "comment" as const,
        title: "New comment",
        message: `${actor.name} commented on “${task.title}”`,
        dedupeKey: `comment:${commentId}`,
      })),
    );
  });
}

/** Only people who already have an account can be notified in the app. */
export function notifyInvitation(invitation: { _id: unknown; email: string; role: string; workspaceId: unknown }, inviterId: unknown) {
  return safely("invitation", async () => {
    const users = await UserModel.find({ email: invitation.email }).select("_id").lean();
    const recipients = users.map((u) => String(u._id)).filter((id) => id !== String(inviterId));
    if (!recipients.length) return;
    const [workspace, inviter] = await Promise.all([
      WorkspaceModel.findById(invitation.workspaceId).select("name").lean(),
      UserModel.findById(inviterId).select("name").lean(),
    ]);
    await deliver(
      recipients.map((recipientId) => ({
        recipientId,
        actorId: String(inviterId),
        workspaceId: String(invitation.workspaceId),
        invitationId: String(invitation._id),
        type: "invitation" as const,
        title: "Workspace invitation",
        message: `${inviter?.name ?? "A teammate"} invited you to join ${workspace?.name ?? "a workspace"} as ${invitation.role === "admin" ? "an admin" : "a member"}`,
        dedupeKey: `invitation:${invitation._id}`,
      })),
    );
  });
}

/** Deletes notifications that no longer point anywhere and refreshes their owners' bells. */
export function removeNotifications(filter: Record<string, unknown>) {
  return safely("cleanup", async () => {
    const owners = await NotificationModel.distinct("recipientId", filter);
    if (!owners.length) return;
    await NotificationModel.deleteMany(filter);
    await Promise.all(owners.map((id) => publishToUser(String(id), "notifications.changed", {})));
  });
}

// ---- Reading. Every query is scoped to the signed-in user. ----

const cursorOf = (doc: { _id: unknown; createdAt?: Date }) => `${doc.createdAt!.getTime()}_${doc._id}`;

export async function listNotifications(userId: unknown, { limit, cursor }: { limit: number; cursor?: string }) {
  const filter: Record<string, unknown> = { recipientId: String(userId) };
  if (cursor) {
    const [time, id] = cursor.split("_");
    const at = new Date(Number(time));
    filter.$or = [{ createdAt: { $lt: at } }, { createdAt: at, _id: { $lt: new Types.ObjectId(id) } }];
  }
  const docs = await NotificationModel.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit + 1)
    .lean();
  const page = docs.slice(0, limit);
  return { notifications: await present(page), nextCursor: docs.length > limit ? cursorOf(page[page.length - 1]) : null };
}

export const unreadCount = (userId: unknown) => NotificationModel.countDocuments({ recipientId: String(userId), isRead: false });

export async function markRead(userId: unknown, notificationId: string) {
  const result = await NotificationModel.updateOne({ _id: notificationId, recipientId: String(userId) }, { $set: { isRead: true } });
  // Someone else's notification is indistinguishable from one that doesn't exist.
  if (!result.matchedCount) throw new HttpError(404, "Notification not found");
  if (result.modifiedCount) await publishToUser(String(userId), "notifications.changed", {});
}

export async function markAllRead(userId: unknown) {
  const result = await NotificationModel.updateMany({ recipientId: String(userId), isRead: false }, { $set: { isRead: true } });
  if (result.modifiedCount) await publishToUser(String(userId), "notifications.changed", {});
}
