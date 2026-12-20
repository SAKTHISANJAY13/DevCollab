/** Streaming chat completion for each supported provider. */
import Anthropic from "@anthropic-ai/sdk";
import type { UserKeyProvider } from "@/lib/db/models";
import { HttpError } from "@/lib/server/http";

export type ChatMessage = { role: "user" | "assistant"; content: string };

type Request = { apiKey: string; system: string; messages: ChatMessage[]; signal: AbortSignal };

export const PROVIDER_LABELS: Record<UserKeyProvider, string> = {
  openai: "OpenAI",
  anthropic: "Anthropic",
  gemini: "Google Gemini",
  groq: "Groq",
};

/** Every model can be overridden by env, so a retired model is a config change. */
export function modelsFor(provider: UserKeyProvider): string[] {
  switch (provider) {
    case "openai":
      return [process.env.OPENAI_MODEL || "gpt-6-luna"];
    case "anthropic":
      return [process.env.ANTHROPIC_MODEL || "claude-opus-5-5"];
    case "gemini":
      return [process.env.GEMINI_MODEL || "gemini-3.5-flash-lite"];
    case "groq":
      return [...new Set([process.env.GROQ_MODEL || "openai/gpt-oss-120b", "openai/gpt-oss-20b"])];
  }
}

/** Error identifiers that mean the status code alone is misleading. */
const BAD_KEY = "API_KEY_INVALID"; // Gemini sends this with a 400
const RETIRED_MODEL = "model_decommissioned"; // Groq sends this with a 400

/** A message safe to show the user. Provider response bodies are never shown or logged. */
export class ProviderError extends HttpError {
  readonly modelUnavailable: boolean;

  constructor(provider: UserKeyProvider, status: number | undefined, code?: string) {
    const name = PROVIDER_LABELS[provider];
    const modelUnavailable = status === 404 || code === RETIRED_MODEL;
    if (status === 401 || status === 403 || code === BAD_KEY) super(400, `${name} rejected the API key. Check it in Settings.`);
    else if (status === 413) super(413, `This conversation is too long for ${name}. Clear it and try a shorter message.`);
    else if (status === 429) super(429, `${name} rate limit or quota reached. Try again later.`);
    else if (status === 504) super(504, `${name} took too long to respond. Please try again.`);
    else if (modelUnavailable) super(502, `The configured ${name} model is not available.`);
    else super(502, `${name} is not responding right now. Please try again.`);
    this.modelUnavailable = modelUnavailable;
  }
}

/** Reads only the short machine-readable identifier: error messages can quote parts of the API key. */
async function errorCode(res: Response): Promise<string | undefined> {
  const body = (await res.json().catch(() => null)) as unknown;
  const error = ((Array.isArray(body) ? body[0] : body) as { error?: { code?: unknown; details?: Array<{ reason?: unknown }> } } | null)?.error;
  const code = error?.details?.find((d) => d.reason === BAD_KEY)?.reason ?? error?.code;
  return typeof code === "string" && /^[A-Za-z_]{1,60}$/.test(code) ? code : undefined;
}

/** Yields the `data:` payloads of a server-sent event stream. */
async function* sseData(body: ReadableStream<Uint8Array>) {
  const decoder = new TextDecoder();
  let buffer = "";
  for await (const chunk of body as unknown as AsyncIterable<Uint8Array>) {
    buffer += decoder.decode(chunk, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      if (!line.startsWith("data:")) continue;
      const data = line.slice(5).trim();
      if (data && data !== "[DONE]") yield data;
    }
  }
}

function parseJson(data: string): unknown {
  try {
    return JSON.parse(data);
  } catch {
    return null;
  }
}

async function post(provider: UserKeyProvider, url: string, headers: Record<string, string>, body: unknown, signal: AbortSignal) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok || !res.body) {
    const code = await errorCode(res);
    console.warn(`[ai] ${provider} returned ${res.status}${code ? ` (${code})` : ""}`);
    throw new ProviderError(provider, res.status, code);
  }
  return res.body;
}

