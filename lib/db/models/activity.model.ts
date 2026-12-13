import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

export const ActivitySchema = new Schema(
  {
    workspaceId: { type: Schema.Types.ObjectId, ref: "Workspace", required: true },
    projectId: { type: Schema.Types.ObjectId, ref: "Project" },
    taskId: { type: Schema.Types.ObjectId, ref: "Task" },
    user: {
      name: { type: String, required: true },
      initials: { type: String, required: true },
      avatarUrl: { type: String },
    },
    action: { type: String, required: true },
    target: { type: String, required: true },
    timestamp: { type: Date, default: Date.now },
  },
  { timestamps: true },
);

ActivitySchema.index({ workspaceId: 1, timestamp: -1 });
ActivitySchema.index({ projectId: 1, timestamp: -1 });
ActivitySchema.index({ taskId: 1, timestamp: -1 });

export type ActivityDoc = InferSchemaType<typeof ActivitySchema>;

export const ActivityModel = models.Activity
  ? (models.Activity as Model<ActivityDoc>)
  : model<ActivityDoc>("Activity", ActivitySchema);
