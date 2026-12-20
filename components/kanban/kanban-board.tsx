"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  TouchSensor,
  MouseSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { FolderKanban, Plus } from "lucide-react";

import { EmptyState, ErrorState, LoadingGrid } from "@/components/feedback/states";
import { useToast } from "@/components/feedback/toast";
import { CreateTaskModal } from "@/components/kanban/create-task-modal";
import { KanbanColumn } from "@/components/kanban/kanban-column";
import { TaskCardFace } from "@/components/kanban/kanban-task-card";
import { TaskDetailsModal } from "@/components/kanban/task-details-modal";
import { Button, buttonClassName } from "@/components/ui/button";
import { fieldClass } from "@/components/ui/field";
import { upsert, useApi } from "@/hooks/use-api";
import { api, errorMessage } from "@/lib/api-client";
import { applyPositions, columnTasks, resolveDrop } from "@/lib/board";
import { cn } from "@/lib/utils";
import { TASK_STATUSES } from "@/lib/validation";
import { useRealtime } from "@/providers/realtime-provider";
import { useWorkspace } from "@/providers/workspace-provider";
import type { Project, Task, TaskStatus } from "@/types";

/** The board for one project, or a project picker when `projectId` isn't fixed by the page. */
export function KanbanBoard({ projectId: fixedProjectId }: { projectId?: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const toast = useToast();
  const members = useWorkspace().data?.members ?? [];

  const projects = useApi<{ projects: Project[] }>(fixedProjectId ? null : "/api/projects");
  const requested = params?.get("project");
  const projectId = fixedProjectId ?? (projects.data?.projects.find((p) => p.id === requested) ?? projects.data?.projects[0])?.id;

  const tasks = useApi<{ tasks: Task[] }>(projectId ? `/api/tasks?projectId=${projectId}` : null);
  const [creating, setCreating] = useState<TaskStatus | null>(null);
  // `?task=` opens a card directly; notifications link to it.
  const linkedTaskId = params?.get("task") ?? null;
  const [openTaskId, setOpenTaskId] = useState<string | null>(linkedTaskId);
  const [seenLink, setSeenLink] = useState(linkedTaskId);
  if (linkedTaskId !== seenLink) {
    setSeenLink(linkedTaskId);
    if (linkedTaskId) setOpenTaskId(linkedTaskId);
  }
  const closeTask = () => {
    setOpenTaskId(null);
    // Drop the link so the same notification can open the card again.
    if (linkedTaskId) router.replace(`/dashboard/board?project=${projectId}`, { scroll: false });
  };
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const update = (change: (list: Task[]) => Task[]) => tasks.mutate((d) => ({ tasks: change(d.tasks) }));
  const put = (task: Task) => {
    if (task.projectId === projectId) update((list) => upsert(list, task));
  };
  const drop = (taskId: string) => update((list) => list.filter((t) => t.id !== taskId));

  const { connected } = useRealtime(
    {
      "task.upserted": ({ task }) => put(task),
      "task.deleted": ({ taskId }) => drop(taskId),
      "task.reordered": (event) => {
        if (event.projectId === projectId) update((list) => applyPositions(list, event.items));
      },
      "project.upserted": () => void projects.reload(),
      "project.deleted": () => void projects.reload(),
    },
    () => {
      void tasks.reload();
      void projects.reload();
    },
  );

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // A press-and-hold on touch screens, so swiping still scrolls the board.
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      keyboardCodes: { start: ["Space"], cancel: ["Escape"], end: ["Space", "Enter"] },
    }),
  );

  const onDragEnd = async ({ active, over }: DragEndEvent) => {
    setDraggingId(null);
    if (!over || !tasks.data) return;
    const move = resolveDrop(tasks.data.tasks, String(active.id), String(over.id), TASK_STATUSES);
    if (!move) return;

    update((list) => applyPositions(list, move.items)); // optimistic
    try {
      await api(`/api/tasks/${active.id}`, { method: "PATCH", body: { status: move.status, index: move.index } });
    } catch (err) {
      toast.error(`Couldn't move the task: ${errorMessage(err)}`);
      void tasks.reload();
    }
  };

  if (!fixedProjectId) {
    if (projects.error && !projects.data) return <ErrorState message={projects.error} onRetry={projects.reload} />;
    if (!projects.data) return <LoadingGrid className="h-64" />;
    if (projects.data.projects.length === 0) {
      return (
        <EmptyState
          icon={FolderKanban}
          title="No projects yet"
          description="Tasks live inside projects. Create a project to start your first board."
          action={<Link href="/dashboard/projects" className={buttonClassName({ size: "sm" })}>Go to projects</Link>}
        />
      );
    }
  }

  const list = tasks.data?.tasks;
  const dragging = list?.find((t) => t.id === draggingId);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        {!fixedProjectId && projects.data ? (
          <select
            aria-label="Project"
            className={cn(fieldClass, "w-auto max-w-full font-medium")}
            value={projectId}
            onChange={(e) => router.replace(`/dashboard/board?project=${e.target.value}`)}
          >
            {projects.data.projects.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        ) : null}
        <p className="flex items-center gap-2 text-xs text-muted-foreground" role="status">
          <span className={cn("h-2 w-2 rounded-full", connected ? "bg-emerald-500" : "bg-amber-500")} />
          {connected ? "Live" : "Reconnecting…"}
        </p>
        <Button size="sm" className="ml-auto" onClick={() => setCreating("todo")} disabled={!projectId}>
          <Plus className="h-4 w-4" aria-hidden />
          Add task
        </Button>
      </div>

      {tasks.error && !list ? <ErrorState message={tasks.error} onRetry={tasks.reload} /> : null}
      {!list && !tasks.error ? <LoadingGrid className="h-64" /> : null}

      {list ? (
        <DndContext
          id="kanban"
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={(e) => setDraggingId(String(e.active.id))}
          onDragEnd={onDragEnd}
          onDragCancel={() => setDraggingId(null)}
        >
          <div className="flex snap-x gap-3 overflow-x-auto pb-2 xl:grid xl:grid-cols-4 xl:overflow-visible">
            {TASK_STATUSES.map((status) => (
              <KanbanColumn key={status} status={status} tasks={columnTasks(list, status)} onOpenTask={setOpenTaskId} onAddTask={setCreating} />
            ))}
          </div>
          <DragOverlay>{dragging ? <div className="rotate-1 cursor-grabbing shadow-xl"><TaskCardFace task={dragging} /></div> : null}</DragOverlay>
        </DndContext>
      ) : null}

      {creating && projectId ? (
        <CreateTaskModal projectId={projectId} initialStatus={creating} members={members} onClose={() => setCreating(null)} onCreated={put} />
      ) : null}
      {openTaskId ? (
        <TaskDetailsModal key={openTaskId} taskId={openTaskId} members={members} onClose={closeTask} onChanged={put} onDeleted={drop} />
      ) : null}
    </div>
  );
}
