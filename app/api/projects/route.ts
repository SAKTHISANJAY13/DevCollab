import { NextResponse } from "next/server";
import { route, parseBody } from "@/lib/server/http";
import { assertWorkspaceMembers, requireActiveWorkspace } from "@/lib/server/auth/authz";
import { createProject, listProjects } from "@/lib/server/services/project.service";
import { createProjectSchema } from "@/lib/validation";

export const GET = route(async () => {
  const { workspace } = await requireActiveWorkspace();
  return NextResponse.json({ projects: await listProjects(workspace._id) });
});

export const POST = route(async (req: Request) => {
  const { user, workspace } = await requireActiveWorkspace();
  const input = await parseBody(req, createProjectSchema);
  assertWorkspaceMembers(workspace, input.members);
  const project = await createProject(workspace._id, user, input);
  return NextResponse.json({ project }, { status: 201 });
});
