import { Router } from "express";
import { getCachedLink, setCachedLink, setCachedNotFound, type CachedLink } from "./cache.js";
import { pool } from "./db.js";
import { isValidAlias } from "./shortCode.js";

const CDN_MAX_SECONDS = 60;

export const redirectRouter = Router();

// Simultaneous requests for the same code share one lookup.
const inFlight = new Map<string, Promise<CachedLink | null>>();

function findLink(code: string): Promise<CachedLink | null> {
  const existing = inFlight.get(code);
  if (existing) {
    return existing;
  }

  const lookup = loadLink(code).finally(() => inFlight.delete(code));
  inFlight.set(code, lookup);
  return lookup;
}

async function loadLink(code: string): Promise<CachedLink | null> {
  const cached = await getCachedLink(code);
  if (cached !== undefined) {
    return cached;
  }

  const result = await pool.query<{ original_url: string; expires_at: Date }>(
    `SELECT original_url, expires_at
     FROM urls
     WHERE short_code = $1`,
    [code],
  );

  const row = result.rows[0];
  if (!row) {
    await setCachedNotFound(code);
    return null;
  }

  const link = {
    originalUrl: row.original_url,
    expiresAt: row.expires_at.toISOString(),
  };
  await setCachedLink(code, link);
  return link;
}

redirectRouter.get("/:code", async (req, res) => {
  const code = req.params.code;
  res.setHeader("Cache-Control", "no-store");

  // Codes that could never exist do not need a lookup.
  const link = isValidAlias(code) ? await findLink(code) : null;
  if (!link) {
    res.status(404).json({ error: "short link not found" });
    return;
  }

  const msLeft = new Date(link.expiresAt).getTime() - Date.now();
  if (msLeft <= 0) {
    res.status(410).json({ error: "short link has expired" });
    return;
  }

  // A CDN may reuse the redirect briefly, but never past expiry. Browsers may not.
  const cdnSeconds = Math.min(CDN_MAX_SECONDS, Math.floor(msLeft / 1000));
  if (cdnSeconds > 0) {
    res.setHeader("Cache-Control", `public, max-age=0, s-maxage=${cdnSeconds}`);
  }
  res.redirect(302, link.originalUrl);
});
