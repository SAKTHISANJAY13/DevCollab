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

const relative = new Intl.RelativeTimeFormat("en-US", { numeric: "auto" });

/** "now", "5 minutes ago", "yesterday"; a date once it is over a week old. */
export function timeAgo(iso: string, now = Date.now()) {
  const seconds = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (seconds < 60) return "now";
  if (seconds < 3600) return relative.format(-Math.floor(seconds / 60), "minute");
  if (seconds < 86_400) return relative.format(-Math.floor(seconds / 3600), "hour");
  if (seconds < 7 * 86_400) return relative.format(-Math.floor(seconds / 86_400), "day");
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}
