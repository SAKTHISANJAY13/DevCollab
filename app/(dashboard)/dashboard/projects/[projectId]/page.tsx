"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Pencil, Trash2 } from "lucide-react";

import { ConfirmDialog } from "@/components/feedback/confirm-dialog";
import { ErrorState, LoadingGrid, Skeleton } from "@/components/feedback/states";
import { useToast } from "@/components/feedback/toast";
import { KanbanBoard } from "@/components/kanban/kanban-board";
import { ProgressBar, StatusBadge } from "@/components/projects/project-card";
import { ProjectFormModal } from "@/components/projects/project-form-modal";
import { ActivityList } from "@/components/shared/activity-list";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { upsert, useApi } from "@/hooks/use-api";
import { api } from "@/lib/api-client";
import { capitalize, formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useRealtime } from "@/providers/realtime-provider";
import type { Activity, Project } from "@/types";

type Details = { project: Project; activities: Activity[]; canDelete: boolean };

const TABS = ["board", "overview", "activity"] as const;

export default function ProjectDetailPage() {
  const projectId = useParams<{ projectId: string }>()?.projectId ?? "";
  const router = useRouter();
  const toast = useToast();
  const { data, error, reload, mutate } = useApi<Details>(`/api/projects/${projectId}`);
  const [tab, setTab] = useState<(typeof TABS)[number]>("board");
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useRealtime(
    {
      "project.upserted": ({ project }) => {
        if (project.id === projectId) mutate((d) => ({ ...d, project }));
      },
      "project.deleted": (event) => {
        if (event.projectId !== projectId) return;
        toast.error("This project was deleted.");
        router.push("/dashboard/projects");
      },
      "activity.created": ({ activity }) => {
        if (activity.projectId === projectId) mutate((d) => ({ ...d, activities: upsert(d.activities, activity) }));
      },
    },
    reload,
  );

  const back = (
    <Link href="/dashboard/projects" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
      <ArrowLeft className="h-4 w-4" aria-hidden />
      Projects
    </Link>
  );

  if (error && !data) {
    return (
      <div className="space-y-4">
        {back}
        <ErrorState message={error} onRetry={reload} />
      </div>
    );
  }
  if (!data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24" />
        <LoadingGrid className="h-64" />
      </div>
    );
  }

  const { project, activities, canDelete } = data;

  return (
    <div className="space-y-6">
      {back}

      <header className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="min-w-0 break-words text-2xl font-semibold tracking-tight">{project.name}</h1>
          <StatusBadge status={project.status} />
          <div className="ml-auto flex gap-2">
            <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
              <Pencil className="h-4 w-4" aria-hidden />
              Edit
            </Button>
            {canDelete ? (
              <Button variant="outline" size="sm" className="text-red-400" onClick={() => setDeleting(true)}>
                <Trash2 className="h-4 w-4" aria-hidden />
                Delete
              </Button>
            ) : null}
          </div>
        </div>
        <div className="max-w-md space-y-1">
          <ProgressBar value={project.progress} />
          <p className="text-xs text-muted-foreground">
            {project.progress}% of tasks done · {project.dueDate ? `Due ${formatDate(project.dueDate, { month: "short", day: "numeric", year: "numeric" })}` : "No deadline"}
          </p>
        </div>
      </header>

      <div role="tablist" className="flex gap-1 border-b border-border">
        {TABS.map((name) => (
          <button
            key={name}
            role="tab"
            type="button"
            aria-selected={tab === name}
            onClick={() => setTab(name)}
            className={cn("border-b-2 px-3 py-2 text-sm font-medium", tab === name ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}
          >
            {capitalize(name)}
          </button>
        ))}
      </div>

      {tab === "board" ? (
        <Suspense>
          <KanbanBoard projectId={project.id} />
        </Suspense>
      ) : null}

      {tab === "overview" ? (
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            <section className="rounded-xl border border-border/70 bg-card/60 p-5">
              <h2 className="text-sm font-semibold">Description</h2>
              <p className="mt-2 whitespace-pre-wrap break-words text-sm text-muted-foreground">{project.description || "No description yet."}</p>
            </section>
            <section className="rounded-xl border border-border/70 bg-card/60 p-5">
              <h2 className="text-sm font-semibold">Goals and requirements</h2>
              <p className="mt-2 whitespace-pre-wrap break-words text-sm text-muted-foreground">{project.requirements || "None recorded."}</p>
            </section>
          </div>
          <div className="space-y-4">
            <section className="rounded-xl border border-border/70 bg-card/60 p-5">
              <h2 className="text-sm font-semibold">Details</h2>
              <dl className="mt-3 space-y-2 text-sm">
                {[
                  ["Category", project.category || "—"],
                  ["Priority", capitalize(project.priority)],
                  ["Start", formatDate(project.startDate) || "—"],
                  ["Due", formatDate(project.dueDate) || "—"],
                ].map(([label, value]) => (
                  <div key={label} className="flex justify-between gap-3">
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd className="text-right">{value}</dd>
                  </div>
                ))}
              </dl>
            </section>
            <section className="rounded-xl border border-border/70 bg-card/60 p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold">Members ({project.members.length})</h2>
                <button type="button" className="text-xs font-medium text-primary hover:underline" onClick={() => setEditing(true)}>
                  Add or remove
                </button>
              </div>
              <ul className="mt-3 space-y-2">
                {project.members.map((m) => (
                  <li key={m.id} className="flex items-center gap-2 text-sm">
                    <Avatar name={m.name} src={m.avatarUrl} />
                    <span className="truncate">{m.name}</span>
                  </li>
                ))}
                {project.members.length === 0 ? <li className="text-sm text-muted-foreground">No members added.</li> : null}
              </ul>
            </section>
          </div>
        </div>
      ) : null}

      {tab === "activity" ? (
        <section className="rounded-xl border border-border/70 bg-card/60 px-5 py-2">
          <ActivityList activities={activities} />
        </section>
      ) : null}

      {editing ? <ProjectFormModal project={project} onClose={() => setEditing(false)} onSaved={(p) => mutate((d) => ({ ...d, project: p }))} /> : null}
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title="Delete this project?"
        description="All of its tasks, comments and history are permanently deleted."
        confirmLabel="Delete project"
        requireText={project.name}
        onConfirm={async () => {
          await api(`/api/projects/${project.id}`, { method: "DELETE" });
          toast.success("Project deleted");
          router.push("/dashboard/projects");
        }}
      />
    </div>
  );
}
