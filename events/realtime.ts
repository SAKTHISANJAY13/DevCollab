/** Server → client real-time events. Every event belongs to exactly one workspace. */
import type { Activity, AppNotification, Comment, Project, Task, TaskPosition } from "@/types";

export type RealtimeEvents = {
  "task.upserted": { task: Task };
  "task.deleted": { taskId: string; projectId: string };
  "task.reordered": { projectId: string; items: TaskPosition[] };
  "comment.added": { taskId: string; comment: Comment };
  "project.upserted": { project: Project };
  "project.deleted": { projectId: string };
  "activity.created": { activity: Activity };
  /** Members, roles or invitations changed. Carries no data: clients refetch with their own permissions. */
  "team.changed": Record<string, never>;
};

/** Private events, sent only to one user's own room, whichever workspace they have open. */
export type UserEvents = {
  "notification.created": { notification: AppNotification };
  /** Read state changed or notifications were removed: refetch. */
  "notifications.changed": Record<string, never>;
};

export type UserEventName = keyof UserEvents;

export type RealtimeEventName = keyof RealtimeEvents;

/** The socket envelope adds the workspace so clients can ignore other workspaces they belong to. */
export type RealtimePayload<E extends RealtimeEventName> = RealtimeEvents[E] & { workspaceId: string };

export const SOCKET_PATH = "/api/socket/io";
