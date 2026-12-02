import { z } from "zod";

export const MAX_TITLE_LENGTH = 200;
/** ~1 MB of HTML is far beyond any realistic doc in this product slice. */
export const MAX_CONTENT_BYTES = 1_000_000;

const title = z
  .string()
  .trim()
  .min(1, "Title can't be empty.")
  .max(MAX_TITLE_LENGTH, `Title must be ${MAX_TITLE_LENGTH} characters or fewer.`);

const content = z
  .string()
  .refine((s) => Buffer.byteLength(s, "utf8") <= MAX_CONTENT_BYTES, "Document is too large to save (1 MB limit).");

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
});

export const createDocumentSchema = z.object({
  title: title.optional(),
  content: content.optional(),
});

export const updateDocumentSchema = z
  .object({
    title: title.optional(),
    content: content.optional(),
    /** Required when content is sent: the version the client's edits are based on. */
    baseVersion: z.number().int().positive().optional(),
  })
  .refine((v) => v.title !== undefined || v.content !== undefined, "Nothing to update.")
  .refine((v) => v.content === undefined || v.baseVersion !== undefined, "baseVersion is required when saving content.");

export const shareRoleSchema = z.enum(["editor", "viewer"]);

export const createShareSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  role: shareRoleSchema.default("editor"),
});

export const updateShareSchema = z.object({ role: shareRoleSchema });
