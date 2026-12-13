import { beforeAll, describe, expect, it } from "vitest";
import { call, makeUser, makeWorkspace, params, request, resetDatabase, signIn, type TestUser } from "./helpers";

import * as projects from "@/app/api/projects/route";
import * as project from "@/app/api/projects/[projectId]/route";
import * as tasks from "@/app/api/tasks/route";
import * as task from "@/app/api/tasks/[taskId]/route";
import * as comments from "@/app/api/tasks/[taskId]/comments/route";
import * as workspaceRoute from "@/app/api/workspace/route";
import * as workspaceById from "@/app/api/workspaces/[workspaceId]/route";
import * as switchRoute from "@/app/api/workspaces/switch/route";
import * as invite from "@/app/api/workspaces/[workspaceId]/invite/route";
import * as member from "@/app/api/workspaces/[workspaceId]/members/[userId]/route";
import * as dashboard from "@/app/api/dashboard/route";
import { ProjectModel, TaskModel, WorkspaceModel } from "@/lib/db/models";

let owner: TestUser, admin: TestUser, dev: TestUser, outsider: TestUser;
let acme: string, other: string, projectId: string, taskId: string;

beforeAll(async () => {
  await resetDatabase();
  [owner, admin, dev, outsider] = await Promise.all(["olive", "ada", "devon", "mallory"].map(makeUser));
  acme = await makeWorkspace("Acme", owner, [[admin, "admin"], [dev, "member"]]);
  other = await makeWorkspace("Other", outsider);

  signIn(owner);
  projectId = (await call(projects.POST, request({ name: "Secret roadmap" }))).body.project.id;
  taskId = (await call(tasks.POST, request({ projectId, title: "Confidential task" }))).body.task.id;
});

describe("signed out", () => {
  it("is refused", async () => {
    signIn(null);
    expect((await call(projects.GET)).status).toBe(401);
    expect((await call(dashboard.GET)).status).toBe(401);
    expect((await call(task.GET, request(), params({ taskId }))).status).toBe(401);
  });
});

describe("workspace isolation", () => {
  it("hides another workspace's project and task from every operation", async () => {
    signIn(outsider);
    const attempts = [
      call(project.GET, request(), params({ projectId })),
      call(project.PATCH, request({ name: "Hijacked" }), params({ projectId })),
      call(project.DELETE, request(), params({ projectId })),
      call(tasks.GET, request(undefined, `http://test.local/api/tasks?projectId=${projectId}`)),
      call(tasks.POST, request({ projectId, title: "Planted" })),
      call(task.GET, request(), params({ taskId })),
      call(task.PATCH, request({ title: "Hijacked" }), params({ taskId })),
      call(task.DELETE, request(), params({ taskId })),
      call(comments.POST, request({ content: "hello" }), params({ taskId })),
    ];
    for (const result of await Promise.all(attempts)) expect(result.status).toBe(404);

    expect((await ProjectModel.findById(projectId))?.name).toBe("Secret roadmap");
    expect((await TaskModel.findById(taskId))?.title).toBe("Confidential task");
    expect(await TaskModel.countDocuments()).toBe(1);
  });

  it("does not list it either, even with a forged workspace cookie", async () => {
    signIn(outsider);
    const { cookies } = await import("next/headers");
    (await cookies()).set("workspaceId", acme);
    expect((await call(projects.GET)).body.projects).toEqual([]);
    expect((await call(workspaceRoute.GET)).body.workspace.id).toBe(other);
    expect((await call(dashboard.GET)).body.metrics.totalTasks).toBe(0);
  });

  it("refuses switching to, changing or inviting into a workspace you don't belong to", async () => {
    signIn(outsider);
    expect((await call(switchRoute.POST, request({ workspaceId: acme }))).status).toBe(404);
    expect((await call(workspaceById.PATCH, request({ name: "Pwned" }), params({ workspaceId: acme }))).status).toBe(404);
    expect((await call(workspaceById.DELETE, request(), params({ workspaceId: acme }))).status).toBe(404);
    expect((await call(invite.POST, request({ email: "m@example.test" }), params({ workspaceId: acme }))).status).toBe(404);
  });
});

