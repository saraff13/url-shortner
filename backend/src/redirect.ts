import { Router } from "express";
import { deleteCachedLink, getCachedLink, setCachedLink } from "./cache.js";
import { pool } from "./db.js";

export const redirectRouter = Router();

redirectRouter.get("/:code", async (req, res) => {
  const code = req.params.code;
  const cached = await getCachedLink(code);

  if (cached) {
    if (new Date(cached.expiresAt).getTime() <= Date.now()) {
      await deleteCachedLink(code);
      res.status(410).json({ error: "short link has expired" });
      return;
    }

    res.setHeader("Cache-Control", "no-store");
    res.redirect(302, cached.originalUrl);
    return;
  }

  const result = await pool.query<{
    original_url: string;
    expires_at: Date;
  }>(
    `SELECT original_url, expires_at
     FROM urls
     WHERE short_code = $1`,
    [code],
  );

  const row = result.rows[0];
  if (!row) {
    res.status(404).json({ error: "short link not found" });
    return;
  }

  if (row.expires_at.getTime() <= Date.now()) {
    res.status(410).json({ error: "short link has expired" });
    return;
  }

  await setCachedLink(
    code,
    {
      originalUrl: row.original_url,
      expiresAt: row.expires_at.toISOString(),
    },
    row.expires_at,
  );

  res.setHeader("Cache-Control", "no-store");
  res.redirect(302, row.original_url);
});
