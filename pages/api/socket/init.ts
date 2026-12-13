import type { NextApiRequest, NextApiResponse } from "next";
import type { Server as HttpServer } from "http";
import type { Socket } from "net";
import { initSocketServer } from "@/lib/server/realtime/socket";
import { initBroker } from "@/lib/server/realtime/broker";

export const config = { api: { bodyParser: false } };

type ResponseWithServer = NextApiResponse & { socket: Socket & { server: HttpServer } };

/**
 * Attaches Socket.IO to the Node HTTP server. Clients call this before
 * connecting, and again if a connection fails (for example after a restart).
 */
export default async function handler(req: NextApiRequest, res: ResponseWithServer) {
  if (req.method !== "GET") return res.status(405).end();
  initSocketServer(res.socket.server);
  await initBroker();
  res.status(204).end();
}
