import "server-only";
import { badRequest, HttpError } from "./errors";
import { convertFile, type ImportedFile } from "./importer";
import { MAX_UPLOAD_BYTES } from "./upload-rules";

/** Read the `file` field from a multipart request and convert it. */
export async function readUploadedFile(req: Request): Promise<ImportedFile> {
  const declared = Number(req.headers.get("content-length") ?? 0);
  // Allow some headroom for multipart boundaries/headers.
  if (declared > MAX_UPLOAD_BYTES + 64 * 1024) {
    throw new HttpError(413, "File is too large. The limit is 4 MB.", "file_too_large");
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw badRequest("Expected a multipart/form-data upload with a 'file' field.", "invalid_upload");
  }

  const file = form.get("file");
  if (!(file instanceof File)) throw badRequest("No file was uploaded.", "invalid_upload");

  return convertFile(file.name, Buffer.from(await file.arrayBuffer()));
}
