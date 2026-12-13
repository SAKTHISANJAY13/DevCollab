"use client";

import { useDroppable } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { Plus } from "lucide-react";

import { KanbanTaskCard } from "@/components/kanban/kanban-task-card";
import { STATUS_LABELS } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Task, TaskStatus } from "@/types";

type KanbanColumnProps = {
  status: TaskStatus;
  tasks: Task[];
  onOpenTask: (taskId: string) => void;
  onAddTask: (status: TaskStatus) => void;
};

export function KanbanColumn({ status, tasks, onOpenTask, onAddTask }: KanbanColumnProps) {
  const { setNodeRef, isOver } = useDroppable({ id: status });

  return (
    <section aria-label={STATUS_LABELS[status]} className="flex w-[78vw] shrink-0 snap-start flex-col rounded-xl border border-border/70 bg-secondary/20 sm:w-72 xl:w-auto">
      <header className="flex items-center gap-2 border-b border-border/60 px-3 py-2.5">
        <h2 className="text-sm font-semibold">{STATUS_LABELS[status]}</h2>
        <span className="rounded-md bg-muted px-1.5 text-[11px] tabular-nums text-muted-foreground">{tasks.length}</span>
        <button
          type="button"
          onClick={() => onAddTask(status)}
          aria-label={`Add task to ${STATUS_LABELS[status]}`}
          className="ml-auto rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          <Plus className="h-4 w-4" aria-hidden />
        </button>
      </header>
      <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
        <div ref={setNodeRef} className={cn("flex min-h-48 flex-1 flex-col gap-2 p-2.5 transition-colors", isOver && "bg-primary/5")}>
          {tasks.map((task) => (
            <KanbanTaskCard key={task.id} task={task} onOpen={() => onOpenTask(task.id)} />
          ))}
          {tasks.length === 0 ? <p className="py-6 text-center text-xs text-muted-foreground">Drop tasks here</p> : null}
        </div>
      </SortableContext>
    </section>
  );
}
