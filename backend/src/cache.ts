import { redis } from "./redis.js";

const DAY_SECONDS = 24 * 60 * 60;
const MISS_SECONDS = 30;
const NOT_FOUND = "NOT_FOUND";

export type CachedLink = {
  originalUrl: string;
  expiresAt: string;
};

function cacheKey(code: string) {
  return `url:${code}`;
}

export function ttlSeconds(expiresAt: Date): number {
  const secondsUntilExpiry = Math.floor((expiresAt.getTime() - Date.now()) / 1000);
  // Already expired: remember it briefly so repeat clicks skip Postgres.
  if (secondsUntilExpiry <= 0) {
    return MISS_SECONDS;
  }
  return Math.min(DAY_SECONDS, secondsUntilExpiry);
}

// undefined means not cached; null means cached as not found.
export async function getCachedLink(code: string): Promise<CachedLink | null | undefined> {
  try {
    const raw = await redis.get(cacheKey(code));
    if (raw === null) {
      return undefined;
    }
    return raw === NOT_FOUND ? null : (JSON.parse(raw) as CachedLink);
  } catch (error) {
    console.error("redis get failed", error);
    return undefined;
  }
}

export async function setCachedLink(code: string, link: CachedLink): Promise<void> {
  try {
    await redis.set(
      cacheKey(code),
      JSON.stringify(link),
      "EX",
      ttlSeconds(new Date(link.expiresAt)),
    );
  } catch (error) {
    console.error("redis set failed", error);
  }
}

// NX: never overwrite a link that was created while we were looking it up.
export async function setCachedNotFound(code: string): Promise<void> {
  try {
    await redis.set(cacheKey(code), NOT_FOUND, "EX", MISS_SECONDS, "NX");
  } catch (error) {
    console.error("redis set failed", error);
  }
}
