import { NextResponse } from "next/server";
import { route, parseBody } from "@/lib/server/http";
import { assertRole, MANAGERS, requireWorkspace } from "@/lib/server/auth/authz";
import { createInvitation } from "@/lib/server/services/invitation.service";
import { inviteSchema } from "@/lib/validation";

type Context = { params: Promise<{ workspaceId: string }> };

export const POST = route(async (req: Request, { params }: Context) => {
  const { workspaceId } = await params;
  const { user, workspace, role: myRole } = await requireWorkspace(workspaceId, MANAGERS);
  const { email, role } = await parseBody(req, inviteSchema);
  if (role === "admin") assertRole(myRole, ["owner"], "Only the owner can invite admins");
  const invitation = await createInvitation(workspace, user._id, email, role);
  return NextResponse.json({ invitation }, { status: 201 });
});
