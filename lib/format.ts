import type { TaskStatus } from "@/types";

export const STATUS_LABELS: Record<TaskStatus, string> = {
  todo: "To Do",
  "in-progress": "In Progress",
  "in-review": "In Review",
  done: "Done",
};

export const initials = (name: string) =>
  name.split(/\s+/).map((part) => part[0]).join("").toUpperCase().slice(0, 2) || "?";

export const capitalize = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);

/** Formats a YYYY-MM-DD date without shifting it into the viewer's time zone. */
export function formatDate(date: string, options: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" }) {
  if (!date) return "";
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", { ...options, timeZone: "UTC" });
}

export const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export const isOverdue = (dueDate: string, status: TaskStatus) =>
  Boolean(dueDate) && status !== "done" && dueDate < new Date().toISOString().slice(0, 10);
