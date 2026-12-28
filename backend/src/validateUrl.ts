const MAX_EXPIRY_MS = 7 * 24 * 60 * 60 * 1000;

export function parseHttpUrl(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }

  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:") {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function defaultExpiresAt(now = Date.now()): Date {
  return new Date(now + MAX_EXPIRY_MS);
}

export function parseExpiresAt(
  value: unknown,
): { ok: true; date: Date } | { ok: false; error: string } {
  if (value === undefined || value === null || value === "") {
    return { ok: true, date: defaultExpiresAt() };
  }

  if (typeof value !== "string") {
    return { ok: false, error: "expiresAt must be a future ISO timestamp within 7 days" };
  }

  const date = new Date(value);
  const now = Date.now();

  if (Number.isNaN(date.getTime()) || date.getTime() <= now) {
    return { ok: false, error: "expiresAt must be a future ISO timestamp within 7 days" };
  }

  if (date.getTime() > now + MAX_EXPIRY_MS) {
    return { ok: false, error: "expiresAt cannot be more than 7 days from now" };
  }

  return { ok: true, date };
}