describe("roles", () => {
  it("lets members work on tasks but not manage the workspace", async () => {
    signIn(dev);
    expect((await call(task.PATCH, request({ priority: "high" }), params({ taskId }))).status).toBe(200);
    expect((await call(workspaceById.PATCH, request({ name: "Renamed" }), params({ workspaceId: acme }))).status).toBe(403);
    expect((await call(invite.POST, request({ email: "x@example.test" }), params({ workspaceId: acme }))).status).toBe(403);
    expect((await call(member.DELETE, request(), params({ workspaceId: acme, userId: admin.id }))).status).toBe(403);
    expect((await call(project.DELETE, request(), params({ projectId }))).status).toBe(403);
  });

  it("does not show members the invite links", async () => {
    signIn(owner);
    await call(invite.POST, request({ email: "new@example.test" }), params({ workspaceId: acme }));
    signIn(dev);
    expect((await call(workspaceRoute.GET)).body.invitations).toEqual([]);
    signIn(admin);
    expect((await call(workspaceRoute.GET)).body.invitations).toHaveLength(1);
  });

  it("keeps admins from escalating", async () => {
    signIn(admin);
    expect((await call(invite.POST, request({ email: "a@example.test", role: "admin" }), params({ workspaceId: acme }))).status).toBe(403);
    expect((await call(member.PATCH, request({ role: "admin" }), params({ workspaceId: acme, userId: dev.id }))).status).toBe(403);
    expect((await call(member.DELETE, request(), params({ workspaceId: acme, userId: owner.id }))).status).toBe(403);
    expect((await call(workspaceById.DELETE, request(), params({ workspaceId: acme }))).status).toBe(403);
  });

  it("only assigns workspace members", async () => {
    signIn(owner);
    expect((await call(task.PATCH, request({ assigneeId: outsider.id }), params({ taskId }))).status).toBe(400);
    expect((await call(project.PATCH, request({ members: [outsider.id] }), params({ projectId }))).status).toBe(400);
    expect((await call(tasks.POST, request({ projectId, title: "x task", assigneeId: outsider.id }))).status).toBe(400);
  });

  it("removes a member's access, assignments and project membership together", async () => {
    signIn(owner);
    await call(task.PATCH, request({ assigneeId: dev.id }), params({ taskId }));
    await call(project.PATCH, request({ members: [dev.id] }), params({ projectId }));
    expect((await call(member.DELETE, request(), params({ workspaceId: acme, userId: dev.id }))).status).toBe(200);

    expect((await TaskModel.findById(taskId))?.assigneeId).toBeUndefined();
    expect((await ProjectModel.findById(projectId))?.members).toHaveLength(0);
    signIn(dev);
    expect((await call(task.GET, request(), params({ taskId }))).status).toBe(404);
  });
});

describe("settings act on the workspace they name", () => {
  it("renames and deletes only the workspace in the URL, not the active one", async () => {
    const second = await makeWorkspace("Second", owner);
    signIn(owner); // no cookie: the active workspace is Acme, the oldest
    await call(workspaceById.PATCH, request({ name: "Second renamed" }), params({ workspaceId: second }));
    expect((await WorkspaceModel.findById(acme))?.name).toBe("Acme");
    expect((await WorkspaceModel.findById(second))?.name).toBe("Second renamed");

    await call(workspaceById.DELETE, request(), params({ workspaceId: second }));
    expect(await WorkspaceModel.findById(second)).toBeNull();
    expect(await WorkspaceModel.findById(acme)).not.toBeNull();
    expect(await ProjectModel.countDocuments({ workspaceId: acme })).toBe(1);
  });
});
