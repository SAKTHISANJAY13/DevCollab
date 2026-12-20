"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { errorMessage } from "@/lib/api-client";
import { CHAT_LIMITS } from "@/lib/validation";

export type ChatEntry = { role: "user" | "assistant"; content: string; error?: boolean };
export type AiSource = { source: "personal" | "platform"; provider: string };

/** Streams a conversation with /api/ai/chat. */
export function useChat() {
  const [messages, setMessages] = useState<ChatEntry[]>([]);
  const [busy, setBusy] = useState(false);
  const [lastSource, setLastSource] = useState<AiSource | null>(null);
  const controller = useRef<AbortController | null>(null);

  useEffect(() => () => controller.current?.abort(), []);

  const run = useCallback(
    async (previous: ChatEntry[], text: string, projectId?: string) => {
      const content = text.trim();
      if (!content || controller.current) return;

      const history = [...previous.filter((m) => !m.error && m.content), { role: "user" as const, content }];
      setMessages([...previous, { role: "user", content }, { role: "assistant", content: "" }]);
      setBusy(true);
      const abort = new AbortController();
      controller.current = abort;

      const setReply = (update: (reply: ChatEntry) => ChatEntry) =>
        setMessages((list) => (list.length ? [...list.slice(0, -1), update(list[list.length - 1])] : list));

      try {
        const res = await fetch("/api/ai/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: abort.signal,
          body: JSON.stringify({
            projectId,
            messages: history.slice(-CHAT_LIMITS.history).map(({ role, content }) => ({ role, content })),
          }),
        });
        if (!res.ok || !res.body) {
          const payload = (await res.json().catch(() => null)) as { error?: string } | null;
          throw new Error(payload?.error ?? "The assistant is unavailable right now.");
        }
        const source = res.headers.get("X-AI-Source") as AiSource["source"] | null;
        if (source) setLastSource({ source, provider: res.headers.get("X-AI-Provider") ?? "" });

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let received = false;
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const events = buffer.split("\n\n");
          buffer = events.pop() ?? "";
          for (const event of events) {
            const data = JSON.parse(event.replace(/^data: /, "")) as { text?: string; error?: string };
            if (data.error) throw new Error(data.error);
            if (data.text) {
              received = true;
              setReply((reply) => ({ ...reply, content: reply.content + data.text }));
            }
          }
        }
        if (!received) throw new Error("The assistant returned an empty reply. Please try again.");
      } catch (err) {
        if (!abort.signal.aborted) {
          setReply((reply) => ({
            role: "assistant",
            content: reply.content ? `${reply.content}\n\n${errorMessage(err)}` : errorMessage(err),
            error: true,
          }));
        }
      } finally {
        if (controller.current === abort) {
          controller.current = null;
          setBusy(false);
        }
      }
    },
    [],
  );

  const send = useCallback((text: string, projectId?: string) => run(messages, text, projectId), [run, messages]);

  /** Asks the last question again, replacing the failed exchange. */
  const retry = useCallback(
    (projectId?: string) => {
      const question = messages.at(-2);
      if (messages.at(-1)?.error && question?.role === "user") return run(messages.slice(0, -2), question.content, projectId);
    },
    [run, messages],
  );

  const clear = useCallback(() => {
    controller.current?.abort();
    controller.current = null;
    setBusy(false);
    setMessages([]);
  }, []);

  return { messages, busy, lastSource, send, retry, clear };
}
