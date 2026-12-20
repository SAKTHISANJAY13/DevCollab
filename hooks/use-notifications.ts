"use client";

import { useCallback, useEffect, useState } from "react";

import { api, errorMessage } from "@/lib/api-client";
import { useUserRealtime } from "@/providers/realtime-provider";
import type { AppNotification } from "@/types";

type Page = { notifications: AppNotification[]; nextCursor: string | null };

/** The signed-in user's notifications, kept current over the existing socket. */
export function useNotifications() {
  const [items, setItems] = useState<AppNotification[] | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [unread, setUnread] = useState(0);
  const [error, setError] = useState("");

  const refreshCount = useCallback(async () => {
    try {
      setUnread((await api<{ count: number }>("/api/notifications/unread-count")).count);
    } catch {
      // The badge keeps its last value; the list reports errors.
    }
  }, []);

  /** Loads the newest page and the unread count. */
  const reload = useCallback(async () => {
    void refreshCount();
    try {
      const page = await api<Page>("/api/notifications");
      setItems(page.notifications);
      setNextCursor(page.nextCursor);
      setError("");
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [refreshCount]);

  useEffect(() => {
    void reload();
  }, [reload]);

  useUserRealtime(
    {
      "notification.created": ({ notification }) => {
        setItems((list) => [notification, ...(list ?? []).filter((n) => n.id !== notification.id)]);
        void refreshCount();
      },
      "notifications.changed": () => void reload(),
    },
    () => void reload(), // anything sent while disconnected was only stored
  );

  const loadMore = useCallback(async () => {
    if (!nextCursor) return;
    try {
      const page = await api<Page>(`/api/notifications?cursor=${nextCursor}`);
      setItems((list) => [...(list ?? []), ...page.notifications.filter((n) => !list?.some((x) => x.id === n.id))]);
      setNextCursor(page.nextCursor);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [nextCursor]);

  const markRead = useCallback(
    async (id: string) => {
      setItems((list) => list?.map((n) => (n.id === id ? { ...n, isRead: true } : n)) ?? null);
      try {
        await api(`/api/notifications/${id}`, { method: "PATCH" });
        await refreshCount();
      } catch {
        await reload();
      }
    },
    [refreshCount, reload],
  );

  const markAllRead = useCallback(async () => {
    try {
      await api("/api/notifications/read-all", { method: "PATCH" });
    } catch (err) {
      setError(errorMessage(err));
    }
    await reload();
  }, [reload]);

  return { items, unread, error, hasMore: Boolean(nextCursor), reload, loadMore, markRead, markAllRead };
}
