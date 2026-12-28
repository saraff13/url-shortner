import { config } from "dotenv";
import { resolve } from "node:path";
import type { Request } from "express";

config({ path: resolve(import.meta.dirname, "../../.env") });

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

export const env = {
  port: Number(process.env.PORT ?? 3001),
  baseUrl: process.env.BASE_URL?.replace(/\/$/, ""),
  databaseUrl: required("DATABASE_URL"),
  redisUrl: required("REDIS_URL"),
};

export function publicBaseUrl(req: Request): string {
  if (env.baseUrl) {
    return env.baseUrl;
  }

  return `${req.protocol}://${req.get("host")}`;
}
