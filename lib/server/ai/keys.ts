/** Which API key a user's AI requests use: their own, or the platform's Groq key. */
import { UserKeyModel, type UserKeyProvider } from "@/lib/db/models";
import { decrypt, encrypt } from "@/lib/crypto";
import { HttpError } from "@/lib/server/http";
import type { AiStatus } from "@/types";

export async function getAiStatus(userId: unknown): Promise<AiStatus> {
  const keys = await UserKeyModel.find({ userId: String(userId) }).select("provider isActive").lean();
  const platformAvailable = Boolean(process.env.GROQ_API_KEY);
  const active = keys.find((k) => k.isActive);
  return {
    savedProviders: keys.map((k) => k.provider as UserKeyProvider),
    platformAvailable,
    source: active ? "personal" : platformAvailable ? "platform" : null,
    provider: active ? (active.provider as UserKeyProvider) : platformAvailable ? "groq" : null,
  };
}

export async function resolveKey(userId: unknown) {
  const active = await UserKeyModel.findOne({ userId: String(userId), isActive: true }).lean();
  if (active) {
    try {
      return { source: "personal" as const, provider: active.provider as UserKeyProvider, apiKey: decrypt(active.apiKey) };
    } catch {
      throw new HttpError(400, "Your saved API key can no longer be read. Please save it again in Settings.");
    }
  }
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new HttpError(400, "Add an AI provider API key in Settings to use the assistant.");
  return { source: "platform" as const, provider: "groq" as const, apiKey };
}

export async function saveKey(userId: unknown, provider: UserKeyProvider, apiKey: string) {
  let encrypted: string;
  try {
    encrypted = encrypt(apiKey);
  } catch (err) {
    console.error("[ai] cannot encrypt API keys:", err instanceof Error ? err.message : err);
    throw new HttpError(503, "Saving personal API keys is not configured on this server.");
  }
  await UserKeyModel.updateMany({ userId: String(userId) }, { $set: { isActive: false } });
  await UserKeyModel.updateOne(
    { userId: String(userId), provider },
    { $set: { apiKey: encrypted, isActive: true } },
    { upsert: true },
  );
}

/** `null` switches back to the platform key. */
export async function setActiveKey(userId: unknown, provider: UserKeyProvider | null) {
  if (provider && !(await UserKeyModel.exists({ userId: String(userId), provider }))) {
    throw new HttpError(404, "No saved key for that provider");
  }
  await UserKeyModel.updateMany({ userId: String(userId) }, { $set: { isActive: false } });
  if (provider) await UserKeyModel.updateOne({ userId: String(userId), provider }, { $set: { isActive: true } });
}

export async function removeKey(userId: unknown, provider: UserKeyProvider) {
  await UserKeyModel.deleteOne({ userId: String(userId), provider });
}
