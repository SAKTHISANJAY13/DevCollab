import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { PRIORITIES, TASK_STATUSES } from "@/lib/validation";

const CommentSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    content: { type: String, required: true },
  },
  { timestamps: true }
);

export const TaskSchema = new Schema(
  {
    workspaceId: { type: Schema.Types.ObjectId, ref: "Workspace", required: true },
    projectId: { type: Schema.Types.ObjectId, ref: "Project", required: true },

    title: { type: String, required: true, trim: true },
    description: { type: String, default: "" },

    status: { type: String, enum: TASK_STATUSES, default: "todo" },
    priority: { type: String, enum: PRIORITIES, default: "medium" },

    assigneeId: { type: Schema.Types.ObjectId, ref: "User", index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    dueDate: { type: Date },
    /** Order within a status column, ascending. */
    position: { type: Number, default: 0 },
    completedAt: { type: Date },
    comments: { type: [CommentSchema], default: [] },
  },
  { timestamps: true },
);

TaskSchema.index({ workspaceId: 1, status: 1, dueDate: 1 });
TaskSchema.index({ workspaceId: 1, createdAt: 1 });
TaskSchema.index({ projectId: 1, status: 1, position: 1 });

export type TaskDoc = InferSchemaType<typeof TaskSchema>;

export const TaskModel = models.Task ? (models.Task as Model<TaskDoc>) : model<TaskDoc>("Task", TaskSchema);
