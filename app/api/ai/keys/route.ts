import { NextResponse } from "next/server";
import { route, parseBody } from "@/lib/server/http";
import { requireUser } from "@/lib/server/auth/authz";
import { getAiStatus, removeKey, saveKey, setActiveKey } from "@/lib/server/ai/keys";
import { activateKeySchema, removeKeySchema, saveKeySchema } from "@/lib/validation";

export const runtime = "nodejs";

// Keys are write-only: no response ever contains one.

export const GET = route(async () => {
  const user = await requireUser();
  return NextResponse.json(await getAiStatus(user._id));
});

export const POST = route(async (req: Request) => {
  const user = await requireUser();
  const { provider, apiKey } = await parseBody(req, saveKeySchema);
  await saveKey(user._id, provider, apiKey);
  return NextResponse.json(await getAiStatus(user._id));
});

export const PATCH = route(async (req: Request) => {
  const user = await requireUser();
  const { provider } = await parseBody(req, activateKeySchema);
  await setActiveKey(user._id, provider);
  return NextResponse.json(await getAiStatus(user._id));
});

export const DELETE = route(async (req: Request) => {
  const user = await requireUser();
  const { provider } = await parseBody(req, removeKeySchema);
  await removeKey(user._id, provider);
  return NextResponse.json(await getAiStatus(user._id));
});
