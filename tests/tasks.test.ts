import { beforeAll, describe, expect, it } from "vitest";
import { Types } from "mongoose";
import { call, makeUser, makeWorkspace, params, request, resetDatabase, signIn, type TestUser } from "./helpers";

import * as projects from "@/app/api/projects/route";
import * as tasks from "@/app/api/tasks/route";
import * as task from "@/app/api/tasks/[taskId]/route";
import * as comments from "@/app/api/tasks/[taskId]/comments/route";
import { ActivityModel, ProjectModel, TaskModel } from "@/lib/db/models";
import { getMetrics } from "@/lib/server/services/metrics.service";

let owner: TestUser, acme: string, projectId: string;
const ids: Record<string, string> = {};

beforeAll(async () => {
  await resetDatabase();
  owner = await makeUser("olive");
  acme = await makeWorkspace("Acme", owner);
  signIn(owner);
  projectId = (await call(projects.POST, request({ name: "Board" }))).body.project.id;
  for (const title of ["first", "second", "third"]) {
    ids[title] = (await call(tasks.POST, request({ projectId, title }))).body.task.id;
  }
});

const column = async (status: string) => {
  const { body } = await call(tasks.GET, request(undefined, `http://test.local/api/tasks?projectId=${projectId}`));
  return (body.tasks as Array<{ title: string; status: string }>).filter((t) => t.status === status).map((t) => t.title);
};
const patch = (title: string, body: object) => call(task.PATCH, request(body), params({ taskId: ids[title] }));

describe("ordering", () => {
  it("puts new tasks on top and keeps a manual order", async () => {
    expect(await column("todo")).toEqual(["third", "second", "first"]);
    await patch("first", { status: "todo", index: 0 });
    expect(await column("todo")).toEqual(["first", "third", "second"]);
  });

  it("inserts at the requested place in another column", async () => {
    await patch("third", { status: "done", index: 0 });
    await patch("second", { status: "done", index: 1 });
    expect(await column("done")).toEqual(["third", "second"]);
    expect(await column("todo")).toEqual(["first"]);
  });
});

describe("task fields", () => {
  it("sets and clears a due date and assignee", async () => {
    expect((await patch("first", { dueDate: "2030-01-15", assigneeId: owner.id })).body.task).toMatchObject({ dueDate: "2030-01-15", assignee: { id: owner.id } });
    expect((await patch("first", { dueDate: "", assigneeId: "" })).body.task).toMatchObject({ dueDate: "", assignee: null });
  });

  it("rejects invalid input", async () => {
    expect((await patch("first", { status: "blocked" })).status).toBe(400);
    expect((await patch("first", { dueDate: "tomorrow" })).status).toBe(400);
    expect((await patch("first", { title: "" })).status).toBe(400);
  });

  it("only records activity when something changed", async () => {
    const before = await ActivityModel.countDocuments();
    await patch("first", { title: "first", priority: "medium" });
    expect(await ActivityModel.countDocuments()).toBe(before);
    await patch("first", { description: "details" });
    expect(await ActivityModel.countDocuments()).toBe(before + 1);
  });

  it("stores comments with the real author", async () => {
    const res = await call(comments.POST, request({ content: "Looks good", userId: "someone-else" }), params({ taskId: ids.first }));
    expect(res.status).toBe(201);
    expect(res.body.comment.author).toMatchObject({ id: owner.id, name: "olive" });
  });
});

describe("progress and metrics", () => {
  it("tracks project progress", async () => {
    expect((await ProjectModel.findById(projectId))?.progress).toBe(67);
  });

  it("counts completed, pending and overdue by UTC day", async () => {
    const today = new Date().toISOString().slice(0, 10);
    await patch("first", { dueDate: today });
    let metrics = await getMetrics(acme);
    expect(metrics).toMatchObject({ totalTasks: 3, tasksCompleted: 2, pendingTasks: 1, overdueTasks: 0, activeProjects: 1 });
    expect(metrics.velocity.at(-1)).toMatchObject({ completed: 2, created: 3 });

    await patch("first", { dueDate: "2020-01-01" });
    metrics = await getMetrics(acme);
    expect(metrics.overdueTasks).toBe(1);
  });
});

describe("tasks saved before ordering existed", () => {
  it("orders them the way the board shows them, so a drop lands where it was aimed", async () => {
    await TaskModel.collection.insertMany(
      ["old-b", "old-a"].map((title, i) => ({
        workspaceId: new Types.ObjectId(acme),
        projectId: new Types.ObjectId(projectId),
        createdBy: new Types.ObjectId(owner.id),
        title,
        status: "in-review",
        priority: "medium",
        createdAt: new Date(Date.UTC(2025, 0, 1 + i)),
      })),
    );
    ids.fresh = (await call(tasks.POST, request({ projectId, title: "fresh", status: "in-review" }))).body.task.id;
    expect(await column("in-review")).toEqual(["fresh", "old-a", "old-b"]);

    await patch("fresh", { index: 1 });
    expect(await column("in-review")).toEqual(["old-a", "fresh", "old-b"]);
    await TaskModel.deleteMany({ status: "in-review" });
  });
});
