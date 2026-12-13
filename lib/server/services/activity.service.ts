import { ActivityModel, ProjectModel } from "@/lib/db/models";
import { publish } from "@/lib/server/realtime/broker";
import { toActivity } from "@/lib/server/serializers";

type Actor = { name: string; avatarUrl?: string | null };

function initials(name: string) {
  return name.split(/\s+/).map((part) => part[0]).join("").toUpperCase().slice(0, 2) || "U";
}

/** Records who did what. A logging failure never fails the change that already happened. */
export async function logActivity(input: {
  workspaceId: unknown;
  projectId?: unknown;
  projectName?: string;
  taskId?: unknown;
  actor: Actor;
  action: string;
  target: string;
}) {
  try {
    const doc = await ActivityModel.create({
      workspaceId: String(input.workspaceId),
      projectId: input.projectId ? String(input.projectId) : undefined,
      taskId: input.taskId ? String(input.taskId) : undefined,
      // The actor always comes from the authenticated user, never from the request body.
      user: { name: input.actor.name, initials: initials(input.actor.name), avatarUrl: input.actor.avatarUrl ?? undefined },
      action: input.action,
      target: input.target,
    });
    await publish(String(input.workspaceId), "activity.created", { activity: toActivity(doc, input.projectName) });
  } catch (err) {
    console.error("Failed to record activity:", err);
  }
}

export async function listActivities(filter: { workspaceId?: unknown; projectId?: unknown; taskId?: unknown }, limit = 20) {
  const docs = await ActivityModel.find(filter as Record<string, string>).sort({ timestamp: -1 }).limit(limit).lean();
  const projectIds = [...new Set(docs.filter((d) => d.projectId).map((d) => String(d.projectId)))];
  const projects = await ProjectModel.find({ _id: { $in: projectIds } }).select("name").lean();
  const names = new Map(projects.map((p) => [String(p._id), p.name]));
  return docs.map((d) => toActivity(d, names.get(String(d.projectId))));
}
