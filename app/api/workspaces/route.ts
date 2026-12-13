import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { route, parseBody } from "@/lib/server/http";
import { findActiveWorkspace, requireUser, WORKSPACE_COOKIE, workspaceCookieOptions } from "@/lib/server/auth/authz";
import { WorkspaceModel } from "@/lib/db/models";
import { createWorkspace, toWorkspaceSummary } from "@/lib/server/services/workspace.service";
import { createWorkspaceSchema } from "@/lib/validation";

export const GET = route(async () => {
  const user = await requireUser();
  const [workspaces, active] = await Promise.all([
    WorkspaceModel.find({ "members.userId": String(user._id) }).sort({ createdAt: 1 }),
    findActiveWorkspace(user._id),
  ]);
  return NextResponse.json({
    workspaces: workspaces.map(toWorkspaceSummary),
    activeWorkspaceId: active ? String(active._id) : null,
  });
});

export const POST = route(async (req: Request) => {
  const user = await requireUser();
  const input = await parseBody(req, createWorkspaceSchema);
  const workspace = await createWorkspace(user._id, input);
  (await cookies()).set(WORKSPACE_COOKIE, workspace.id, workspaceCookieOptions);
  return NextResponse.json({ workspace }, { status: 201 });
});
