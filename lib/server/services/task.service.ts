import { ActivityModel, TaskModel } from "@/lib/db/models";
import { STATUS_LABELS } from "@/lib/format";
import { HttpError } from "@/lib/server/http";
import { publish } from "@/lib/server/realtime/broker";
import { toComment, toDateString, toTask, USER_FIELDS } from "@/lib/server/serializers";
import type { CreateTaskInput, UpdateTaskInput } from "@/lib/validation";
import type { TaskPosition, TaskStatus } from "@/types";
import { logActivity } from "./activity.service";
import { notifyComment, notifyNewTask, notifyTaskChange, removeNotifications } from "./notification.service";
import { recalculateProgress } from "./project.service";

type Actor = { _id: unknown; name: string; avatarUrl?: string | null };
type ProjectRef = { _id: unknown; workspaceId: unknown; name: string };

export async function getTask(taskId: unknown) {
  const doc = await TaskModel.findById(String(taskId)).populate("assigneeId", USER_FIELDS).lean();
  if (!doc) throw new HttpError(404, "Task not found");
  return toTask(doc);
}

export async function getTaskWithComments(taskId: unknown) {
  const doc = await TaskModel.findById(String(taskId))
    .populate("assigneeId", USER_FIELDS)
    .populate("comments.userId", USER_FIELDS)
    .lean();
  if (!doc) throw new HttpError(404, "Task not found");
  return { task: toTask(doc), comments: doc.comments.map(toComment) };
}

type Ordered = { position?: number | null; createdAt?: Date };

/**
 * Board order. Sorted here because tasks saved before `position` existed have no
 * value, which MongoDB would place ahead of everything instead of treating as 0.
 */
const byBoardOrder = (a: Ordered, b: Ordered) =>
  (a.position ?? 0) - (b.position ?? 0) || (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0);

async function columnOrder(projectId: unknown, status: TaskStatus) {
  const docs = await TaskModel.find({ projectId: String(projectId), status }).select("position createdAt").lean();
  return docs.sort(byBoardOrder);
}

export async function listTasks(projectId: unknown) {
  const docs = await TaskModel.find({ projectId: String(projectId) })
    .populate("assigneeId", USER_FIELDS)
    .lean();
  return docs.sort(byBoardOrder).map(toTask);
}

/** Rewrites positions 0..n-1 for one column with `taskId` placed at `index`. */
async function placeInColumn(projectId: unknown, status: TaskStatus, taskId: string, index: number): Promise<TaskPosition[]> {
  const ids = (await columnOrder(projectId, status)).map((t) => String(t._id)).filter((id) => id !== taskId);
  ids.splice(Math.min(index, ids.length), 0, taskId);
  await TaskModel.bulkWrite(
    ids.map((id, position) => ({ updateOne: { filter: { _id: id }, update: { $set: { position } }, timestamps: false } })),
  );
  return ids.map((id, position) => ({ id, status, position }));
}

async function topPosition(projectId: unknown, status: TaskStatus) {
  const [first] = await columnOrder(projectId, status);
  return first ? (first.position ?? 0) - 1 : 0;
}

export async function createTask(project: ProjectRef, actor: Actor, input: CreateTaskInput) {
  const doc = await TaskModel.create({
    workspaceId: String(project.workspaceId),
    projectId: String(project._id),
    createdBy: String(actor._id),
    title: input.title,
    description: input.description,
    status: input.status,
    priority: input.priority,
    assigneeId: input.assigneeId || undefined,
    dueDate: input.dueDate || undefined,
    position: await topPosition(project._id, input.status),
    completedAt: input.status === "done" ? new Date() : undefined,
  });

  const task = await getTask(doc._id);
  await publish(task.workspaceId, "task.upserted", { task });
  await logActivity({ workspaceId: project.workspaceId, projectId: project._id, projectName: project.name, taskId: doc._id, actor, action: "created task", target: task.title });
  await recalculateProgress(project._id);
  await notifyNewTask(doc, actor);
  return task;
}

