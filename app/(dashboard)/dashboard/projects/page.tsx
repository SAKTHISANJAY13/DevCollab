"use client";

import { useState } from "react";
import { FolderKanban, Plus, Search } from "lucide-react";

import { EmptyState, ErrorState, LoadingGrid } from "@/components/feedback/states";
import { ProjectCard } from "@/components/projects/project-card";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { fieldClass } from "@/components/ui/field";
import { upsert, useApi } from "@/hooks/use-api";
import { capitalize } from "@/lib/format";
import { cn } from "@/lib/utils";
import { PRIORITIES, PROJECT_STATUSES } from "@/lib/validation";
import { useProjectModal } from "@/providers/project-modal-provider";
import { useRealtime } from "@/providers/realtime-provider";
import type { Project } from "@/types";

export default function ProjectsPage() {
  const { openCreateModal } = useProjectModal();
  const { data, error, reload, mutate } = useApi<{ projects: Project[] }>("/api/projects");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [priority, setPriority] = useState("all");

  useRealtime(
    {
      "project.upserted": ({ project }) => mutate((d) => ({ projects: upsert(d.projects, project) })),
      "project.deleted": ({ projectId }) => mutate((d) => ({ projects: d.projects.filter((p) => p.id !== projectId) })),
    },
    reload,
  );

  const needle = query.trim().toLowerCase();
  const filtered = (data?.projects ?? []).filter(
    (p) =>
      (status === "all" || p.status === status) &&
      (priority === "all" || p.priority === priority) &&
      [p.name, p.description, p.category].some((text) => text.toLowerCase().includes(needle)),
  );
  const newProject = (
    <Button size="sm" onClick={openCreateModal}>
      <Plus className="h-4 w-4" aria-hidden />
      New project
    </Button>
  );

  return (
    <div className="space-y-6">
      <PageHeader title="Projects" description="Everything your workspace is building." action={newProject} />

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input type="search" aria-label="Search projects" placeholder="Search by name, description or category" className={cn(fieldClass, "pl-9")} value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <select aria-label="Filter by status" className={cn(fieldClass, "sm:w-44")} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="all">All statuses</option>
          {PROJECT_STATUSES.map((s) => <option key={s} value={s}>{capitalize(s)}</option>)}
        </select>
        <select aria-label="Filter by priority" className={cn(fieldClass, "sm:w-44")} value={priority} onChange={(e) => setPriority(e.target.value)}>
          <option value="all">All priorities</option>
          {PRIORITIES.map((p) => <option key={p} value={p}>{capitalize(p)}</option>)}
        </select>
      </div>

      {error && !data ? <ErrorState message={error} onRetry={reload} /> : null}
      {!data && !error ? <LoadingGrid className="h-48" /> : null}

      {data && data.projects.length === 0 ? (
        <EmptyState icon={FolderKanban} title="No projects yet" description="Create your first project to get a board for its tasks." action={newProject} />
      ) : null}

      {data && data.projects.length > 0 && filtered.length === 0 ? (
        <EmptyState
          icon={Search}
          title="Nothing matches"
          description="Try a different search or filter."
          action={
            <Button variant="outline" size="sm" onClick={() => { setQuery(""); setStatus("all"); setPriority("all"); }}>
              Clear filters
            </Button>
          }
        />
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {filtered.map((project) => <ProjectCard key={project.id} project={project} />)}
      </div>
    </div>
  );
}
