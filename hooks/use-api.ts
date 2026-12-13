"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { api, errorMessage } from "@/lib/api-client";

/**
 * Loads `url` and keeps it in state so real-time events can patch it in place.
 * Responses for a previous url are ignored.
 */
export function useApi<T>(url: string | null) {
  const [state, setState] = useState<{ url: string | null; data: T | null; error: string }>({ url: null, data: null, error: "" });
  const latestUrl = useRef(url);

  const reload = useCallback(async () => {
    if (!url) return;
    try {
      const data = await api<T>(url);
      if (latestUrl.current === url) setState({ url, data, error: "" });
    } catch (err) {
      if (latestUrl.current === url) setState((s) => ({ url, data: s.url === url ? s.data : null, error: errorMessage(err) }));
    }
  }, [url]);

  useEffect(() => {
    latestUrl.current = url;
    void reload();
  }, [url, reload]);

  const mutate = useCallback((update: (data: T) => T) => {
    setState((s) => (s.data === null ? s : { ...s, data: update(s.data) }));
  }, []);

  const current = state.url === url;
  return {
    data: current ? state.data : null,
    error: current ? state.error : "",
    loading: Boolean(url) && !current,
    reload,
    mutate,
  };
}

/** Inserts or replaces by id. */
export function upsert<T extends { id: string }>(list: T[], item: T, position: "start" | "end" = "start"): T[] {
  if (list.some((x) => x.id === item.id)) return list.map((x) => (x.id === item.id ? item : x));
  return position === "start" ? [item, ...list] : [...list, item];
}
