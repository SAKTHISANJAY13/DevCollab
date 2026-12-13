import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { PRIORITIES, PROJECT_STATUSES } from "@/lib/validation";

export const ProjectSchema = new Schema(
  {
    workspaceId: { type: Schema.Types.ObjectId, ref: "Workspace", required: true },
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true },
    description: { type: String },
    status: { type: String, enum: PROJECT_STATUSES, default: "planning" },
    priority: { type: String, enum: PRIORITIES, default: "medium" },
    progress: { type: Number, min: 0, max: 100, default: 0 },
    startDate: { type: Date },
    dueDate: { type: Date },
    category: { type: String, trim: true },
    requirements: { type: String, trim: true },
    members: [{ type: Schema.Types.ObjectId, ref: "User" }],
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true },
);

// Per-workspace unique project slug
ProjectSchema.index({ workspaceId: 1, slug: 1 }, { unique: true });
ProjectSchema.index({ workspaceId: 1, createdAt: -1 });

export type ProjectDoc = InferSchemaType<typeof ProjectSchema>;

export const ProjectModel = models.Project
  ? (models.Project as Model<ProjectDoc>)
  : model<ProjectDoc>("Project", ProjectSchema);
