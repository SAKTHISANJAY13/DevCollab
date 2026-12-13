import { NextResponse } from "next/server";
import { route } from "@/lib/server/http";
import { requireActiveWorkspace } from "@/lib/server/auth/authz";
import { getWorkspaceData } from "@/lib/server/services/workspace.service";

/** The active workspace with its members and (for managers) pending invitations. */
export const GET = route(async () => {
  const { user, workspace, role } = await requireActiveWorkspace();
  return NextResponse.json(await getWorkspaceData(workspace, user._id, role));
});
