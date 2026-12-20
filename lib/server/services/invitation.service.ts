import { randomBytes } from "crypto";
import { InvitationModel, UserModel, WorkspaceModel } from "@/lib/db/models";
import { HttpError } from "@/lib/server/http";
import { admitMember, publish } from "@/lib/server/realtime/broker";
import { logActivity } from "./activity.service";
import { notifyInvitation, removeNotifications } from "./notification.service";

const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export async function createInvitation(
  workspace: { _id: unknown; members: Array<{ userId: unknown }> },
  inviterId: unknown,
  email: string,
  role: "admin" | "member",
) {
  const workspaceId = String(workspace._id);
  const existingUser = await UserModel.findOne({ email }).select("_id").lean();
  if (existingUser && workspace.members.some((m) => String(m.userId) === String(existingUser._id))) {
    throw new HttpError(409, "That person is already a member of this workspace");
  }

  // Re-inviting replaces the old link, and its notification.
  const replaced = await InvitationModel.find({ workspaceId, email, status: { $ne: "accepted" } }).select("_id").lean();
  if (replaced.length) {
    const ids = replaced.map((i) => i._id);
    await InvitationModel.deleteMany({ _id: { $in: ids } });
    await removeNotifications({ invitationId: { $in: ids } });
  }
  const invitation = await InvitationModel.create({
    workspaceId,
    email,
    role,
    token: randomBytes(32).toString("hex"),
    invitedBy: String(inviterId),
    expiresAt: new Date(Date.now() + INVITATION_TTL_MS),
  });
  await publish(workspaceId, "team.changed", {});
  await notifyInvitation(invitation, inviterId);
  return { token: invitation.token, email, role };
}

async function findPending(token: string) {
  const invitation = await InvitationModel.findOne({ token: String(token) });
  if (!invitation || invitation.status !== "pending" || invitation.expiresAt < new Date()) {
    throw new HttpError(404, "This invitation link is invalid or has expired");
  }
  return invitation;
}

/** What the holder of a link may see before signing in. */
export async function previewInvitation(token: string) {
  const invitation = await findPending(token);
  const workspace = await WorkspaceModel.findById(invitation.workspaceId).select("name").lean();
  if (!workspace) throw new HttpError(404, "This invitation link is invalid or has expired");
  return { email: invitation.email, role: invitation.role, workspaceName: workspace.name };
}

/**
 * Joins the workspace. `verifiedEmails` must come from the identity provider:
 * holding the link is not enough, you also have to own the invited address.
 */
export async function acceptInvitation(
  token: string,
  user: { _id: unknown; name: string; avatarUrl?: string | null },
  verifiedEmails: string[],
) {
  const invitation = await findPending(token);
  if (!verifiedEmails.some((e) => e.toLowerCase() === invitation.email.toLowerCase())) {
    throw new HttpError(403, `This invitation is for ${invitation.email}. Sign in with that email address.`);
  }

  // Claim the invitation atomically so it can only ever be used once.
  const claimed = await InvitationModel.findOneAndUpdate(
    { _id: invitation._id, status: "pending" },
    { $set: { status: "accepted" } },
  );
  if (!claimed) throw new HttpError(409, "This invitation has already been used");

  const workspaceId = String(invitation.workspaceId);
  const userId = String(user._id);
  const joined = await WorkspaceModel.updateOne(
    { _id: workspaceId, "members.userId": { $ne: userId } },
    { $push: { members: { userId, role: invitation.role } } },
  );
  if (joined.modifiedCount) {
    await admitMember(workspaceId, userId);
    await publish(workspaceId, "team.changed", {});
    await logActivity({ workspaceId, actor: user, action: "joined the", target: "workspace" });
  }
  return { workspaceId };
}
