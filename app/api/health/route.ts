import { NextResponse } from "next/server";
import { connectDb } from "@/lib/db/mongoose";

export const dynamic = "force-dynamic";

/** For the host's health check: fails when the database can't be reached. */
export async function GET() {
  try {
    const db = await connectDb();
    await db.connection.db!.admin().ping();
    return NextResponse.json({ status: "ok" });
  } catch {
    return NextResponse.json({ status: "error", detail: "database unreachable" }, { status: 503 });
  }
}
