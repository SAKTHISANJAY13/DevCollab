/**
 * The only place that decides who may touch what. Every protected route starts
 * with one of these `require*` calls. A resource in a workspace you don't belong
 * to is reported as "not found", so ids can't be probed.
 */
import { cache } from "react";
import { auth, currentUser } from "@clerk/nextjs/server";
import { cookies } from "next/headers";
import { isValidObjectId } from "mongoose";
import { connectDb } from "@/lib/db/mongoose";
import { ProjectModel, TaskModel, UserModel, WorkspaceModel } from "@/lib/db/models";
import { HttpError, isDuplicateKeyError } from "@/lib/server/http";
import type { WorkspaceRole } from "@/types";

export const WORKSPACE_COOKIE = "workspaceId";
export const workspaceCookieOptions = {
  path: "/",
  maxAge: 60 * 60 * 24 * 365,
  sameSite: "lax",
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
} as const;

export const MANAGERS: WorkspaceRole[] = ["owner", "admin"];

type WorkspaceLike = { members: Array<{ userId: unknown; role: WorkspaceRole }> };

export function roleOf(workspace: WorkspaceLike, userId: unknown): WorkspaceRole | null {
  const id = String(userId);
  return workspace.members.find((m) => String(m.userId) === id)?.role ?? null;
}

/** The signed-in user's database record, created from Clerk on first sight. */
export const getCurrentUser = cache(async () => {
  const { userId: clerkUserId } = await auth();
  if (!clerkUserId) return null;

  await connectDb();
  const existing = await UserModel.findOne({ clerkUserId });
  if (existing) return existing;

  const clerkUser = await currentUser();
  if (!clerkUser) return null;
  const email = (clerkUser.primaryEmailAddress ?? clerkUser.emailAddresses[0])?.emailAddress ?? "";
  try {
    return await UserModel.create({
      clerkUserId,
      email: email.toLowerCase(),
      name: clerkUser.fullName || clerkUser.firstName || email.split("@")[0] || "User",
      avatarUrl: clerkUser.imageUrl,
    });
  } catch (err) {
    // Two first requests raced; the other one created the record.
    if (isDuplicateKeyError(err)) return UserModel.findOne({ clerkUserId });
    throw err;
  }
});

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) throw new HttpError(401, "Please sign in");
  return user;
}

/** The workspace chosen in the sidebar (cookie), or the user's first one. */
export async function findActiveWorkspace(id: unknown) {
  const userId = String(id);
  await connectDb();
  const chosen = (await cookies()).get(WORKSPACE_COOKIE)?.value;
  if (chosen && isValidObjectId(chosen)) {
    const workspace = await WorkspaceModel.findOne({ _id: chosen, "members.userId": userId });
    if (workspace) return workspace;
  }
  return WorkspaceModel.findOne({ "members.userId": userId }).sort({ createdAt: 1 });
}

export async function requireActiveWorkspace() {
  const user = await requireUser();
  const workspace = await findActiveWorkspace(user._id);
  if (!workspace) throw new HttpError(404, "Create or join a workspace first");
  return { user, workspace, role: roleOf(workspace, user._id)! };
}

async function membershipFor(user: { _id: unknown }, workspaceId: unknown, notFound: string) {
  const workspace = await WorkspaceModel.findById(workspaceId);
  const role = workspace ? roleOf(workspace, user._id) : null;
  if (!workspace || !role) throw new HttpError(404, notFound);
  return { workspace, role };
}

export function assertRole(role: WorkspaceRole, allowed: WorkspaceRole[], message = "You don't have permission to do that") {
  if (!allowed.includes(role)) throw new HttpError(403, message);
}

export async function requireWorkspace(workspaceId: string, allowed?: WorkspaceRole[]) {
  const user = await requireUser();
  if (!isValidObjectId(workspaceId)) throw new HttpError(404, "Workspace not found");
  const { workspace, role } = await membershipFor(user, workspaceId, "Workspace not found");
  if (allowed) assertRole(role, allowed);
  return { user, workspace, role };
}

export async function requireProject(projectId: string) {
  const user = await requireUser();
  const project = isValidObjectId(projectId) ? await ProjectModel.findById(projectId) : null;
  if (!project) throw new HttpError(404, "Project not found");
  const membership = await membershipFor(user, project.workspaceId, "Project not found");
  return { user, project, ...membership };
}

export async function requireTask(taskId: string) {
  const user = await requireUser();
  const task = isValidObjectId(taskId) ? await TaskModel.findById(taskId) : null;
  if (!task) throw new HttpError(404, "Task not found");
  const membership = await membershipFor(user, task.workspaceId, "Task not found");
  return { user, task, ...membership };
}

/** Assignees and project members must belong to the resource's workspace. */
export function assertWorkspaceMembers(workspace: WorkspaceLike, userIds: string[]) {
  if (userIds.some((id) => !roleOf(workspace, id))) {
    throw new HttpError(400, "Only members of this workspace can be assigned");
  }
}
