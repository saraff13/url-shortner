import cors from "cors";
import express from "express";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pool } from "./db.js";
import { env } from "./env.js";
import { linksRouter } from "./links.js";
import { redirectRouter } from "./redirect.js";
import { redis } from "./redis.js";

const app = express();
const webDist = resolve(import.meta.dirname, "../../web/dist");

app.disable("x-powered-by");
app.set("trust proxy", 1);

const allowedOrigins = new Set(env.baseUrl ? [env.baseUrl] : []);

app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
  );
  next();
});

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.has(origin)) {
        callback(null, true);
        return;
      }
      callback(null, false);
    },
  }),
);
app.use(express.json({ limit: "16kb" }));
app.use("/api/links", linksRouter);

app.get("/health", async (_req, res) => {
  const [pg, rd] = await Promise.allSettled([pool.query("SELECT 1"), redis.ping()]);
  for (const result of [pg, rd]) {
    if (result.status === "rejected") {
      console.error("health check failed", result.reason);
    }
  }
  const postgres = pg.status === "fulfilled";

  // Redirects still work without Redis, so only Postgres decides the status.
  res.status(postgres ? 200 : 503).json({
    ok: postgres,
    postgres,
    redis: rd.status === "fulfilled",
  });
});

if (existsSync(webDist)) {
  app.use(express.static(webDist));
} else {
  console.warn(`UI build not found at ${webDist}. API routes still work.`);
}

app.use(redirectRouter);

app.listen(env.port, "0.0.0.0", () => {
  console.log(`Server listening on http://0.0.0.0:${env.port}`);
});
