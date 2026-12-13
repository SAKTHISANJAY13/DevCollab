import { NextResponse } from "next/server";
import { route, parseBody } from "@/lib/server/http";
import { requireTask } from "@/lib/server/auth/authz";
import { addComment } from "@/lib/server/services/task.service";
import { commentSchema } from "@/lib/validation";

type Context = { params: Promise<{ taskId: string }> };

export const POST = route(async (req: Request, { params }: Context) => {
  const { taskId } = await params;
  const { user } = await requireTask(taskId);
  const { content } = await parseBody(req, commentSchema);
  return NextResponse.json({ comment: await addComment(taskId, user, content) }, { status: 201 });
});
