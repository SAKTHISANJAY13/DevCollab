import { route, parseBody } from "@/lib/server/http";
import { requireProject, requireUser } from "@/lib/server/auth/authz";
import { rateLimit } from "@/lib/server/rate-limit";
import { resolveKey } from "@/lib/server/ai/keys";
import { buildSystemPrompt } from "@/lib/server/ai/prompt";
import { streamChat, type ChatMessage } from "@/lib/server/ai/providers";
import { chatSchema, CHAT_LIMITS } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const TIMEOUT_MS = 55_000;

/** Keeps the newest messages that fit the history and size limits. */
function trimHistory(messages: ChatMessage[]): ChatMessage[] {
  const kept: ChatMessage[] = [];
  let total = 0;
  for (const m of messages.slice(-CHAT_LIMITS.history).reverse()) {
    const content = m.content.slice(0, CHAT_LIMITS.message);
    total += content.length;
    if (total > CHAT_LIMITS.total) break;
    kept.unshift({ role: m.role, content });
  }
  while (kept[0]?.role === "assistant") kept.shift();
  return kept;
}

export const POST = route(async (req: Request) => {
  const user = await requireUser();
  const userId = String(user._id);
  rateLimit(`ai:${userId}`, 20, 60_000, "You're sending messages too quickly. Wait a minute and try again.");

  const { messages, projectId } = await parseBody(req, chatSchema);
  const project = projectId ? (await requireProject(projectId)).project : null;

  const { source, provider, apiKey } = await resolveKey(userId);
  if (source === "platform") {
    rateLimit(`ai-platform:${userId}`, 100, 24 * 60 * 60_000, "You've reached today's free AI limit. Add your own API key in Settings.");
  }

  const abort = new AbortController();
  const signal = AbortSignal.any([req.signal, abort.signal, AbortSignal.timeout(TIMEOUT_MS)]);
  const chunks = streamChat(provider, {
    apiKey,
    system: await buildSystemPrompt(project),
    messages: trimHistory(messages),
    signal,
  });

  // Wait for the first chunk so that key, quota and model errors get a real status code.
  const first = await chunks.next();

  const encoder = new TextEncoder();
  const event = (data: object) => encoder.encode(`data: ${JSON.stringify(data)}\n\n`);

  const stream = new ReadableStream({
    async start(controller) {
      try {
        if (!first.done) controller.enqueue(event({ text: first.value }));
        for await (const text of chunks) controller.enqueue(event({ text }));
        controller.enqueue(event({ done: true }));
      } catch (err) {
        console.warn("[ai] stream interrupted:", err instanceof Error ? err.message : err);
        if (!abort.signal.aborted) controller.enqueue(event({ error: "The response was interrupted. Please try again." }));
      } finally {
        if (!abort.signal.aborted) controller.close();
      }
    },
    cancel() {
      abort.abort();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      "X-AI-Source": source,
      "X-AI-Provider": provider,
    },
  });
});
