import type { Server as HttpServer } from "http";
import { Server as SocketIOServer } from "socket.io";
import { verifyToken } from "@clerk/nextjs/server";
import { connectDb } from "@/lib/db/mongoose";
import { UserModel, WorkspaceModel } from "@/lib/db/models";
import { SOCKET_PATH, type RealtimeEventName, type UserEventName } from "@/events/realtime";

declare global {
  var __devcollabIO: SocketIOServer | undefined;
}

export const workspaceRoom = (workspaceId: string) => `workspace:${workspaceId}`;
export const userRoom = (userId: string) => `user:${userId}`;

export function getIO(): SocketIOServer | undefined {
  return globalThis.__devcollabIO;
}

/** Same-origin browsers, plus NEXT_PUBLIC_APP_URL. Requests without an Origin header are non-browser clients. */
function isAllowedOrigin(origin: string | undefined, host: string | undefined): boolean {
  if (!origin) return true;
  try {
    const originHost = new URL(origin).host;
    const appUrl = process.env.NEXT_PUBLIC_APP_URL;
    return originHost === host || (!!appUrl && originHost === new URL(appUrl).host);
  } catch {
    return false;
  }
}

/** Resolves a Clerk session token to the DevCollab user and the workspaces they belong to. */
async function authenticate(token: unknown) {
  if (typeof token !== "string" || !token) return null;
  const claims = await verifyToken(token, { secretKey: process.env.CLERK_SECRET_KEY });
  if (!claims?.sub) return null;

  await connectDb();
  const user = await UserModel.findOne({ clerkUserId: claims.sub }).select("_id").lean<{ _id: unknown }>();
  if (!user) return null;

  const workspaces = await WorkspaceModel.find({ "members.userId": String(user._id) })
    .select("_id")
    .lean<Array<{ _id: unknown }>>();

  return { userId: String(user._id), workspaceIds: workspaces.map((w) => String(w._id)) };
}

/**
 * Attaches Socket.IO once per process. Clients never choose rooms: the server
 * derives them from the verified token and the database.
 */
export function initSocketServer(httpServer: HttpServer): SocketIOServer {
  if (globalThis.__devcollabIO) return globalThis.__devcollabIO;

  const io = new SocketIOServer(httpServer, {
    path: SOCKET_PATH,
    addTrailingSlash: false,
    serveClient: false,
    allowRequest: (req, callback) => callback(null, isAllowedOrigin(req.headers.origin, req.headers.host)),
  });

  io.use(async (socket, next) => {
    try {
      const session = await authenticate(socket.handshake.auth?.token);
      if (!session) return next(new Error("unauthorized"));
      socket.data.userId = session.userId;
      await socket.join([userRoom(session.userId), ...session.workspaceIds.map(workspaceRoom)]);
      next();
    } catch (err) {
      console.warn("[realtime] rejected socket:", err instanceof Error ? err.message : err);
      next(new Error("unauthorized"));
    }
  });

  globalThis.__devcollabIO = io;
  return io;
}

/** Delivers to sockets connected to this process. */
export function emitLocal(workspaceId: string, event: RealtimeEventName, payload: object) {
  getIO()?.to(workspaceRoom(workspaceId)).emit(event, { ...payload, workspaceId });
}

/** Delivers to one user's own sockets on this process. */
export function emitUserLocal(userId: string, event: UserEventName, payload: object) {
  getIO()?.to(userRoom(userId)).emit(event, payload);
}

/** Stops delivery to a user who has left a workspace. */
export function evictLocal(workspaceId: string, userId: string) {
  getIO()?.in(userRoom(userId)).socketsLeave(workspaceRoom(workspaceId));
}

/** Subscribes a user's already-open sockets to a workspace they have just joined. */
export function admitLocal(workspaceId: string, userId: string) {
  getIO()?.in(userRoom(userId)).socketsJoin(workspaceRoom(workspaceId));
}
