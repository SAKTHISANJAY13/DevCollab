import type { KnownBlock } from "@slack/types";
import { Types } from "mongoose";

import { connectDb } from "@/lib/db/mongoose";
import { ProjectModel, TaskModel } from "@/lib/db/models";
import { getAppBaseUrl, getSlackWorkspaceId } from "@/lib/slack/config";

async function loadSummaries(workspaceId: string) {
  await connectDb();
  const id = new Types.ObjectId(workspaceId);
  const startOfToday = new Date(new Date().toISOString().slice(0, 10));
  const count = (condition: object) => ({ $sum: { $cond: [condition, 1, 0] } });

  const [projects, stats] = await Promise.all([
    ProjectModel.find({ workspaceId: id }).select("name status progress").sort({ createdAt: -1 }).limit(20).lean(),
    TaskModel.aggregate<{ _id: Types.ObjectId; total: number; done: number; inProgress: number; overdue: number }>([
      { $match: { workspaceId: id } },
      {
        $group: {
          _id: "$projectId",
          total: { $sum: 1 },
          done: count({ $eq: ["$status", "done"] }),
          inProgress: count({ $eq: ["$status", "in-progress"] }),
          overdue: count({
            $and: [
              { $ne: ["$status", "done"] },
              { $gt: ["$dueDate", null] },
              { $lt: ["$dueDate", startOfToday] },
            ],
          }),
        },
      },
    ]),
  ]);
  const byProject = new Map(stats.map((s) => [String(s._id), s]));

  return projects.map((p) => ({
    id: String(p._id),
    name: p.name,
    status: p.status,
    progress: p.progress ?? 0,
    ...(byProject.get(String(p._id)) ?? { total: 0, done: 0, inProgress: 0, overdue: 0 }),
  }));
}

type Summary = Awaited<ReturnType<typeof loadSummaries>>[number];

function formatStatusBlocks(summaries: Summary[]): KnownBlock[] {
  if (summaries.length === 0) {
    return [
      {
        type: "section",
        text: {
          type: "mrkdwn",
          text: "*DevCollab status*\nNo projects found in the linked workspace. Create a project in DevCollab first.",
        },
      },
    ];
  }

  const appUrl = getAppBaseUrl();
  return [
    { type: "header", text: { type: "plain_text", text: "DevCollab — Workspace Status", emoji: true } },
    { type: "divider" },
    ...summaries.map((p): KnownBlock => ({
      type: "section",
      text: {
        type: "mrkdwn",
        text: [
          `*${p.name}*`,
          `Status: \`${p.status}\` • Progress: *${p.progress}%*`,
          `${p.done}/${p.total} done • ${p.inProgress} in progress${p.overdue ? ` • *${p.overdue} overdue*` : ""}`,
        ].join("\n"),
      },
      accessory: {
        type: "button",
        text: { type: "plain_text", text: "Open", emoji: true },
        url: `${appUrl}/dashboard/projects/${p.id}`,
        action_id: `view_project_${p.id}`,
      },
    })),
  ];
}

export async function buildStatusResponse() {
  const summaries = await loadSummaries(getSlackWorkspaceId());
  return {
    response_type: "ephemeral" as const,
    text: `DevCollab status — ${summaries.length} project(s)`,
    blocks: formatStatusBlocks(summaries),
  };
}
