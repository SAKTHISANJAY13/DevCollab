import type { DashboardData } from "@/types";
import { listActivities } from "./activity.service";
import { getMetrics } from "./metrics.service";
import { listProjects } from "./project.service";

export async function getDashboard(workspaceId: unknown): Promise<DashboardData> {
  const [metrics, projects, activities] = await Promise.all([
    getMetrics(workspaceId),
    listProjects(workspaceId),
    listActivities({ workspaceId: String(workspaceId) }),
  ]);
  return { metrics, projects, activities };
}
