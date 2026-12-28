import type { NextFunction, Request, Response } from "express";
import { redis } from "./redis.js";

const WINDOW_MS = 60_000;
const MAX_REQUESTS = 5;

function getClientIp(req: Request): string {
  return req.ip ?? req.socket.remoteAddress ?? "unknown";
}

export async function createLinkRateLimit(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const key = `ratelimit:create:${getClientIp(req)}`;
  const now = Date.now();
  const windowStart = now - WINDOW_MS;

  try {
    const pipeline = redis.pipeline();
    pipeline.zremrangebyscore(key, 0, windowStart);
    pipeline.zcard(key);
    pipeline.zrange(key, 0, 0, "WITHSCORES");
    const results = await pipeline.exec();

    const count = Number(results?.[1]?.[1] ?? 0);
    if (count >= MAX_REQUESTS) {
      const oldestScore = Number(
        Array.isArray(results?.[2]?.[1]) ? results?.[2]?.[1][1] : now,
      );
      const retryAfter = Math.max(
        1,
        Math.ceil((oldestScore + WINDOW_MS - now) / 1000),
      );
      res.setHeader("Retry-After", String(retryAfter));
      res.status(429).json({ error: "too many requests" });
      return;
    }

    await redis
      .multi()
      .zadd(key, now, `${now}-${Math.random()}`)
      .pexpire(key, WINDOW_MS)
      .exec();

    next();
  } catch (error) {
    console.error("rate limiter failed open", error);
    next();
  }
}
