import { marked } from "marked";
import { badRequest, HttpError } from "./errors";
import { sanitizeDocumentHtml } from "./sanitize";
import { MAX_TITLE_LENGTH } from "./validation";
import { MAX_UPLOAD_BYTES, SUPPORTED_LABEL } from "./upload-rules";

type Kind = "text" | "markdown" | "docx";

const KIND_BY_EXT: Record<string, Kind> = {
  ".txt": "text",
  ".md": "markdown",
  ".markdown": "markdown",
  ".docx": "docx",
};

export interface ImportedFile {
  title: string;
  html: string;
}

function extensionOf(name: string): string {
  const i = name.lastIndexOf(".");
  return i === -1 ? "" : name.slice(i).toLowerCase();
}

export function titleFromFilename(name: string): string {
  const base = name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();
  return (base || "Imported document").slice(0, MAX_TITLE_LENGTH);
}

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Plain text: blank lines separate paragraphs, single newlines become <br>. */
export function textToHtml(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .split(/\n{2,}/)
    .map((para) => para.trim())
    .filter(Boolean)
    .map((para) => `<p>${escapeHtml(para).replace(/\n/g, "<br>")}</p>`)
    .join("");
}

export function markdownToHtml(md: string): string {
  return marked.parse(md, { async: false, gfm: true, breaks: false });
}

async function docxToHtml(buffer: Buffer): Promise<string> {
  // DOCX files are ZIP archives; check the magic bytes before handing to the parser.
  if (buffer.length < 4 || buffer[0] !== 0x50 || buffer[1] !== 0x4b) {
    throw badRequest("That file doesn't look like a valid .docx document.", "invalid_file");
  }
  const mammoth = await import("mammoth");
  try {
    const result = await mammoth.convertToHtml(
      { buffer },
      { styleMap: ["u => u", "strike => s"] },
    );
    return result.value;
  } catch {
    throw badRequest("We couldn't read that .docx file. It may be corrupted.", "invalid_file");
  }
}

/** Convert an uploaded file into sanitized editor HTML. */
export async function convertFile(name: string, buffer: Buffer): Promise<ImportedFile> {
  if (buffer.length === 0) throw badRequest("The file is empty.", "empty_file");
  if (buffer.length > MAX_UPLOAD_BYTES) {
    throw new HttpError(413, "File is too large. The limit is 4 MB.", "file_too_large");
  }

  const kind = KIND_BY_EXT[extensionOf(name)];
  if (!kind) {
    throw new HttpError(415, `Unsupported file type. Supported: ${SUPPORTED_LABEL}.`, "unsupported_type");
  }

  let raw: string;
  if (kind === "docx") {
    raw = await docxToHtml(buffer);
  } else {
    const text = buffer.toString("utf8");
    if (text.includes("\u0000")) throw badRequest("That file appears to be binary, not text.", "invalid_file");
    raw = kind === "markdown" ? markdownToHtml(text) : textToHtml(text);
  }

  const html = sanitizeDocumentHtml(raw);
  if (!html) throw badRequest("No readable text was found in that file.", "empty_file");
  return { title: titleFromFilename(name), html };
}
