import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { currentUser } from "@clerk/nextjs/server";
import { route, HttpError } from "@/lib/server/http";
import { assertRole, MANAGERS, requireUser, requireWorkspace, WORKSPACE_COOKIE, workspaceCookieOptions } from "@/lib/server/auth/authz";
import { connectDb } from "@/lib/db/mongoose";
import { InvitationModel } from "@/lib/db/models";
import { publish } from "@/lib/server/realtime/broker";
import { acceptInvitation, previewInvitation } from "@/lib/server/services/invitation.service";
import { removeNotifications } from "@/lib/server/services/notification.service";

type Context = { params: Promise<{ token: string }> };

/** Public: shows who the link is for before signing in. */
export const GET = route(async (_req: Request, { params }: Context) => {
  await connectDb();
  return NextResponse.json({ invitation: await previewInvitation((await params).token) });
});

export const POST = route(async (_req: Request, { params }: Context) => {
  const user = await requireUser();
  const clerkUser = await currentUser();
  const verifiedEmails = (clerkUser?.emailAddresses ?? [])
    .filter((e) => e.verification?.status === "verified")
    .map((e) => e.emailAddress);

  const { workspaceId } = await acceptInvitation((await params).token, user, verifiedEmails);
  (await cookies()).set(WORKSPACE_COOKIE, workspaceId, workspaceCookieOptions);
  return NextResponse.json({ workspaceId });
});

/** Revoke. */
export const DELETE = route(async (_req: Request, { params }: Context) => {
  await requireUser();
  const invitation = await InvitationModel.findOne({ token: (await params).token });
  if (!invitation) throw new HttpError(404, "Invitation not found");
  const workspaceId = String(invitation.workspaceId);
  const { role } = await requireWorkspace(workspaceId, MANAGERS);
  if (invitation.role === "admin") assertRole(role, ["owner"], "Only the owner can revoke an admin invitation");
  await invitation.deleteOne();
  await removeNotifications({ invitationId: invitation._id });
  await publish(workspaceId, "team.changed", {});
  return NextResponse.json({ ok: true });
});
