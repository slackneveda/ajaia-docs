import { NextResponse } from "next/server";
import { handle, readJson, type IdParams } from "@/lib/api";
import { getDb } from "@/lib/db";
import { listCollaborators, shareDocument } from "@/lib/documents";
import { requireUser } from "@/lib/session";
import { createShareSchema } from "@/lib/validation";

export const GET = handle<IdParams>(async (_req, { params }) => {
  const user = await requireUser();
  const { id } = await params;
  return NextResponse.json({ collaborators: await listCollaborators(await getDb(), id, user.id) });
});

/** Grant access, or change the role if the user already has access. */
export const POST = handle<IdParams>(async (req, { params }) => {
  const user = await requireUser();
  const { id } = await params;
  const { email, role } = createShareSchema.parse(await readJson(req));
  const collaborators = await shareDocument(await getDb(), id, user.id, email, role);
  return NextResponse.json({ collaborators });
});
