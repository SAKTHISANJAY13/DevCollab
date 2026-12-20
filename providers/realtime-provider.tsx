"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { io, type Socket } from "socket.io-client";

import { SOCKET_PATH, type RealtimeEventName, type RealtimePayload, type UserEventName, type UserEvents } from "@/events/realtime";

type RealtimeContextValue = { socket: Socket | null; connected: boolean; workspaceId: string };

const RealtimeContext = createContext<RealtimeContextValue>({ socket: null, connected: false, workspaceId: "" });

export function RealtimeProvider({ workspaceId, children }: { workspaceId: string; children: React.ReactNode }) {
  const { getToken } = useAuth();
  const getTokenRef = useRef(getToken);
  useEffect(() => {
    getTokenRef.current = getToken;
  }, [getToken]);

  const [socket, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    let retry: ReturnType<typeof setTimeout> | undefined;
    const client = io({
      path: SOCKET_PATH,
      addTrailingSlash: false,
      autoConnect: false,
      // Called on every (re)connect, so the server always gets a fresh token.
      auth: (send) => {
        getTokenRef.current().then((token) => send({ token }), () => send({}));
      },
    });

    // Socket.IO shares the Next.js HTTP server, so a request has to attach it first.
    const attach = () => fetch("/api/socket/init").catch(() => undefined);

    client.on("connect", () => setConnected(true));
    client.on("disconnect", () => setConnected(false));
    client.on("connect_error", () => {
      setConnected(false);
      void attach(); // the server may have restarted
      // socket.io does not retry after the server rejects a handshake.
      if (!client.active) retry = setTimeout(() => client.connect(), 5000);
    });

    let cancelled = false;
    void attach().then(() => {
      if (!cancelled) client.connect();
    });
    setSocket(client);

    return () => {
      cancelled = true;
      clearTimeout(retry);
      client.removeAllListeners();
      client.disconnect();
    };
  }, []);

  return <RealtimeContext.Provider value={{ socket, connected, workspaceId }}>{children}</RealtimeContext.Provider>;
}

type Handlers = { [E in RealtimeEventName]?: (payload: RealtimePayload<E>) => void };

/**
 * Subscribes to events for the active workspace. `onResync` runs after a
 * reconnect, when events may have been missed.
 */
export function useRealtime(handlers: Handlers = {}, onResync?: () => void) {
  const { socket, connected, workspaceId } = useContext(RealtimeContext);
  const latest = useRef({ handlers, onResync });
  useEffect(() => {
    latest.current = { handlers, onResync };
  });
  const eventNames = Object.keys(handlers).sort().join(",");

  useEffect(() => {
    if (!socket) return;
    let wasDisconnected = false;

    const listeners = (eventNames ? (eventNames.split(",") as RealtimeEventName[]) : []).map((name) => {
      const listener = (payload: { workspaceId: string }) => {
        if (payload.workspaceId !== workspaceId) return;
        (latest.current.handlers[name] as ((p: unknown) => void) | undefined)?.(payload);
      };
      socket.on(name as string, listener);
      return [name, listener] as const;
    });

    const onDisconnect = () => {
      wasDisconnected = true;
    };
    const onConnect = () => {
      if (wasDisconnected) latest.current.onResync?.();
      wasDisconnected = false;
    };
    socket.on("disconnect", onDisconnect);
    socket.on("connect", onConnect);

    return () => {
      for (const [name, listener] of listeners) socket.off(name as string, listener);
      socket.off("disconnect", onDisconnect);
      socket.off("connect", onConnect);
    };
  }, [socket, workspaceId, eventNames]);

  return { connected };
}

type UserHandlers = { [E in UserEventName]?: (payload: UserEvents[E]) => void };

/**
 * Subscribes to the signed-in user's private events, on the same socket and
 * whichever workspace is open. `onConnect` runs on every (re)connect.
 */
export function useUserRealtime(handlers: UserHandlers, onConnect: () => void) {
  const { socket } = useContext(RealtimeContext);
  const latest = useRef({ handlers, onConnect });
  useEffect(() => {
    latest.current = { handlers, onConnect };
  });
  const eventNames = Object.keys(handlers).sort().join(",");

  useEffect(() => {
    if (!socket) return;
    const listeners = (eventNames ? (eventNames.split(",") as UserEventName[]) : []).map((name) => {
      const listener = (payload: unknown) => (latest.current.handlers[name] as ((p: unknown) => void) | undefined)?.(payload);
      socket.on(name as string, listener);
      return [name, listener] as const;
    });
    const connect = () => latest.current.onConnect();
    socket.on("connect", connect);

    return () => {
      for (const [name, listener] of listeners) socket.off(name as string, listener);
      socket.off("connect", connect);
    };
  }, [socket, eventNames]);
}
