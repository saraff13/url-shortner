import { Redis } from "ioredis";
import { env } from "./env.js";

// Redis is only a cache and rate limiter, so fail fast and let callers fall
// back instead of holding requests while it is slow or down.
export const redis = new Redis(env.redisUrl, {
  connectTimeout: 2000,
  commandTimeout: 250,
  maxRetriesPerRequest: 1,
  enableOfflineQueue: false,
});

redis.on("error", (error) => {
  console.error("redis connection error", error.message);
});
