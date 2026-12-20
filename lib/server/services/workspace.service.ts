import { Types } from "mongoose";
import { ActivityModel, InvitationModel, ProjectModel, TaskModel, UserModel, WorkspaceModel } from "@/lib/db/models";
import { HttpError, isDuplicateKeyError } from "@/lib/server/http";
import { admitMember, evictMember, publish } from "@/lib/server/realtime/broker";
import { MANAGERS } from "@/lib/server/auth/authz";
import type { Invitation, Member, WorkspaceData, WorkspaceRole, WorkspaceSummary } from "@/types";
import { logActivity } from "./activity.service";
import { removeNotifications } from "./notification.service";

type Actor = { _id: unknown; name: string; avatarUrl?: string | null };
type WorkspaceDocLike = {
  _id: unknown;
  name: string;
  slug: string;
  description?: string | null;
  members: Array<{ userId: unknown; role: WorkspaceRole; joinedAt?: Date | null }>;
};

export function toWorkspaceSummary(w: Omit<WorkspaceDocLike, "members">): WorkspaceSummary {
  return { id: String(w._id), name: w.name, slug: w.slug, description: w.description ?? "" };
}

export async function getWorkspaceData(workspace: WorkspaceDocLike, userId: unknown, role: WorkspaceRole): Promise<WorkspaceData> {
  const users = await UserModel.find({ _id: { $in: workspace.members.map((m) => String(m.userId)) } })
    .select("name email avatarUrl")
    .lean();
  const byId = new Map(users.map((u) => [String(u._id), u]));

  const members: Member[] = workspace.members.flatMap((m) => {
    const user = byId.get(String(m.userId));
    if (!user) return [];
    return [{ id: String(user._id), name: user.name, email: user.email, avatarUrl: user.avatarUrl || undefined, role: m.role, joinedAt: m.joinedAt?.toISOString() }];
  });

  // Invitation tokens grant access, so only people who can invite may see them.
  let invitations: Invitation[] = [];
  if (MANAGERS.includes(role)) {
    const docs = await InvitationModel.find({ workspaceId: String(workspace._id), status: "pending", expiresAt: { $gt: new Date() } })
      .populate<{ invitedBy: { name?: string } | null }>("invitedBy", "name")
      .lean();
    invitations = docs
      // An admin invitation is only visible to the owner, who alone may create one.
      .filter((i) => role === "owner" || i.role !== "admin")
      .map((i) => ({ token: i.token, email: i.email, role: i.role as "admin" | "member", invitedBy: i.invitedBy?.name ?? "A teammate", expiresAt: i.expiresAt.toISOString() }));
  }

  return { workspace: toWorkspaceSummary(workspace), role, currentUserId: String(userId), members, invitations };
}

export async function createWorkspace(ownerId: unknown, input: { name: string; slug: string; description: string }) {
  const owner = new Types.ObjectId(String(ownerId));
  try {
    const workspace = await WorkspaceModel.create({
      ...input,
      ownerId: owner,
      members: [{ userId: owner, role: "owner" }],
    });
    await admitMember(String(workspace._id), String(ownerId));
    return toWorkspaceSummary(workspace);
  } catch (err) {
    if (isDuplicateKeyError(err)) throw new HttpError(409, "That workspace URL is already taken");
    throw err;
  }
}

export async function updateWorkspace(workspaceId: unknown, input: { name?: string; slug?: string; description?: string }) {
  try {
    const workspace = await WorkspaceModel.findByIdAndUpdate(String(workspaceId), { $set: input }, { returnDocument: "after", runValidators: true });
    if (!workspace) throw new HttpError(404, "Workspace not found");
    await publish(String(workspaceId), "team.changed", {});
    return toWorkspaceSummary(workspace);
  } catch (err) {
    if (isDuplicateKeyError(err)) throw new HttpError(409, "That workspace URL is already taken");
    throw err;
  }
}

export async function deleteWorkspace(workspaceId: unknown) {
  const id = String(workspaceId);
  await Promise.all([
    TaskModel.deleteMany({ workspaceId: id }),
    ProjectModel.deleteMany({ workspaceId: id }),
    ActivityModel.deleteMany({ workspaceId: id }),
    InvitationModel.deleteMany({ workspaceId: id }),
  ]);
  await WorkspaceModel.deleteOne({ _id: id });
  await removeNotifications({ workspaceId: id });
  await publish(id, "team.changed", {});
}

export async function changeRole(workspaceId: unknown, actor: Actor, memberId: string, role: "admin" | "member") {
  const id = String(workspaceId);
  await WorkspaceModel.updateOne({ _id: id, "members.userId": memberId }, { $set: { "members.$.role": role } });
  const member = await UserModel.findById(memberId).select("name").lean();
  await publish(id, "team.changed", {});
  await logActivity({ workspaceId: id, actor, action: `made ${member?.name ?? "a member"} ${role === "admin" ? "an" : "a"}`, target: role });
}

export async function removeMember(workspaceId: unknown, actor: Actor, memberId: string) {
  const id = String(workspaceId);
  await WorkspaceModel.updateOne({ _id: id }, { $pull: { members: { userId: memberId } } });
  await Promise.all([
    TaskModel.updateMany({ workspaceId: id, assigneeId: memberId }, { $unset: { assigneeId: 1 } }),
    ProjectModel.updateMany({ workspaceId: id }, { $pull: { members: memberId } }),
  ]);
  // Announce first so the removed user's open tabs notice, then cut off their live updates.
  await publish(id, "team.changed", {});
  await evictMember(id, memberId);
  // Task titles from this workspace shouldn't stay with someone who has left it.
  await removeNotifications({ workspaceId: id, recipientId: memberId });
  const member = await UserModel.findById(memberId).select("name").lean();
  await logActivity({ workspaceId: id, actor, action: "removed member", target: member?.name ?? "a member" });
}
