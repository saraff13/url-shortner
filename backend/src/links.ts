import { Router, type Request, type Response } from "express";
import { setCachedLink } from "./cache.js";
import { pool } from "./db.js";
import { publicBaseUrl } from "./env.js";
import { hashCreateRequest, isValidIdempotencyKey } from "./idempotency.js";
import { createLinkRateLimit } from "./rateLimit.js";
import { createShortCode, isValidAlias } from "./shortCode.js";
import { parseExpiresAt, parseHttpUrl } from "./validateUrl.js";

export const linksRouter = Router();

type UrlRow = {
  short_code: string;
  original_url: string;
  custom_alias: boolean;
  expires_at: Date;
  created_at: Date;
};

function toLinkResponse(row: UrlRow, req: Request) {
  return {
    shortCode: row.short_code,
    shortUrl: `${publicBaseUrl(req)}/${row.short_code}`,
    originalUrl: row.original_url,
    customAlias: row.custom_alias,
    expiresAt: row.expires_at,
    createdAt: row.created_at,
  };
}

async function insertLink(params: {
  shortCode: string;
  originalUrl: string;
  customAlias: boolean;
  expiresAt: Date;
  idempotencyKey: string | null;
  idempotencyHash: string | null;
}) {
  const result = await pool.query<UrlRow>(
    `INSERT INTO urls (short_code, original_url, custom_alias, expires_at, idempotency_key, idempotency_hash)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING short_code, original_url, custom_alias, expires_at, created_at`,
    [
      params.shortCode,
      params.originalUrl,
      params.customAlias,
      params.expiresAt,
      params.idempotencyKey,
      params.idempotencyHash,
    ],
  );

  const row = result.rows[0];
  // Fills the cache and replaces any "not found" marker for this code.
  await setCachedLink(row.short_code, {
    originalUrl: row.original_url,
    expiresAt: row.expires_at.toISOString(),
  });
  return row;
}

// Sends the original link if this key was already used. Returns true if it responded.
async function replayIfKeyUsed(
  key: string | null,
  hash: string | null,
  req: Request,
  res: Response,
): Promise<boolean> {
  if (!key) {
    return false;
  }

  const result = await pool.query<UrlRow & { idempotency_hash: string }>(
    `SELECT short_code, original_url, custom_alias, expires_at, created_at, idempotency_hash
     FROM urls
     WHERE idempotency_key = $1`,
    [key],
  );

  const row = result.rows[0];
  if (!row) {
    return false;
  }

  if (row.idempotency_hash !== hash) {
    res.status(422).json({ error: "Idempotency-Key was already used with different details" });
    return true;
  }

  res.status(200).json(toLinkResponse(row, req));
  return true;
}

linksRouter.post("/", createLinkRateLimit, async (req, res) => {
  const idempotencyKey = req.get("Idempotency-Key") ?? null;
  if (idempotencyKey !== null && !isValidIdempotencyKey(idempotencyKey)) {
    res.status(400).json({
      error: "Idempotency-Key must be 16-128 characters: letters, numbers, _ or -",
    });
    return;
  }

  const idempotencyHash = idempotencyKey ? hashCreateRequest(req.body) : null;
  if (await replayIfKeyUsed(idempotencyKey, idempotencyHash, req, res)) {
    return;
  }

  const originalUrl = parseHttpUrl(req.body?.url);
  if (!originalUrl) {
    res.status(400).json({ error: "url must be a valid https URL" });
    return;
  }

  const expiresAt = parseExpiresAt(req.body?.expiresAt);
  if (!expiresAt.ok) {
    res.status(400).json({ error: expiresAt.error });
    return;
  }

  const customAlias =
    typeof req.body?.customAlias === "string" ? req.body.customAlias.trim() : "";

  if (customAlias) {
    if (!isValidAlias(customAlias)) {
      res.status(400).json({
        error:
          "customAlias is reserved or invalid. Use 3-16 characters: letters, numbers, _ or -",
      });
      return;
    }

    try {
      const row = await insertLink({
        shortCode: customAlias,
        originalUrl,
        customAlias: true,
        expiresAt: expiresAt.date,
        idempotencyKey,
        idempotencyHash,
      });
      res.status(201).json(toLinkResponse(row, req));
    } catch (error) {
      if (isUniqueViolation(error)) {
        // A simultaneous request with the same key may have won the insert.
        if (await replayIfKeyUsed(idempotencyKey, idempotencyHash, req, res)) {
          return;
        }
        res.status(409).json({ error: "customAlias is already taken" });
        return;
      }
      throw error;
    }
    return;
  }

  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      const row = await insertLink({
        shortCode: createShortCode(),
        originalUrl,
        customAlias: false,
        expiresAt: expiresAt.date,
        idempotencyKey,
        idempotencyHash,
      });
      res.status(201).json(toLinkResponse(row, req));
      return;
    } catch (error) {
      if (!isUniqueViolation(error)) {
        throw error;
      }
      if (await replayIfKeyUsed(idempotencyKey, idempotencyHash, req, res)) {
        return;
      }
    }
  }

  res.status(500).json({ error: "could not generate a unique short code" });
});

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "23505"
  );
}
