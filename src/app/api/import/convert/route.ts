import { NextResponse } from "next/server";
import { handle } from "@/lib/api";
import { readUploadedFile } from "@/lib/upload";
import { requireUser } from "@/lib/session";

/**
 * Convert an uploaded file to sanitized HTML without creating a document.
 * Used by the editor's "Insert from file" action to import into an existing draft.
 */
export const POST = handle(async (req) => {
  await requireUser();
  return NextResponse.json(await readUploadedFile(req));
});
