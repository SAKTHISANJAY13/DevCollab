import { NextResponse } from "next/server";
import { HttpError, route } from "@/lib/server/http";
import { requireUser } from "@/lib/server/auth/authz";
import { markRead } from "@/lib/server/services/notification.service";
import { objectId } from "@/lib/validation";

type Context = { params: Promise<{ notificationId: string }> };

/** Marks one notification as read. */
export const PATCH = route(async (_req: Request, { params }: Context) => {
  const user = await requireUser();
  const id = objectId.safeParse((await params).notificationId);
  if (!id.success) throw new HttpError(404, "Notification not found");
  await markRead(user._id, id.data);
  return NextResponse.json({ ok: true });
});
