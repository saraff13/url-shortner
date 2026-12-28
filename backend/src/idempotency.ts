import { createHash } from "node:crypto";

const KEY_PATTERN = /^[A-Za-z0-9_-]{16,128}$/;

export function isValidIdempotencyKey(key: string): boolean {
  return KEY_PATTERN.test(key);
}

// Hash the raw request values. The default expiry depends on the current time,
// so hashing the computed date would make every retry look like a new request.
export function hashCreateRequest(body: unknown): string {
  const { url, customAlias, expiresAt } = (body ?? {}) as Record<string, unknown>;
  return createHash("sha256")
    .update(JSON.stringify([url ?? null, customAlias || null, expiresAt || null]))
    .digest("hex");
}
