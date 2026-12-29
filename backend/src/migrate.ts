import { readdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pool } from "./db.js";

const migrationsDir = resolve(import.meta.dirname, "../migrations");

// Any fixed number works, as long as every server uses the same one.
const MIGRATION_LOCK_ID = 727001;

async function migrate() {
  const client = await pool.connect();

  try {
    // Servers starting together wait here, so only one migrates at a time.
    // Postgres releases the lock when this connection closes.
    await client.query("SELECT pg_advisory_lock($1)", [MIGRATION_LOCK_ID]);

    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    const files = (await readdir(migrationsDir))
      .filter((file) => file.endsWith(".sql"))
      .sort();

    for (const file of files) {
      const alreadyApplied = await client.query(
        "SELECT 1 FROM schema_migrations WHERE id = $1",
        [file],
      );

      if (alreadyApplied.rowCount) {
        console.log(`skip  ${file}`);
        continue;
      }

      const sql = await readFile(resolve(migrationsDir, file), "utf8");

      try {
        await client.query("BEGIN");
        await client.query(sql);
        await client.query("INSERT INTO schema_migrations (id) VALUES ($1)", [file]);
        await client.query("COMMIT");
        console.log(`apply ${file}`);
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      }
    }
  } finally {
    client.release();
  }
}

migrate()
  .then(async () => {
    await pool.end();
  })
  .catch(async (error) => {
    console.error(error);
    await pool.end();
    process.exit(1);
  });
