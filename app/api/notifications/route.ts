import { NextResponse } from "next/server";
import { route } from "@/lib/server/http";
import { requireUser } from "@/lib/server/auth/authz";
import { listNotifications } from "@/lib/server/services/notification.service";
import { notificationQuerySchema } from "@/lib/validation";

export const GET = route(async (req: Request) => {
  const user = await requireUser();
  const query = notificationQuerySchema.parse(Object.fromEntries(new URL(req.url).searchParams));
  return NextResponse.json(await listNotifications(user._id, query));
});
