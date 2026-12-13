"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Calendar, MessageSquare } from "lucide-react";

import { Avatar } from "@/components/ui/avatar";
import { capitalize, formatDate, isOverdue } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Priority, Task } from "@/types";

export const PRIORITY_STYLES: Record<Priority, string> = {
  low: "border-zinc-500/30 bg-zinc-500/15 text-zinc-300",
  medium: "border-sky-500/30 bg-sky-500/15 text-sky-300",
  high: "border-amber-500/30 bg-amber-500/15 text-amber-300",
  urgent: "border-red-500/35 bg-red-500/15 text-red-300",
};

export function KanbanTaskCard({ task, onOpen }: { task: Task; onOpen: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: task.id });

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn("cursor-pointer rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring", isDragging && "opacity-40")}
      {...attributes}
      {...listeners}
      onClick={onOpen}
      onKeyDown={(e) => {
        // Enter opens the task; Space picks it up for keyboard dragging.
        if (e.key === "Enter" && !isDragging) onOpen();
        else listeners?.onKeyDown?.(e);
      }}
    >
      <TaskCardFace task={task} />
    </div>
  );
}

export function TaskCardFace({ task }: { task: Task }) {
  return (
    <article className="rounded-lg border border-border bg-card p-3 text-left shadow-sm transition-colors hover:border-primary/40">
      <h3 className="break-words text-[13px] font-medium leading-snug">{task.title}</h3>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className={cn("rounded-md border px-1.5 py-0.5 text-[11px] font-medium", PRIORITY_STYLES[task.priority])}>
          {capitalize(task.priority)}
        </span>
        {task.dueDate ? (
          <span className={cn("inline-flex items-center gap-1 text-[11px] tabular-nums", isOverdue(task.dueDate, task.status) ? "text-red-400" : "text-muted-foreground")}>
            <Calendar className="h-3.5 w-3.5" aria-hidden />
            {formatDate(task.dueDate)}
          </span>
        ) : null}
        {task.commentCount ? (
          <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
            <MessageSquare className="h-3.5 w-3.5" aria-hidden />
            {task.commentCount}
          </span>
        ) : null}
        {task.assignee ? <Avatar name={task.assignee.name} src={task.assignee.avatarUrl} className="ml-auto h-6 w-6" /> : null}
      </div>
    </article>
  );
}
