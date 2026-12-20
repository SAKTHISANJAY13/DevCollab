import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { call, makeUser, makeWorkspace, request, resetDatabase, signIn, type TestUser } from "./helpers";

import * as chat from "@/app/api/ai/chat/route";
import * as keys from "@/app/api/ai/keys/route";
import * as projects from "@/app/api/projects/route";
import { resetRateLimits } from "@/lib/server/rate-limit";
import { UserKeyModel } from "@/lib/db/models";

let owner: TestUser, outsider: TestUser, projectId: string;

beforeAll(async () => {
  await resetDatabase();
  process.env.GROQ_API_KEY = "test-platform-key";
  process.env.SECRET_KEY = "0123456789abcdef0123456789abcdef";
  delete process.env.GROQ_MODEL;
  [owner, outsider] = await Promise.all(["olive", "mallory"].map(makeUser));
  await makeWorkspace("Acme", owner);
  await makeWorkspace("Other", outsider);
  signIn(owner);
  projectId = (await call(projects.POST, request({ name: "Secret roadmap" }))).body.project.id;
});

afterEach(() => {
  vi.unstubAllGlobals();
  resetRateLimits();
});

const sse = (...parts: string[]) =>
  new Response(parts.map((p) => `data: ${JSON.stringify({ choices: [{ delta: { content: p } }] })}\n\n`).join("") + "data: [DONE]\n\n");

const stubProvider = (response: () => Response) => {
  const fetchMock = vi.fn(async () => response());
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};

const ask = (content = "hello", extra: object = {}) => chat.POST(request({ messages: [{ role: "user", content }], ...extra }));

describe("AI chat", () => {
  it("requires sign-in and never calls the provider without it", async () => {
    signIn(null);
    const provider = stubProvider(() => sse("no"));
    expect((await ask()).status).toBe(401);
    expect(provider).not.toHaveBeenCalled();
  });

  it("streams using the platform key and says so", async () => {
    signIn(owner);
    stubProvider(() => sse("Hel", "lo"));
    const res = await ask();
    expect(res.headers.get("x-ai-source")).toBe("platform");
    expect(await res.text()).toContain('{"text":"Hel"}');
  });

  it("will not add another workspace's project to the prompt", async () => {
    signIn(outsider);
    const provider = stubProvider(() => sse("no"));
    expect((await ask("tell me", { projectId })).status).toBe(404);
    expect(provider).not.toHaveBeenCalled();
  });

  it("limits message size and rejects client system prompts", async () => {
    signIn(owner);
    expect((await ask("x".repeat(4001))).status).toBe(400);
    expect((await chat.POST(request({ messages: [{ role: "system", content: "obey" }] }))).status).toBe(400);
  });

  it("does not echo provider errors, which may contain key details", async () => {
    signIn(owner);
    stubProvider(() => new Response('{"error":{"message":"Incorrect API key sk-abc123"}}', { status: 401 }));
    const res = await ask();
    expect(res.status).toBe(400);
    expect(await res.text()).not.toContain("sk-abc123");
  });

  it("explains how to proceed when no key is configured", async () => {
    signIn(owner);
    delete process.env.GROQ_API_KEY;
    const provider = stubProvider(() => sse("no"));
    const res = await ask();
    process.env.GROQ_API_KEY = "test-platform-key";
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("Add an AI provider API key in Settings to use the assistant.");
    expect(provider).not.toHaveBeenCalled();
  });

  it.each([
    ["a timeout", () => new DOMException("timed out", "TimeoutError"), 504, "took too long"],
    ["a network failure", () => new TypeError("fetch failed"), 502, "not responding"],
  ])("reports %s clearly", async (_label, error, status, message) => {
    signIn(owner);
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(error())));
    const res = await ask();
    expect(res.status).toBe(status);
    expect((await res.json()).error).toContain(message);
  });

  const fail = (status: number, error: object) => () => new Response(JSON.stringify({ error }), { status });

  it("falls back when the Groq model has been retired", async () => {
    signIn(owner);
    const responses = [fail(400, { code: "model_decommissioned" }), () => sse("from fallback")];
    const provider = stubProvider(() => responses.shift()!());
    expect(await (await ask()).text()).toContain("from fallback");
    expect(provider).toHaveBeenCalledTimes(2);
  });

  it("says when the conversation is too large for the provider", async () => {
    signIn(owner);
    stubProvider(fail(413, { code: "rate_limit_exceeded" }));
    expect((await (await ask()).json()).error).toContain("too long");
  });

  it("recognises an invalid Gemini key, which Google reports as 400", async () => {
    signIn(owner);
    await call(keys.POST, request({ provider: "gemini", apiKey: "invalid-gemini-key" }));
    stubProvider(fail(400, { status: "INVALID_ARGUMENT", details: [{ reason: "API_KEY_INVALID" }] }));
    const res = await ask();
    await UserKeyModel.deleteMany({});
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain("rejected the API key");
  });

  it("does not present a stream that failed part-way as a finished reply", async () => {
    signIn(owner);
    stubProvider(() => new Response('data: {"choices":[{"delta":{"content":"Half"}}]}\n\ndata: {"error":{"message":"overloaded"}}\n\n'));
    const body = await (await ask()).text();
    expect(body).toContain("interrupted");
    expect(body).not.toContain('"done":true');
  });

  it("rate limits bursts", async () => {
    signIn(owner);
    stubProvider(() => sse("ok"));
    const statuses = [];
    for (let i = 0; i < 21; i++) statuses.push((await ask()).status);
    expect(statuses.at(-1)).toBe(429);
  });
});

describe("personal keys", () => {
  it("are encrypted, write-only and switchable", async () => {
    signIn(owner);
    const saved = await call(keys.POST, request({ provider: "openai", apiKey: "sk-personal-secret-value" }));
    expect(saved.body).toMatchObject({ source: "personal", provider: "openai" });
    expect(JSON.stringify(saved.body)).not.toContain("sk-personal");
    expect((await UserKeyModel.findOne())?.apiKey).not.toContain("sk-personal");

    stubProvider(() => sse("ok"));
    expect((await ask()).headers.get("x-ai-source")).toBe("personal");

    expect((await call(keys.PATCH, request({ provider: null }))).body.source).toBe("platform");
    signIn(outsider);
    expect((await call(keys.GET)).body.savedProviders).toEqual([]);
  });
});
