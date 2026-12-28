import { redis } from "./redis.js";

const DAY_SECONDS = 24 * 60 * 60;

export type CachedLink = {
  originalUrl: string;
  expiresAt: string;
};

function cacheKey(code: string) {
  return `url:${code}`;
}

export function ttlSeconds(expiresAt: Date): number {
  const secondsUntilExpiry = Math.floor((expiresAt.getTime() - Date.now()) / 1000);
  return Math.max(1, Math.min(DAY_SECONDS, secondsUntilExpiry));
}

export async function getCachedLink(code: string): Promise<CachedLink | null> {
  try {
    const raw = await redis.get(cacheKey(code));
    return raw ? (JSON.parse(raw) as CachedLink) : null;
  } catch (error) {
    console.error("redis get failed", error);
    return null;
  }
}

export async function setCachedLink(
  code: string,
  link: CachedLink,
  expiresAt: Date,
): Promise<void> {
  try {
    await redis.set(cacheKey(code), JSON.stringify(link), "EX", ttlSeconds(expiresAt));
  } catch (error) {
    console.error("redis set failed", error);
  }
}

export async function deleteCachedLink(code: string): Promise<void> {
  try {
    await redis.del(cacheKey(code));
  } catch (error) {
    console.error("redis del failed", error);
  }
}
