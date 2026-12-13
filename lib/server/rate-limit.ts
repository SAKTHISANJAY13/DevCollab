import { HttpError } from "./http";

/**
 * Sliding-window limiter held in memory. It is per server instance and resets on
 * restart, which is enough to stop runaway AI usage on a single-instance deploy.
 */
const hits = new Map<string, number[]>();

export function rateLimit(key: string, limit: number, windowMs: number, message: string, now = Date.now()) {
  const recent = (hits.get(key) ?? []).filter((time) => now - time < windowMs);
  if (recent.length >= limit) throw new HttpError(429, message);
  recent.push(now);
  hits.set(key, recent);
}

export function resetRateLimits() {
  hits.clear();
}
