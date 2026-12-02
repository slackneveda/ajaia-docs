import { NextResponse } from "next/server";
import { handle } from "@/lib/api";
import { getDb } from "@/lib/db";
import { listUsers } from "@/lib/documents";
import { requireUser } from "@/lib/session";

/** People the current user can share with (powers the share dialog suggestions). */
export const GET = handle(async () => {
  const user = await requireUser();
  return NextResponse.json({ users: await listUsers(await getDb(), user.id) });
});
