import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { handle, readJson } from "@/lib/api";
import { getDb } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { HttpError } from "@/lib/errors";
import { verifyPassword } from "@/lib/password";
import { createSessionToken, SESSION_COOKIE, sessionCookieOptions } from "@/lib/session";
import { loginSchema } from "@/lib/validation";

export const POST = handle(async (req) => {
  const { email, password } = loginSchema.parse(await readJson(req));
  const db = await getDb();
  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);

  if (!user || !verifyPassword(password, user.passwordHash)) {
    throw new HttpError(401, "Incorrect email or password.", "invalid_credentials");
  }

  const res = NextResponse.json({ user: { id: user.id, name: user.name, email: user.email } });
  res.cookies.set(SESSION_COOKIE, createSessionToken(user.id), sessionCookieOptions);
  return res;
});
