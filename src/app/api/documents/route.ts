import { NextResponse } from "next/server";
import { handle, readJson } from "@/lib/api";
import { getDb } from "@/lib/db";
import { createDocument, listDocuments } from "@/lib/documents";
import { requireUser } from "@/lib/session";
import { createDocumentSchema } from "@/lib/validation";

export const GET = handle(async () => {
  const user = await requireUser();
  return NextResponse.json(await listDocuments(await getDb(), user.id));
});

export const POST = handle(async (req) => {
  const user = await requireUser();
  const input = createDocumentSchema.parse(await readJson(req));
  const doc = await createDocument(await getDb(), user.id, input);
  return NextResponse.json({ document: doc }, { status: 201 });
});
