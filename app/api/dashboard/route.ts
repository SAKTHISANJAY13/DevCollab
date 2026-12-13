import { NextResponse } from "next/server";
import { route } from "@/lib/server/http";
import { requireActiveWorkspace } from "@/lib/server/auth/authz";
import { getDashboard } from "@/lib/server/services/dashboard.service";

export const GET = route(async () => {
  const { workspace } = await requireActiveWorkspace();
  return NextResponse.json(await getDashboard(workspace._id));
});