/** OpenAI and Groq share a wire format. */
async function* openAiCompatible(provider: "openai" | "groq", { apiKey, system, messages, signal }: Request) {
  const url =
    provider === "openai"
      ? "https://api.openai.com/v1/chat/completions"
      : "https://api.groq.com/openai/v1/chat/completions";
  const models = modelsFor(provider);

  let body: ReadableStream<Uint8Array> | undefined;
  for (let i = 0; !body; i++) {
    try {
      body = await post(
        provider,
        url,
        { authorization: `Bearer ${apiKey}` },
        { model: models[i], stream: true, max_completion_tokens: 2000, messages: [{ role: "system", content: system }, ...messages] },
        signal,
      );
    } catch (err) {
      if (!(err instanceof ProviderError && err.modelUnavailable && i + 1 < models.length)) throw err;
    }
  }

  for await (const data of sseData(body)) {
    const event = parseJson(data) as { error?: unknown; choices?: Array<{ delta?: { content?: string } }> } | null;
    if (event?.error) throw new ProviderError(provider, undefined);
    const text = event?.choices?.[0]?.delta?.content;
    if (text) yield text;
  }
}

async function* gemini({ apiKey, system, messages, signal }: Request) {
  const [model] = modelsFor("gemini");
  const body = await post(
    "gemini",
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`,
    { "x-goog-api-key": apiKey },
    {
      systemInstruction: { parts: [{ text: system }] },
      contents: messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
      generationConfig: { maxOutputTokens: 4000 },
    },
    signal,
  );
  for await (const data of sseData(body)) {
    const event = parseJson(data) as { error?: unknown; candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> } | null;
    if (event?.error) throw new ProviderError("gemini", undefined);
    const text = event?.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("");
    if (text) yield text;
  }
}

async function* anthropic({ apiKey, system, messages, signal }: Request) {
  const [model] = modelsFor("anthropic");
  const client = new Anthropic({ apiKey, maxRetries: 1 });
  // These options are only accepted by the newest model families, so a cheaper override still works.
  const supportsExtras = /^claude-(opus-5|fable-5|sonnet-5-5)/.test(model);
  try {
    const stream = client.beta.messages.stream(
      {
        model,
        max_tokens: 8000,
        system,
        messages,
        ...(supportsExtras
          ? {
              output_config: { effort: "low" as const },
              // Lets another model answer if this one declines a request.
              betas: ["server-side-fallback-2026-07-01"],
              fallbacks: "default" as const,
            }
          : {}),
      },
      { signal },
    );
    for await (const event of stream) {
      if (event.type === "content_block_delta" && event.delta.type === "text_delta") yield event.delta.text;
    }
    const final = await stream.finalMessage();
    if (final.stop_reason === "refusal") throw new HttpError(422, "The model declined to answer that request.");
  } catch (err) {
    if (err instanceof HttpError) throw err;
    const status = err instanceof Anthropic.APIError ? err.status : undefined;
    console.warn(`[ai] anthropic request failed (${status ?? "network"})`);
    throw new ProviderError("anthropic", status);
  }
}

/** Streams a reply. Every failure, including timeouts and network errors, surfaces as an `HttpError`. */
export async function* streamChat(provider: UserKeyProvider, request: Request): AsyncGenerator<string> {
  try {
    yield* streamFrom(provider, request);
  } catch (err) {
    if ((request.signal.reason as Error | undefined)?.name === "TimeoutError" || (err as Error)?.name === "TimeoutError") {
      console.warn(`[ai] ${provider} timed out`);
      throw new ProviderError(provider, 504);
    }
    if (err instanceof HttpError) throw err;
    console.warn(`[ai] ${provider} request failed:`, err instanceof Error ? err.name : "unknown error");
    throw new ProviderError(provider, undefined);
  }
}

function streamFrom(provider: UserKeyProvider, request: Request): AsyncGenerator<string> {
  switch (provider) {
    case "anthropic":
      return anthropic(request);
    case "gemini":
      return gemini(request);
    default:
      return openAiCompatible(provider, request);
  }
}
