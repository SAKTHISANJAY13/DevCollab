import { z } from "zod";

export const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid id");

export const TASK_STATUSES = ["todo", "in-progress", "in-review", "done"] as const;
export const PRIORITIES = ["low", "medium", "high", "urgent"] as const;
export const PROJECT_STATUSES = ["planning", "active", "paused", "completed", "archived"] as const;
export const PROJECT_CATEGORIES = [
  "Web Application",
  "Mobile App",
  "API & Backend",
  "DevOps / Infrastructure",
  "Library / Package",
  "Design System",
  "Other",
] as const;

/** `YYYY-MM-DD`, or "" to clear the date. */
const dateString = z
  .string()
  .refine((v) => v === "" || (/^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v))), "Invalid date");

const workspaceName = z.string().trim().min(2, "Name must be at least 2 characters").max(60);
const slug = z
  .string()
  .trim()
  .min(2, "Slug must be at least 2 characters")
  .max(60)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and single hyphens");

export const createWorkspaceSchema = z.object({
  name: workspaceName,
  slug,
  description: z.string().trim().max(500).default(""),
});

export const updateWorkspaceSchema = createWorkspaceSchema.partial();

export const inviteSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address")),
  role: z.enum(["admin", "member"]).default("member"),
});

export const roleSchema = z.object({ role: z.enum(["admin", "member"]) });

export const switchWorkspaceSchema = z.object({ workspaceId: objectId });

const projectFields = {
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(100),
  description: z.string().trim().max(2000),
  requirements: z.string().trim().max(4000),
  category: z.enum(PROJECT_CATEGORIES),
  status: z.enum(PROJECT_STATUSES),
  priority: z.enum(PRIORITIES),
  startDate: dateString,
  dueDate: dateString,
  members: z.array(objectId).max(100),
};

const datesInOrder = (v: { startDate?: string; dueDate?: string }) =>
  !v.startDate || !v.dueDate || v.startDate <= v.dueDate;
const dateOrderError = { message: "Start date cannot be after the due date", path: ["dueDate"] };

export const createProjectSchema = z
  .object({
    ...projectFields,
    description: projectFields.description.default(""),
    requirements: projectFields.requirements.default(""),
    category: projectFields.category.default("Web Application"),
    status: projectFields.status.default("planning"),
    priority: projectFields.priority.default("medium"),
    startDate: projectFields.startDate.default(""),
    dueDate: projectFields.dueDate.default(""),
    members: projectFields.members.default([]),
  })
  .refine(datesInOrder, dateOrderError);

export const updateProjectSchema = z.object(projectFields).partial().refine(datesInOrder, dateOrderError);

const taskTitle = z.string().trim().min(2, "Title must be at least 2 characters").max(160);
const taskDescription = z.string().trim().max(4000);
/** "" means unassigned. */
const assigneeId = z.union([objectId, z.literal("")]);

export const createTaskSchema = z.object({
  projectId: objectId,
  title: taskTitle,
  description: taskDescription.default(""),
  status: z.enum(TASK_STATUSES).default("todo"),
  priority: z.enum(PRIORITIES).default("medium"),
  assigneeId: assigneeId.default(""),
  dueDate: dateString.default(""),
});

export const updateTaskSchema = z.object({
  title: taskTitle.optional(),
  description: taskDescription.optional(),
  status: z.enum(TASK_STATUSES).optional(),
  priority: z.enum(PRIORITIES).optional(),
  assigneeId: assigneeId.optional(),
  dueDate: dateString.optional(),
  /** Target position within the (new) column, 0-based. */
  index: z.number().int().min(0).max(10000).optional(),
});

export const commentSchema = z.object({
  content: z.string().trim().min(1, "Comment cannot be empty").max(2000),
});

export const notificationQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(15),
  /** Opaque value from the previous page's `nextCursor`. */
  cursor: z.string().regex(/^\d{1,15}_[0-9a-f]{24}$/, "Invalid cursor").optional(),
});

export const AI_PROVIDERS = ["openai", "groq", "anthropic", "gemini"] as const;
export const CHAT_LIMITS = { message: 4000, history: 12, total: 16000 } as const;

export const chatSchema = z.object({
  messages: z
    .array(
      z
        .object({ role: z.enum(["user", "assistant"]), content: z.string().min(1).max(40_000) })
        // Long assistant replies are trimmed by the server; user messages are rejected.
        .refine((m) => m.role !== "user" || m.content.length <= CHAT_LIMITS.message, {
          message: `Messages are limited to ${CHAT_LIMITS.message} characters`,
        }),
    )
    .min(1)
    .max(50)
    .refine((m) => m[m.length - 1]?.role === "user", "The last message must be from the user"),
  projectId: objectId.optional(),
});

const provider = z.enum(AI_PROVIDERS);
export const saveKeySchema = z.object({ provider, apiKey: z.string().trim().min(10, "That doesn't look like an API key").max(500) });
export const activateKeySchema = z.object({ provider: provider.nullable() });
export const removeKeySchema = z.object({ provider });

export type CreateProjectInput = z.infer<typeof createProjectSchema>;
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;
export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;