export async function updateTask(taskId: string, actor: Actor, input: UpdateTaskInput) {
  const stored = await TaskModel.findById(String(taskId)).populate("assigneeId", USER_FIELDS).lean();
  if (!stored) throw new HttpError(404, "Task not found");
  const before = toTask(stored);
  const set: Record<string, unknown> = {};
  const unset: Record<string, 1> = {};
  const changed: string[] = [];

  for (const field of ["title", "description", "priority", "status"] as const) {
    if (input[field] !== undefined && input[field] !== before[field]) {
      set[field] = input[field];
      changed.push(field);
    }
  }
  if (input.assigneeId !== undefined && input.assigneeId !== (before.assignee?.id ?? "")) {
    if (input.assigneeId) set.assigneeId = input.assigneeId;
    else unset.assigneeId = 1;
    changed.push("assignee");
  }
  if (input.dueDate !== undefined && input.dueDate !== toDateString(before.dueDate ? new Date(before.dueDate) : null)) {
    if (input.dueDate) set.dueDate = input.dueDate;
    else unset.dueDate = 1;
    changed.push("due date");
  }

  const statusChanged = changed.includes("status");
  const status = input.status ?? before.status;
  if (statusChanged) {
    if (status === "done") set.completedAt = new Date();
    else unset.completedAt = 1;
  }

  if (changed.length) {
    await TaskModel.updateOne({ _id: taskId }, { $set: set, $unset: unset }, { runValidators: true });
  }

  let reordered: TaskPosition[] | null = null;
  if (input.index !== undefined) {
    reordered = await placeInColumn(before.projectId, status, taskId, input.index);
  } else if (statusChanged) {
    await TaskModel.updateOne({ _id: taskId }, { $set: { position: await topPosition(before.projectId, status) } }, { timestamps: false });
  }

  const task = await getTask(taskId);
  if (changed.length) await publish(task.workspaceId, "task.upserted", { task });
  if (reordered) await publish(task.workspaceId, "task.reordered", { projectId: task.projectId, items: reordered });

  // Saving without changing anything (or only reordering) is not activity.
  if (changed.length) {
    await logActivity({
      workspaceId: task.workspaceId,
      projectId: task.projectId,
      taskId,
      actor,
      action: statusChanged ? `moved task to ${STATUS_LABELS[status]}` : `changed the ${changed.join(", ")} of`,
      target: task.title,
    });
  }
  if (statusChanged) await recalculateProgress(task.projectId);
  const assignedTo = changed.includes("assignee") ? input.assigneeId || undefined : undefined;
  if (assignedTo || statusChanged) {
    await notifyTaskChange(stored, actor, { title: task.title, assigneeId: assignedTo, status: statusChanged ? status : undefined });
  }
  return task;
}

export async function deleteTask(task: { _id: unknown; workspaceId: unknown; projectId: unknown; title: string }, actor: Actor) {
  const taskId = String(task._id);
  const projectId = String(task.projectId);
  await TaskModel.deleteOne({ _id: taskId });
  await ActivityModel.deleteMany({ taskId });
  await removeNotifications({ taskId });
  await publish(String(task.workspaceId), "task.deleted", { taskId, projectId });
  await logActivity({ workspaceId: task.workspaceId, projectId, actor, action: "deleted task", target: task.title });
  await recalculateProgress(projectId);
}

export async function addComment(taskId: string, actor: Actor, content: string) {
  const updated = await TaskModel.findByIdAndUpdate(
    taskId,
    { $push: { comments: { userId: String(actor._id), content } } },
    { returnDocument: "after" },
  )
    .populate("comments.userId", USER_FIELDS)
    .lean();
  if (!updated) throw new HttpError(404, "Task not found");

  const comment = toComment(updated.comments[updated.comments.length - 1]);
  const task = await getTask(taskId);
  await publish(task.workspaceId, "comment.added", { taskId, comment });
  await publish(task.workspaceId, "task.upserted", { task });
  await logActivity({ workspaceId: task.workspaceId, projectId: task.projectId, taskId, actor, action: "commented on", target: task.title });
  await notifyComment(updated, actor, comment.id);
  return comment;
}
