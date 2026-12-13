import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

export const UserSchema = new Schema(
  {
    clerkUserId: { type: String, required: true, unique: true },
    email: { type: String, required: true, index: true },
    name: { type: String, required: true },
    avatarUrl: { type: String },
  },
  { timestamps: true },
);

export type UserDoc = InferSchemaType<typeof UserSchema>;

export const UserModel = models.User
  ? (models.User as Model<UserDoc>)
  : model<UserDoc>("User", UserSchema);

