import { NextResponse } from "next/server";
import { HttpError, route, parseBody } from "@/lib/server/http";
import { assertWorkspaceMembers, requireProject } from "@/lib/server/auth/authz";
import { createTask, listTasks } from "@/lib/server/services/task.service";
import { createTaskSchema } from "@/lib/validation";

export const GET = route(async (req: Request) => {
  const projectId = new URL(req.url).searchParams.get("projectId");
  if (!projectId) throw new HttpError(400, "projectId is required");
  await requireProject(projectId);
  return NextResponse.json({ tasks: await listTasks(projectId) });
});

export const POST = route(async (req: Request) => {
  const input = await parseBody(req, createTaskSchema);
  // The workspace is taken from the project, never from the request.
  const { user, project, workspace } = await requireProject(input.projectId);
  if (input.assigneeId) assertWorkspaceMembers(workspace, [input.assigneeId]);
  return NextResponse.json({ task: await createTask(project, user, input) }, { status: 201 });
});
