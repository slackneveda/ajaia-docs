import { NextResponse } from "next/server";
import { handle } from "@/lib/api";
import { getDb } from "@/lib/db";
import { createDocument } from "@/lib/documents";
import { readUploadedFile } from "@/lib/upload";
import { requireUser } from "@/lib/session";

/** Upload a .txt / .md / .docx file and turn it into a new document owned by the caller. */
export const POST = handle(async (req) => {
  const user = await requireUser();
  const { title, html } = await readUploadedFile(req);
  const doc = await createDocument(await getDb(), user.id, { title, content: html });
  return NextResponse.json({ document: doc }, { status: 201 });
});
