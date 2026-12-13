import { NextResponse } from "next/server";
import { HttpError, route, parseBody } from "@/lib/server/http";
import { assertRole, MANAGERS, requireWorkspace, roleOf } from "@/lib/server/auth/authz";
import { changeRole, removeMember } from "@/lib/server/services/workspace.service";
import { roleSchema } from "@/lib/validation";

type Context = { params: Promise<{ workspaceId: string; userId: string }> };

async function requireTarget({ params }: Context) {
  const { workspaceId, userId } = await params;
  const access = await requireWorkspace(workspaceId, MANAGERS);
  const targetRole = roleOf(access.workspace, userId);
  if (!targetRole) throw new HttpError(404, "Member not found");
  if (targetRole === "owner") throw new HttpError(403, "The workspace owner can't be changed or removed");
  return { ...access, workspaceId, targetId: userId, targetRole };
}

export const PATCH = route(async (req: Request, context: Context) => {
  const { user, role, workspaceId, targetId } = await requireTarget(context);
  assertRole(role, ["owner"], "Only the owner can change roles");
  const body = await parseBody(req, roleSchema);
  await changeRole(workspaceId, user, targetId, body.role);
  return NextResponse.json({ ok: true });
});

export const DELETE = route(async (_req: Request, context: Context) => {
  const { user, role, workspaceId, targetId, targetRole } = await requireTarget(context);
  if (targetRole === "admin") assertRole(role, ["owner"], "Only the owner can remove an admin");
  await removeMember(workspaceId, user, targetId);
  return NextResponse.json({ ok: true });
});
