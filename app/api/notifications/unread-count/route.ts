import { NextResponse } from "next/server";
import { route } from "@/lib/server/http";
import { requireUser } from "@/lib/server/auth/authz";
import { unreadCount } from "@/lib/server/services/notification.service";

export const GET = route(async () => {
  const user = await requireUser();
  return NextResponse.json({ count: await unreadCount(user._id) });
});
