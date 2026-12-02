import { NextResponse } from "next/server";
import { handle } from "@/lib/api";
import { getDb } from "@/lib/db";
import { removeShare } from "@/lib/documents";
import { requireUser } from "@/lib/session";

type Params = { params: Promise<{ id: string; userId: string }> };

export const DELETE = handle<Params>(async (_req, { params }) => {
  const user = await requireUser();
  const { id, userId } = await params;
  await removeShare(await getDb(), id, user.id, userId);
  return new NextResponse(null, { status: 204 });
});
