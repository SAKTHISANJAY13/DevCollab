"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bot, Loader2, RotateCcw, Send, Trash2, X } from "lucide-react";

import { Markdown } from "@/components/chatbot/markdown";
import { Button } from "@/components/ui/button";
import { fieldClass } from "@/components/ui/field";
import { useApi } from "@/hooks/use-api";
import { useChat } from "@/hooks/use-chat";
import { CHAT_LIMITS } from "@/lib/validation";
import { cn } from "@/lib/utils";
import type { AiStatus, Project } from "@/types";

const PROVIDER_NAMES: Record<string, string> = { openai: "OpenAI", anthropic: "Anthropic", gemini: "Gemini", groq: "Groq" };

const SUGGESTIONS = {
  project: ["Summarise where this project stands", "What should we work on next?", "Break the requirements into tasks"],
  general: ["How do I structure a REST API in Next.js?", "Explain BFS vs DFS with examples", "Review my plan for a new feature"],
};

/** DevBot: one assistant, aware of the project you're looking at. */
export function AssistantPanel({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const pathname = usePathname() ?? "";
  const projectId = /^\/dashboard\/projects\/([0-9a-f]{24})/i.exec(pathname)?.[1];
  const { messages, busy, lastSource, send, retry, clear } = useChat();
  const status = useApi<AiStatus>(open ? "/api/ai/keys" : null);
  const project = useApi<{ project: Project }>(open && projectId ? `/api/projects/${projectId}` : null);
  const [input, setInput] = useState("");
  const [useProject, setUseProject] = useState(true);
  const end = useRef<HTMLDivElement>(null);
  /** False once the reader scrolls up, so a streaming reply doesn't pull them back down. */
  const follow = useRef(true);

  const { reload } = status;
  useEffect(() => {
    if (open) void reload(); // keys may have changed in Settings
  }, [open, reload]);

  useEffect(() => {
    if (follow.current) end.current?.scrollIntoView({ block: "end" });
  }, [messages, open]);

  if (!open) return null;

  const context = useProject && project.data ? projectId : undefined;
  const source = status.data?.source ?? lastSource?.source;
  const provider = PROVIDER_NAMES[status.data?.provider ?? lastSource?.provider ?? ""] ?? "";
  const submit = (text: string) => {
    if (busy) return;
    setInput("");
    follow.current = true;
    void send(text, context);
  };

  return (
    <aside aria-label="AI assistant" className="fixed inset-0 z-40 flex flex-col bg-card lg:static lg:z-auto lg:w-[360px] lg:shrink-0 lg:border-l lg:border-border">
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-border px-4">
        <Bot className="h-5 w-5 text-primary" aria-hidden />
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold">DevBot</h2>
          <p className="truncate text-xs text-muted-foreground">
            {source === "personal" ? `Using your ${provider} key` : source === "platform" ? `Using the shared ${provider} key` : status.data ? "No API key configured" : " "}
          </p>
        </div>
        <Button variant="ghost" size="icon" onClick={clear} disabled={!messages.length} aria-label="Clear conversation">
          <Trash2 className="h-4 w-4" />
        </Button>
        <Button variant="ghost" size="icon" onClick={() => onOpenChange(false)} aria-label="Close assistant">
          <X className="h-4 w-4" />
        </Button>
      </header>

      <div
        className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4"
        onScroll={(e) => {
          const box = e.currentTarget;
          follow.current = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
        }}
      >
        {status.data && !status.data.source ? (
          <p className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-sm">
            Add a provider API key in{" "}
            <Link href="/dashboard/settings" className="font-medium text-primary underline" onClick={() => onOpenChange(false)}>
              Settings
            </Link>{" "}
            to use the assistant.
          </p>
        ) : null}
        {messages.length === 0 ? (
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">
              Ask about {context ? "this project" : "your code or your team’s work"}. Conversations aren’t saved.
            </p>
            {SUGGESTIONS[context ? "project" : "general"].map((s) => (
              <button key={s} type="button" onClick={() => submit(s)} className="block w-full rounded-lg border border-border px-3 py-2 text-left text-sm hover:bg-accent">
                {s}
              </button>
            ))}
          </div>
        ) : null}
        {messages.map((m, i) => (
          <div key={i} className={cn("rounded-xl px-3 py-2", m.role === "user" ? "ml-8 bg-primary/20" : "mr-4 bg-secondary", m.error && "border border-red-500/40")}>
            {m.role === "user" ? (
              <p className="whitespace-pre-wrap break-words text-sm">{m.content}</p>
            ) : m.content ? (
              <Markdown content={m.content} />
            ) : (
              <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" aria-label="Thinking" />
            )}
          </div>
        ))}
        {!busy && messages.at(-1)?.error ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              follow.current = true;
              void retry(context);
            }}
          >
            <RotateCcw className="h-4 w-4" aria-hidden />
            Retry
          </Button>
        ) : null}
        <div ref={end} />
      </div>

      <form
        className="shrink-0 space-y-2 border-t border-border p-3"
        onSubmit={(e) => {
          e.preventDefault();
          submit(input);
        }}
      >
        {project.data ? (
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <input type="checkbox" checked={useProject} onChange={(e) => setUseProject(e.target.checked)} />
            <span className="truncate">Share “{project.data.project.name}” and its tasks with the AI provider</span>
          </label>
        ) : null}
        <div className="flex items-end gap-2">
          <textarea
            aria-label="Message"
            rows={2}
            maxLength={CHAT_LIMITS.message}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                submit(input);
              }
            }}
            placeholder="Ask DevBot…"
            className={cn(fieldClass, "resize-none")}
          />
          <Button type="submit" size="icon" disabled={busy || !input.trim()} aria-label="Send">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          </Button>
        </div>
      </form>
    </aside>
  );
}
