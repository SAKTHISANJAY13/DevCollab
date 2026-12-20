import { NextResponse } from "next/server";
import { route } from "@/lib/server/http";
import { requireUser } from "@/lib/server/auth/authz";
import { markAllRead } from "@/lib/server/services/notification.service";

export const PATCH = route(async () => {
  const user = await requireUser();
  await markAllRead(user._id);
  return NextResponse.json({ ok: true });
});
