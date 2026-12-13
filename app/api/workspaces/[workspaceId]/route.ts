import { NextResponse } from "next/server";
import { route, parseBody } from "@/lib/server/http";
import { MANAGERS, requireWorkspace } from "@/lib/server/auth/authz";
import { deleteWorkspace, updateWorkspace } from "@/lib/server/services/workspace.service";
import { updateWorkspaceSchema } from "@/lib/validation";

// The target is always named in the URL, so settings can never act on a different workspace.
type Context = { params: Promise<{ workspaceId: string }> };

export const PATCH = route(async (req: Request, { params }: Context) => {
  const { workspaceId } = await params;
  await requireWorkspace(workspaceId, MANAGERS);
  const input = await parseBody(req, updateWorkspaceSchema);
  return NextResponse.json({ workspace: await updateWorkspace(workspaceId, input) });
});

export const DELETE = route(async (_req: Request, { params }: Context) => {
  const { workspaceId } = await params;
  await requireWorkspace(workspaceId, ["owner"]);
  await deleteWorkspace(workspaceId);
  return NextResponse.json({ ok: true });
});
