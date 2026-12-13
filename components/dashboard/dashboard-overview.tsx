"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle2, Clock, FolderKanban, Plus, UserPlus } from "lucide-react";

import { ProductivityChart } from "@/components/dashboard/productivity-chart";
import { EmptyState, ErrorState, LoadingGrid, Skeleton } from "@/components/feedback/states";
import { ProjectCard } from "@/components/projects/project-card";
import { ActivityList } from "@/components/shared/activity-list";
import { PageHeader } from "@/components/shared/page-header";
import { Button, buttonClassName } from "@/components/ui/button";
import { useApi } from "@/hooks/use-api";
import { useProjectModal } from "@/providers/project-modal-provider";
import { useRealtime } from "@/providers/realtime-provider";
import { useWorkspace } from "@/providers/workspace-provider";
import type { DashboardData } from "@/types";

export function DashboardOverview() {
  const { openCreateModal } = useProjectModal();
  const { canManage } = useWorkspace();
  const { data, error, reload } = useApi<DashboardData>("/api/dashboard");

  // One change can emit several events; refetch once after they settle.
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const refresh = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void reload(), 600);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  useRealtime(
    {
      "task.upserted": refresh,
      "task.deleted": refresh,
      "project.upserted": refresh,
      "project.deleted": refresh,
      "activity.created": refresh,
      "team.changed": refresh,
    },
    reload,
  );

  const header = (
    <PageHeader
      title="Overview"
      description="Progress across your workspace."
      action={
        <div className="flex flex-wrap gap-2">
          {canManage ? (
            <Link href="/dashboard/team?invite=1" className={buttonClassName({ variant: "outline", size: "sm" })}>
              <UserPlus className="h-4 w-4" aria-hidden />
              Invite
            </Link>
          ) : null}
          <Button size="sm" onClick={openCreateModal}>
            <Plus className="h-4 w-4" aria-hidden />
            New project
          </Button>
        </div>
      }
    />
  );

  if (!data) {
    return (
      <div className="space-y-6">
        {header}
        {error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : (
          <>
            <LoadingGrid className="h-28" />
            <Skeleton className="h-72" />
          </>
        )}
      </div>
    );
  }

  const { metrics, projects, activities } = data;
  const current = projects.filter((p) => p.status !== "completed" && p.status !== "archived");
  const stats = [
    { label: "Active projects", value: metrics.activeProjects, href: "/dashboard/projects", icon: FolderKanban, tone: "text-indigo-300" },
    { label: "Open tasks", value: metrics.pendingTasks, href: "/dashboard/board", icon: Clock, tone: "text-amber-300" },
    { label: "Completed tasks", value: metrics.tasksCompleted, href: "/dashboard/board", icon: CheckCircle2, tone: "text-emerald-300" },
    { label: "Overdue tasks", value: metrics.overdueTasks, href: "/dashboard/board", icon: AlertCircle, tone: metrics.overdueTasks ? "text-red-400" : "text-muted-foreground" },
  ];

  return (
    <div className="space-y-6">
      {header}

      <section aria-label="Summary" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map(({ label, value, href, icon: Icon, tone }) => (
          <Link key={label} href={href} className="rounded-xl border border-border/70 bg-card/60 p-4 transition-colors hover:border-primary/50 hover:bg-card">
            <span className="flex items-center justify-between gap-2 text-xs font-medium text-muted-foreground">
              {label}
              <Icon className={`h-4 w-4 shrink-0 ${tone}`} aria-hidden />
            </span>
            <span className="mt-2 block text-3xl font-semibold tabular-nums">{value}</span>
          </Link>
        ))}
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <ProductivityChart data={metrics.velocity} />

          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">Current projects</h2>
              <Link href="/dashboard/projects" className="text-sm font-medium text-primary hover:underline">View all</Link>
            </div>
            {current.length === 0 ? (
              <EmptyState
                icon={FolderKanban}
                title="No active projects"
                description="Create a project to start tracking tasks."
                action={<Button size="sm" onClick={openCreateModal}>Create project</Button>}
              />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {current.slice(0, 4).map((p) => <ProjectCard key={p.id} project={p} />)}
              </div>
            )}
          </section>
        </div>

        <section className="h-fit rounded-xl border border-border/70 bg-card/60 px-5 py-4">
          <h2 className="text-base font-semibold">Recent activity</h2>
          <ActivityList activities={activities.slice(0, 10)} showProject />
        </section>
      </div>
    </div>
  );
}
