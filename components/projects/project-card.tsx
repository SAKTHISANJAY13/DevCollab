import Link from "next/link";
import { Calendar } from "lucide-react";

import { Avatar } from "@/components/ui/avatar";
import { capitalize, formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Project, ProjectStatus } from "@/types";

export const PROJECT_STATUS_STYLES: Record<ProjectStatus, string> = {
  planning: "bg-purple-500/10 text-purple-300 border-purple-500/25",
  active: "bg-indigo-500/10 text-indigo-300 border-indigo-500/25",
  paused: "bg-amber-500/10 text-amber-300 border-amber-500/25",
  completed: "bg-emerald-500/10 text-emerald-300 border-emerald-500/25",
  archived: "bg-zinc-500/10 text-zinc-300 border-zinc-500/25",
};

export function StatusBadge({ status }: { status: ProjectStatus }) {
  return <span className={cn("shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium", PROJECT_STATUS_STYLES[status])}>{capitalize(status)}</span>;
}

export function ProgressBar({ value }: { value: number }) {
  return (
    <div role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} aria-label="Progress" className="h-1.5 overflow-hidden rounded-full bg-muted">
      <div className={cn("h-full rounded-full transition-all", value === 100 ? "bg-emerald-500" : "bg-primary")} style={{ width: `${value}%` }} />
    </div>
  );
}

export function ProjectCard({ project }: { project: Project }) {
  return (
    <Link href={`/dashboard/projects/${project.id}`} className="flex flex-col rounded-xl border border-border/70 bg-card/60 p-5 transition-colors hover:border-primary/50 hover:bg-card">
      <div className="flex items-start justify-between gap-3">
        <h3 className="min-w-0 truncate font-semibold">{project.name}</h3>
        <StatusBadge status={project.status} />
      </div>
      <p className="mt-1.5 line-clamp-2 min-h-10 text-sm text-muted-foreground">{project.description || "No description yet."}</p>
      <div className="mt-4 space-y-1.5">
        <div className="flex justify-between text-xs text-muted-foreground">
          <span>{capitalize(project.priority)} priority</span>
          <span className="tabular-nums">{project.progress}% done</span>
        </div>
        <ProgressBar value={project.progress} />
      </div>
      <div className="mt-4 flex items-center justify-between border-t border-border/50 pt-3 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <Calendar className="h-3.5 w-3.5" aria-hidden />
          {project.dueDate ? `Due ${formatDate(project.dueDate, { month: "short", day: "numeric", year: "numeric" })}` : "No deadline"}
        </span>
        <span className="flex -space-x-1.5">
          {project.members.slice(0, 4).map((m) => (
            <Avatar key={m.id} name={m.name} src={m.avatarUrl} className="h-6 w-6 ring-2 ring-card" />
          ))}
          {project.members.length > 4 ? <span className="pl-3">+{project.members.length - 4}</span> : null}
        </span>
      </div>
    </Link>
  );
}
