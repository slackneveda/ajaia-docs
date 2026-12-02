import { sql } from "drizzle-orm";
import { hashPassword } from "../password";
import { SCHEMA_DDL, users } from "./schema";
import type { DB } from "./types";

export const DEMO_USERS = [
  { id: "user_alice", email: "alice@ajaia.dev", name: "Alice Johnson" },
  { id: "user_bob", email: "bob@ajaia.dev", name: "Bob Martinez" },
  { id: "user_carol", email: "carol@ajaia.dev", name: "Carol Nguyen" },
] as const;

export function demoPassword(): string {
  return process.env.DEMO_PASSWORD || "demo1234";
}

/** Create tables (idempotent) and seed demo accounts if they don't exist. */
export async function bootstrap(db: DB): Promise<void> {
  for (const stmt of SCHEMA_DDL) {
    await db.execute(sql.raw(stmt));
  }

  const passwordHash = hashPassword(demoPassword());
  await db
    .insert(users)
    .values(DEMO_USERS.map((u) => ({ ...u, passwordHash })))
    .onConflictDoNothing();
}
