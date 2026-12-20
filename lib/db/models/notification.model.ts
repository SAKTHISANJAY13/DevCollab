import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

export const NOTIFICATION_TYPES = ["task_assigned", "task_status", "comment", "invitation"] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const NotificationSchema = new Schema(
  {
    recipientId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    actorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    workspaceId: { type: Schema.Types.ObjectId, ref: "Workspace", required: true },
    projectId: { type: Schema.Types.ObjectId, ref: "Project" },
    taskId: { type: Schema.Types.ObjectId, ref: "Task" },
    /** The invitation itself, never its token: the link is looked up when the list is read. */
    invitationId: { type: Schema.Types.ObjectId, ref: "Invitation" },
    type: { type: String, enum: NOTIFICATION_TYPES, required: true },
    title: { type: String, required: true },
    message: { type: String, required: true },
    isRead: { type: Boolean, default: false },
    /** Identifies the event, so handling it twice can't notify twice. */
    dedupeKey: { type: String, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

NotificationSchema.index({ recipientId: 1, createdAt: -1, _id: -1 });
NotificationSchema.index({ recipientId: 1, isRead: 1, createdAt: -1 });
NotificationSchema.index({ recipientId: 1, dedupeKey: 1 }, { unique: true });
// For removing notifications along with what they refer to.
NotificationSchema.index({ taskId: 1 });
NotificationSchema.index({ workspaceId: 1, recipientId: 1 });

export type NotificationDoc = InferSchemaType<typeof NotificationSchema>;

export const NotificationModel = models.Notification
  ? (models.Notification as Model<NotificationDoc>)
  : model<NotificationDoc>("Notification", NotificationSchema);
