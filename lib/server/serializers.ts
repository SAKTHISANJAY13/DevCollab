/**
 * Turns database documents into API shapes. Only fields listed here ever leave
 * the server, so Clerk ids and emails don't leak through populated references.
 */
import type { Activity, Comment, Person, Project, Task } from "@/types";

type Id = { toString(): string };
type UserRef = { _id: Id; name?: string; avatarUrl?: string };

const isUserRef = (value: unknown): value is UserRef =>
  typeof value === "object" && value !== null && "name" in value && "_id" in value;

export const toDateString = (value?: Date | null) => (value ? new Date(value).toISOString().slice(0, 10) : "");

export function toPerson(user: unknown): Person | null {
  if (!isUserRef(user)) return null;
  return { id: user._id.toString(), name: user.name || "Member", avatarUrl: user.avatarUrl || undefined };
}

export const USER_FIELDS = "name avatarUrl";

export function toProject(doc: {
  _id: Id;
  workspaceId: Id;
  name: string;
  description?: string | null;
  requirements?: string | null;
  category?: string | null;
  status: string;
  priority: string;
  progress?: number | null;
  startDate?: Date | null;
  dueDate?: Date | null;
  members?: unknown[];
  createdBy: Id;
}): Project {
  return {
    id: doc._id.toString(),
    workspaceId: doc.workspaceId.toString(),
    name: doc.name,
    description: doc.description ?? "",
    requirements: doc.requirements ?? "",
    category: doc.category ?? "",
    status: doc.status as Project["status"],
    priority: doc.priority as Project["priority"],
    progress: doc.progress ?? 0,
    startDate: toDateString(doc.startDate),
    dueDate: toDateString(doc.dueDate),
    members: (doc.members ?? []).map(toPerson).filter((p): p is Person => p !== null),
    createdBy: doc.createdBy.toString(),
  };
}

export function toTask(doc: {
  _id: Id;
  workspaceId: Id;
  projectId: Id;
  title: string;
  description?: string | null;
  status: string;
  priority: string;
  position?: number | null;
  dueDate?: Date | null;
  assigneeId?: unknown;
  comments?: unknown[];
}): Task {
  return {
    id: doc._id.toString(),
    workspaceId: doc.workspaceId.toString(),
    projectId: doc.projectId.toString(),
    title: doc.title,
    description: doc.description ?? "",
    status: doc.status as Task["status"],
    priority: doc.priority as Task["priority"],
    position: doc.position ?? 0,
    dueDate: toDateString(doc.dueDate),
    assignee: toPerson(doc.assigneeId),
    commentCount: doc.comments?.length ?? 0,
  };
}

export function toComment(comment: { _id?: Id; content: string; createdAt?: Date; userId: unknown }): Comment {
  return {
    id: String(comment._id),
    content: comment.content,
    createdAt: new Date(comment.createdAt ?? Date.now()).toISOString(),
    author: toPerson(comment.userId) ?? { id: "", name: "Former member" },
  };
}

export function toActivity(
  doc: {
    _id: Id;
    workspaceId: Id;
    projectId?: Id | null;
    taskId?: Id | null;
    user?: { name?: string; avatarUrl?: string | null } | null;
    action: string;
    target: string;
    timestamp?: Date | null;
  },
  projectName?: string,
): Activity {
  return {
    id: doc._id.toString(),
    workspaceId: doc.workspaceId.toString(),
    projectId: doc.projectId?.toString(),
    projectName,
    taskId: doc.taskId?.toString(),
    actor: { name: doc.user?.name || "Member", avatarUrl: doc.user?.avatarUrl || undefined },
    action: doc.action,
    target: doc.target,
    timestamp: new Date(doc.timestamp ?? Date.now()).toISOString(),
  };
}
