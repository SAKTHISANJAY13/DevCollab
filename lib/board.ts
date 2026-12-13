import type { Task, TaskPosition, TaskStatus } from "@/types";

export function columnTasks(tasks: Task[], status: TaskStatus) {
  return tasks.filter((t) => t.status === status).sort((a, b) => a.position - b.position);
}

export function applyPositions(tasks: Task[], items: TaskPosition[]) {
  const byId = new Map(items.map((i) => [i.id, i]));
  return tasks.map((t) => {
    const next = byId.get(t.id);
    return next ? { ...t, status: next.status, position: next.position } : t;
  });
}

/**
 * Where a dragged task lands. `overId` is either a column or the task it was
 * dropped on. Returns null when nothing would change.
 */
export function resolveDrop(tasks: Task[], taskId: string, overId: string, statuses: readonly TaskStatus[]) {
  const task = tasks.find((t) => t.id === taskId);
  if (!task || taskId === overId) return null;

  const isColumn = (statuses as readonly string[]).includes(overId);
  const status = isColumn ? (overId as TaskStatus) : tasks.find((t) => t.id === overId)?.status;
  if (!status) return null;

  const column = columnTasks(tasks, status).map((t) => t.id);
  const others = column.filter((id) => id !== taskId);
  const index = isColumn ? others.length : column.indexOf(overId);
  if (status === task.status && column.indexOf(taskId) === index) return null;

  others.splice(index, 0, taskId);
  return { status, index, items: others.map((id, position) => ({ id, status, position })) };
}
