import { ActivityModel, ProjectModel, TaskModel } from "@/lib/db/models";
import { HttpError, isDuplicateKeyError } from "@/lib/server/http";
import { publish } from "@/lib/server/realtime/broker";
import { toProject, USER_FIELDS } from "@/lib/server/serializers";
import type { CreateProjectInput, UpdateProjectInput } from "@/lib/validation";
import { logActivity } from "./activity.service";
import { removeNotifications } from "./notification.service";

type Actor = { _id: unknown; name: string; avatarUrl?: string | null };

export async function getProject(projectId: unknown) {
  const doc = await ProjectModel.findById(String(projectId)).populate("members", USER_FIELDS).lean();
  if (!doc) throw new HttpError(404, "Project not found");
  return toProject(doc);
}

export async function listProjects(workspaceId: unknown) {
  const docs = await ProjectModel.find({ workspaceId: String(workspaceId) })
    .populate("members", USER_FIELDS)
    .sort({ createdAt: -1 })
    .lean();
  return docs.map(toProject);
}

export async function createProject(workspaceId: unknown, actor: Actor, input: CreateProjectInput) {
  const base = input.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || "project";
  const { startDate, dueDate, ...fields } = input;

  let doc;
  for (let attempt = 0; !doc; attempt++) {
    const slug = attempt === 0 ? base : `${base}-${Math.random().toString(36).slice(2, 6)}`;
    try {
      doc = await ProjectModel.create({
        ...fields,
        slug,
        workspaceId: String(workspaceId),
        createdBy: String(actor._id),
        startDate: startDate || undefined,
        dueDate: dueDate || undefined,
      });
    } catch (err) {
      // The unique index is the source of truth; try another slug rather than checking first.
      if (!isDuplicateKeyError(err) || attempt >= 3) throw err;
    }
  }

  const project = await getProject(doc._id);
  await publish(project.workspaceId, "project.upserted", { project });
  await logActivity({ workspaceId, projectId: doc._id, projectName: project.name, actor, action: "created project", target: project.name });
  return project;
}

export async function updateProject(projectId: unknown, actor: Actor, input: UpdateProjectInput) {
  const { startDate, dueDate, ...fields } = input;
  const set: Record<string, unknown> = { ...fields };
  const unset: Record<string, 1> = {};
  for (const [key, value] of Object.entries({ startDate, dueDate })) {
    if (value === "") unset[key] = 1;
    else if (value !== undefined) set[key] = value;
  }

  await ProjectModel.updateOne({ _id: String(projectId) }, { $set: set, $unset: unset }, { runValidators: true });
  const project = await getProject(projectId);
  await publish(project.workspaceId, "project.upserted", { project });
  await logActivity({ workspaceId: project.workspaceId, projectId, projectName: project.name, actor, action: "updated project", target: project.name });
  return project;
}

export async function deleteProject(project: { _id: unknown; workspaceId: unknown; name: string }, actor: Actor) {
  const projectId = String(project._id);
  const workspaceId = String(project.workspaceId);
  await TaskModel.deleteMany({ projectId });
  await ActivityModel.deleteMany({ projectId });
  await removeNotifications({ projectId });
  await ProjectModel.deleteOne({ _id: projectId });
  await publish(workspaceId, "project.deleted", { projectId });
  await logActivity({ workspaceId, actor, action: "deleted project", target: project.name });
}

/** Keeps `progress` equal to the share of done tasks. Broadcasts only when it actually changes. */
export async function recalculateProgress(projectId: unknown) {
  const id = String(projectId);
  const [total, done] = await Promise.all([
    TaskModel.countDocuments({ projectId: id }),
    TaskModel.countDocuments({ projectId: id, status: "done" }),
  ]);
  const progress = total ? Math.round((done / total) * 100) : 0;
  const result = await ProjectModel.updateOne({ _id: id, progress: { $ne: progress } }, { $set: { progress } });
  if (result.modifiedCount) {
    const project = await getProject(id);
    await publish(project.workspaceId, "project.upserted", { project });
  }
}
