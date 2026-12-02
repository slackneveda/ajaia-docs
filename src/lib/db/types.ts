import type { PgliteDatabase } from "drizzle-orm/pglite";
import type * as schema from "./schema";

/**
 * Both drivers we use (PGlite and Neon HTTP) expose the same Drizzle Postgres
 * query-builder API. We type against one of them to keep call sites simple.
 */
export type DB = PgliteDatabase<typeof schema>;
