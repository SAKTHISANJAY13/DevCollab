import { NextResponse } from "next/server";
import { HttpError, route, parseBody } from "@/lib/server/http";
import { assertWorkspaceMembers, MANAGERS, requireProject } from "@/lib/server/auth/authz";
import { deleteProject, getProject, updateProject } from "@/lib/server/services/project.service";
import { listActivities } from "@/lib/server/services/activity.service";
import { updateProjectSchema } from "@/lib/validation";

type Context = { params: Promise<{ projectId: string }> };

export const GET = route(async (_req: Request, { params }: Context) => {
  const { projectId } = await params;
  const { user, role } = await requireProject(projectId);
  const [project, activities] = await Promise.all([getProject(projectId), listActivities({ projectId })]);
  return NextResponse.json({
    project,
    activities,
    canDelete: MANAGERS.includes(role) || project.createdBy === String(user._id),
  });
});

export const PATCH = route(async (req: Request, { params }: Context) => {
  const { projectId } = await params;
  const { user, project, workspace } = await requireProject(projectId);
  const input = await parseBody(req, updateProjectSchema);
  if (input.members) assertWorkspaceMembers(workspace, input.members);

  // A partial update must still leave the dates in order.
  const start = input.startDate ?? project.startDate?.toISOString().slice(0, 10) ?? "";
  const due = input.dueDate ?? project.dueDate?.toISOString().slice(0, 10) ?? "";
  if (start && due && start > due) throw new HttpError(400, "Start date cannot be after the due date");

  return NextResponse.json({ project: await updateProject(projectId, user, input) });
});

export const DELETE = route(async (_req: Request, { params }: Context) => {
  const { projectId } = await params;
  const { user, project, role } = await requireProject(projectId);
  if (!MANAGERS.includes(role) && String(project.createdBy) !== String(user._id)) {
    throw new HttpError(403, "Only admins or the project's creator can delete it");
  }
  await deleteProject(project, user);
  return NextResponse.json({ ok: true });
});
