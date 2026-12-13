import { NextResponse } from "next/server";
import { route, parseBody } from "@/lib/server/http";
import { assertWorkspaceMembers, requireTask } from "@/lib/server/auth/authz";
import { deleteTask, getTaskWithComments, updateTask } from "@/lib/server/services/task.service";
import { listActivities } from "@/lib/server/services/activity.service";
import { updateTaskSchema } from "@/lib/validation";

type Context = { params: Promise<{ taskId: string }> };

export const GET = route(async (_req: Request, { params }: Context) => {
  const { taskId } = await params;
  await requireTask(taskId);
  const [details, activities] = await Promise.all([getTaskWithComments(taskId), listActivities({ taskId })]);
  return NextResponse.json({ ...details, activities });
});

export const PATCH = route(async (req: Request, { params }: Context) => {
  const { taskId } = await params;
  const { user, workspace } = await requireTask(taskId);
  const input = await parseBody(req, updateTaskSchema);
  if (input.assigneeId) assertWorkspaceMembers(workspace, [input.assigneeId]);
  return NextResponse.json({ task: await updateTask(taskId, user, input) });
});

export const DELETE = route(async (_req: Request, { params }: Context) => {
  const { taskId } = await params;
  const { user, task } = await requireTask(taskId);
  await deleteTask(task, user);
  return NextResponse.json({ ok: true });
});
