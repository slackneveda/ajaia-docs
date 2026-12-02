/** Shared by the importer (server) and the upload UI (client). */
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // 4 MB (Vercel caps request bodies at 4.5 MB)
export const SUPPORTED_EXTENSIONS = [".txt", ".md", ".markdown", ".docx"] as const;
export const SUPPORTED_LABEL = ".txt, .md, .docx (max 4 MB)";
export const ACCEPT_ATTR = SUPPORTED_EXTENSIONS.join(",");
