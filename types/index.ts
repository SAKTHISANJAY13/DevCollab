/** Shapes returned by the API and carried by real-time events. */
import type { AI_PROVIDERS, PRIORITIES, PROJECT_STATUSES, TASK_STATUSES } from "@/lib/validation";

export type TaskStatus = (typeof TASK_STATUSES)[number];
export type Priority = (typeof PRIORITIES)[number];
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];
export type WorkspaceRole = "owner" | "admin" | "member";

export type NavItem = { title: string; href: string; icon: string };

export type Person = { id: string; name: string; avatarUrl?: string };

export type Member = Person & { email: string; role: WorkspaceRole; joinedAt?: string };

export type Invitation = {
  token: string;
  email: string;
  role: "admin" | "member";
  invitedBy: string;
  expiresAt: string;
};

export type WorkspaceSummary = { id: string; name: string; slug: string; description: string };

export type WorkspaceData = {
  workspace: WorkspaceSummary;
  role: WorkspaceRole;
  currentUserId: string;
  members: Member[];
  /** Only populated for owners and admins. */
  invitations: Invitation[];
};

export type Project = {
  id: string;
  workspaceId: string;
  name: string;
  description: string;
  requirements: string;
  category: string;
  status: ProjectStatus;
  priority: Priority;
  progress: number;
  /** YYYY-MM-DD or "" */
  startDate: string;
  dueDate: string;
  members: Person[];
  createdBy: string;
};

export type Task = {
  id: string;
  workspaceId: string;
  projectId: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: Priority;
  position: number;
  dueDate: string;
  assignee: Person | null;
  commentCount: number;
};

export type TaskPosition = { id: string; status: TaskStatus; position: number };

export type Comment = { id: string; content: string; createdAt: string; author: Person };

export type Activity = {
  id: string;
  workspaceId: string;
  projectId?: string;
  projectName?: string;
  taskId?: string;
  actor: { name: string; avatarUrl?: string };
  action: string;
  target: string;
  timestamp: string;
};

export type Metrics = {
  activeProjects: number;
  totalTasks: number;
  tasksCompleted: number;
  pendingTasks: number;
  overdueTasks: number;
  totalMembers: number;
  velocity: Array<{ name: string; completed: number; created: number }>;
};

export type DashboardData = { metrics: Metrics; projects: Project[]; activities: Activity[] };

export type AppNotification = {
  id: string;
  type: "task_assigned" | "task_status" | "comment" | "invitation";
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
  workspaceId: string;
  /** Where clicking goes; null when there is nowhere left to go. */
  href: string | null;
};

export type AiProvider = (typeof AI_PROVIDERS)[number];

export type AiStatus = {
  savedProviders: AiProvider[];
  platformAvailable: boolean;
  /** Whose key the next request will use. */
  source: "personal" | "platform" | null;
  provider: AiProvider | null;
};
