import { Types } from "mongoose";
import { ProjectModel, TaskModel, WorkspaceModel } from "@/lib/db/models";
import type { Metrics } from "@/types";

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** All day boundaries are UTC, matching how date-only due dates are stored. */
export async function getMetrics(workspaceId: unknown, now = new Date()): Promise<Metrics> {
  const id = new Types.ObjectId(String(workspaceId));
  const startOfToday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const weekStart = new Date(startOfToday.getTime() - 6 * DAY_MS);
  const byDay = (field: unknown) => ({ $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: field } }, count: { $sum: 1 } } });

  const [activeProjects, totalTasks, tasksCompleted, overdueTasks, workspace, created, completed] = await Promise.all([
    ProjectModel.countDocuments({ workspaceId: id, status: { $nin: ["completed", "archived"] } }),
    TaskModel.countDocuments({ workspaceId: id }),
    TaskModel.countDocuments({ workspaceId: id, status: "done" }),
    // A task due today is not overdue until tomorrow.
    TaskModel.countDocuments({ workspaceId: id, status: { $ne: "done" }, dueDate: { $lt: startOfToday } }),
    WorkspaceModel.findById(id).select("members").lean(),
    TaskModel.aggregate<{ _id: string; count: number }>([
      { $match: { workspaceId: id, createdAt: { $gte: weekStart } } },
      byDay("$createdAt"),
    ]),
    TaskModel.aggregate<{ _id: string; count: number }>([
      { $match: { workspaceId: id, status: "done" } },
      // Tasks completed before `completedAt` existed fall back to their last update.
      { $set: { finishedAt: { $ifNull: ["$completedAt", "$updatedAt"] } } },
      { $match: { finishedAt: { $gte: weekStart } } },
      byDay("$finishedAt"),
    ]),
  ]);

  const createdMap = new Map(created.map((d) => [d._id, d.count]));
  const completedMap = new Map(completed.map((d) => [d._id, d.count]));
  const velocity = Array.from({ length: 7 }, (_, i) => {
    const day = new Date(weekStart.getTime() + i * DAY_MS);
    const key = day.toISOString().slice(0, 10);
    return { name: WEEKDAYS[day.getUTCDay()], completed: completedMap.get(key) ?? 0, created: createdMap.get(key) ?? 0 };
  });

  return {
    activeProjects,
    totalTasks,
    tasksCompleted,
    pendingTasks: totalTasks - tasksCompleted,
    overdueTasks,
    totalMembers: workspace?.members.length ?? 0,
    velocity,
  };
}
