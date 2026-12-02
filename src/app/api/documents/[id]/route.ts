import { NextResponse } from "next/server";
import { handle, readJson, type IdParams } from "@/lib/api";
import { getDb } from "@/lib/db";
import { deleteDocument, getDocument, updateDocument } from "@/lib/documents";
import { requireUser } from "@/lib/session";
import { updateDocumentSchema } from "@/lib/validation";

export const GET = handle<IdParams>(async (_req, { params }) => {
  const user = await requireUser();
  const { id } = await params;
  return NextResponse.json({ document: await getDocument(await getDb(), id, user.id) });
});

export const PATCH = handle<IdParams>(async (req, { params }) => {
  const user = await requireUser();
  const { id } = await params;
  const input = updateDocumentSchema.parse(await readJson(req));
  return NextResponse.json({ document: await updateDocument(await getDb(), id, user.id, input) });
});

export const DELETE = handle<IdParams>(async (_req, { params }) => {
  const user = await requireUser();
  const { id } = await params;
  await deleteDocument(await getDb(), id, user.id);
  return new NextResponse(null, { status: 204 });
});
