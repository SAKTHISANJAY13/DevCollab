import { vi } from "vitest";
import mongoose from "mongoose";

/** Who Clerk says is signed in, and the cookie jar, for the current test. */
const session = vi.hoisted(() => ({
  clerkId: null as string | null,
  emails: [] as Array<{ emailAddress: string; verification: { status: string } }>,
  cookies: new Map<string, string>(),
}));

vi.mock("@clerk/nextjs/server", () => ({
  auth: async () => ({ userId: session.clerkId }),
  currentUser: async () => ({ emailAddresses: session.emails, imageUrl: "", fullName: "Test", firstName: "Test" }),
  // A socket token is simply "token:<clerkId>" in tests.
  verifyToken: async (token: string) => {
    if (!token.startsWith("token:")) throw new Error("bad token");
    return { sub: token.slice(6) };
  },
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (session.cookies.has(name) ? { name, value: session.cookies.get(name) } : undefined),
    set: (name: string, value: string) => session.cookies.set(name, value),
  }),
}));

export async function resetDatabase() {
  const { connectDb } = await import("@/lib/db/mongoose");
  const models = await import("@/lib/db/models");
  await connectDb();
  if (!mongoose.connection.name.endsWith("-test")) throw new Error("Refusing to wipe a non-test database");
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(models).map((m) => (typeof m === "function" && "init" in m ? m.init() : null)));
}

export function signIn(user: { clerkUserId: string; email: string } | null, verified = true) {
  session.clerkId = user?.clerkUserId ?? null;
  session.emails = user ? [{ emailAddress: user.email, verification: { status: verified ? "verified" : "unverified" } }] : [];
  session.cookies.clear();
}

export async function makeUser(name: string) {
  const { UserModel } = await import("@/lib/db/models");
  const user = await UserModel.create({ clerkUserId: `clerk_${name}`, email: `${name}@example.test`, name });
  return { id: String(user._id), clerkUserId: user.clerkUserId, email: user.email, name };
}

export type TestUser = Awaited<ReturnType<typeof makeUser>>;

export async function makeWorkspace(name: string, owner: TestUser, others: Array<[TestUser, "admin" | "member"]> = []) {
  const { WorkspaceModel } = await import("@/lib/db/models");
  const id = (user: TestUser) => new mongoose.Types.ObjectId(user.id);
  const workspace = await WorkspaceModel.create({
    name,
    slug: name.toLowerCase(),
    ownerId: id(owner),
    members: [{ userId: id(owner), role: "owner" as const }, ...others.map(([u, role]) => ({ userId: id(u), role }))],
  });
  return String(workspace._id);
}

export const request = (body?: unknown, url = "http://test.local/api") =>
  new Request(url, {
    method: body === undefined ? "GET" : "POST",
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

export const params = <T extends Record<string, string>>(value: T) => ({ params: Promise.resolve(value) });

/** Calls a route handler and returns its status and parsed JSON. */
export async function call<A extends unknown[]>(handler: (...args: A) => Promise<Response>, ...args: A) {
  const res = await handler(...args);
  return { status: res.status, body: await res.json() };
}
