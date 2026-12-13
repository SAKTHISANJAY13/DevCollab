import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { route, parseBody } from "@/lib/server/http";
import { requireWorkspace, WORKSPACE_COOKIE, workspaceCookieOptions } from "@/lib/server/auth/authz";
import { switchWorkspaceSchema } from "@/lib/validation";

export const POST = route(async (req: Request) => {
  const { workspaceId } = await parseBody(req, switchWorkspaceSchema);
  await requireWorkspace(workspaceId);
  (await cookies()).set(WORKSPACE_COOKIE, workspaceId, workspaceCookieOptions);
  return NextResponse.json({ workspaceId });
});
