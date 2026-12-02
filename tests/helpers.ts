import { PGlite } from "@electric-sql/pglite";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { bootstrap } from "@/lib/db/bootstrap";
import * as schema from "@/lib/db/schema";
import type { DB } from "@/lib/db/types";

/** Fresh, fully-migrated in-memory Postgres with the seeded demo users. */
export async function createTestDb(): Promise<{ db: DB; close: () => Promise<void> }> {
  const client = new PGlite();
  const db = drizzle(client, { schema });
  await bootstrap(db);
  return { db, close: () => client.close() };
}

/** Remove all documents (shares cascade) while keeping the seeded users. */
export async function resetDocuments(db: DB): Promise<void> {
  await db.execute(sql`TRUNCATE documents CASCADE`);
}

export const ALICE = "user_alice";
export const BOB = "user_bob";
export const CAROL = "user_carol";
