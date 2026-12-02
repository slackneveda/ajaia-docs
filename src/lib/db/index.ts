import "server-only";
import path from "node:path";
import { mkdirSync } from "node:fs";
import { bootstrap } from "./bootstrap";
import * as schema from "./schema";
import type { DB } from "./types";

/**
 * Connection selection:
 *  - DATABASE_URL set  -> Neon serverless Postgres over HTTP (production).
 *  - otherwise         -> embedded PGlite persisted to ./.data/pglite (local dev).
 *
 * The instance is cached on globalThis so Next.js dev hot-reloads don't open a
 * second PGlite instance against the same data directory.
 */
const globalForDb = globalThis as unknown as { __ajaiaDb?: Promise<DB> };

async function createDb(): Promise<DB> {
  const url = process.env.DATABASE_URL;
  let db: DB;

  if (url) {
    const { neon } = await import("@neondatabase/serverless");
    const { drizzle } = await import("drizzle-orm/neon-http");
    db = drizzle(neon(url), { schema }) as unknown as DB;
  } else {
    const { PGlite } = await import("@electric-sql/pglite");
    const { drizzle } = await import("drizzle-orm/pglite");
    const dataDir =
      process.env.PGLITE_DIR ??
      (process.env.VERCEL ? "/tmp/pglite" : path.join(process.cwd(), ".data", "pglite"));
    mkdirSync(dataDir, { recursive: true });
    if (process.env.NODE_ENV === "production") {
      console.warn(
        `[db] DATABASE_URL is not set; using embedded PGlite at ${dataDir}. ` +
          "Data may not survive restarts on ephemeral hosts.",
      );
    }
    db = drizzle(new PGlite(dataDir), { schema });
  }

  await bootstrap(db);
  return db;
}

export function getDb(): Promise<DB> {
  if (!globalForDb.__ajaiaDb) {
    globalForDb.__ajaiaDb = createDb().catch((err) => {
      // Allow a retry on the next request instead of caching the failure.
      globalForDb.__ajaiaDb = undefined;
      throw err;
    });
  }
  return globalForDb.__ajaiaDb;
}
