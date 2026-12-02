import { randomUUID } from "node:crypto";
import { and, desc, eq, sql, type SQL } from "drizzle-orm";
import { documentShares, documents, users, type DocumentRow, type ShareRole } from "./db/schema";
import type { DB } from "./db/types";
import { badRequest, conflict, forbidden, notFound } from "./errors";
import { can, type Capability, type Role } from "./permissions";
import { EMPTY_DOCUMENT_HTML, sanitizeDocumentHtml } from "./sanitize";

/**
 * Document domain service. Every function takes the acting user's id and
 * enforces access itself, so route handlers stay thin and the rules are
 * unit-testable against an in-memory database.
 */

export interface PersonRef {
  id: string;
  name: string;
  email: string;
}

export interface DocumentSummary {
  id: string;
  title: string;
  updatedAt: string;
  owner: PersonRef;
  role: Role;
}

export interface DocumentDetail extends DocumentSummary {
  content: string;
  version: number;
  createdAt: string;
}

export interface Collaborator extends PersonRef {
  role: Role;
}

export const DEFAULT_TITLE = "Untitled document";

const toIso = (d: Date | string) => (d instanceof Date ? d.toISOString() : new Date(d).toISOString());

async function loadAccess(db: DB, documentId: string, userId: string) {
  const [row] = await db
    .select({
      doc: documents,
      owner: { id: users.id, name: users.name, email: users.email },
      shareRole: documentShares.role,
    })
    .from(documents)
    .innerJoin(users, eq(users.id, documents.ownerId))
    .leftJoin(
      documentShares,
      and(eq(documentShares.documentId, documents.id), eq(documentShares.userId, userId)),
    )
    .where(eq(documents.id, documentId))
    .limit(1);

  if (!row) return null;
  const role: Role | null = row.doc.ownerId === userId ? "owner" : (row.shareRole ?? null);
  if (!role) return null;
  return { doc: row.doc, owner: row.owner, role };
}

/**
 * Resolve the caller's role on a document and assert a capability.
 * No access at all -> 404 (don't reveal that the document exists).
 * Some access but not enough -> 403.
 */
export async function requireAccess(db: DB, documentId: string, userId: string, capability: Capability) {
  const access = await loadAccess(db, documentId, userId);
  if (!access) throw notFound();
  if (!can(access.role, capability)) {
    throw forbidden(
      capability === "manage"
        ? "Only the owner can do that."
        : "You have view-only access to this document.",
    );
  }
  return access;
}

function toDetail(doc: DocumentRow, owner: PersonRef, role: Role): DocumentDetail {
  return {
    id: doc.id,
    title: doc.title,
    content: doc.content,
    version: doc.version,
    createdAt: toIso(doc.createdAt),
    updatedAt: toIso(doc.updatedAt),
    owner,
    role,
  };
}

export async function getDocument(db: DB, documentId: string, userId: string): Promise<DocumentDetail> {
  const { doc, owner, role } = await requireAccess(db, documentId, userId, "view");
  return toDetail(doc, owner, role);
}

export async function listDocuments(
  db: DB,
  userId: string,
): Promise<{ owned: DocumentSummary[]; shared: DocumentSummary[] }> {
  const ownerCols = { id: users.id, name: users.name, email: users.email };
  const docCols = { id: documents.id, title: documents.title, updatedAt: documents.updatedAt };

  const [ownedRows, sharedRows] = await Promise.all([
    db
      .select({ ...docCols, owner: ownerCols })
      .from(documents)
      .innerJoin(users, eq(users.id, documents.ownerId))
      .where(eq(documents.ownerId, userId))
      .orderBy(desc(documents.updatedAt)),
    db
      .select({ ...docCols, owner: ownerCols, role: documentShares.role })
      .from(documentShares)
      .innerJoin(documents, eq(documents.id, documentShares.documentId))
      .innerJoin(users, eq(users.id, documents.ownerId))
      .where(eq(documentShares.userId, userId))
      .orderBy(desc(documents.updatedAt)),
  ]);

  return {
    owned: ownedRows.map((r) => ({ ...r, updatedAt: toIso(r.updatedAt), role: "owner" as const })),
    shared: sharedRows.map((r) => ({ ...r, updatedAt: toIso(r.updatedAt) })),
  };
}

export async function createDocument(
  db: DB,
  userId: string,
  input: { title?: string; content?: string } = {},
): Promise<DocumentDetail> {
  const content = input.content ? sanitizeDocumentHtml(input.content) : "";
  const [doc] = await db
    .insert(documents)
    .values({
      id: randomUUID(),
      ownerId: userId,
      title: input.title?.trim() || DEFAULT_TITLE,
      content: content || EMPTY_DOCUMENT_HTML,
    })
    .returning();
  const [owner] = await db
    .select({ id: users.id, name: users.name, email: users.email })
    .from(users)
    .where(eq(users.id, userId));
  return toDetail(doc, owner, "owner");
}

/**
 * Rename and/or save content.
 * Content writes use optimistic concurrency: the client sends the version its
 * edits were based on and the UPDATE only applies if nobody saved in between.
 * Renames don't bump the version so they never conflict with someone typing.
 */
export async function updateDocument(
  db: DB,
  documentId: string,
  userId: string,
  input: { title?: string; content?: string; baseVersion?: number },
): Promise<DocumentDetail> {
  const { owner, role } = await requireAccess(db, documentId, userId, "edit");

  const patch: { title?: string; content?: string; version?: SQL; updatedAt: Date } = {
    updatedAt: new Date(),
  };
  if (input.title !== undefined) patch.title = input.title.trim();

  let where = eq(documents.id, documentId);
  if (input.content !== undefined) {
    if (input.baseVersion === undefined) throw badRequest("baseVersion is required when saving content.");
    patch.content = sanitizeDocumentHtml(input.content) || EMPTY_DOCUMENT_HTML;
    patch.version = sql`${documents.version} + 1`;
    where = and(where, eq(documents.version, input.baseVersion))!;
  }

  const [updated] = await db.update(documents).set(patch).where(where).returning();
  if (!updated) {
    throw conflict(
      "This document was changed by someone else since you opened it. Reload to get the latest version.",
      "version_conflict",
    );
  }
  return toDetail(updated, owner, role);
}

export async function deleteDocument(db: DB, documentId: string, userId: string): Promise<void> {
  await requireAccess(db, documentId, userId, "manage");
  await db.delete(documents).where(eq(documents.id, documentId));
}

export async function listCollaborators(db: DB, documentId: string, userId: string): Promise<Collaborator[]> {
  const { owner } = await requireAccess(db, documentId, userId, "view");
  const rows = await db
    .select({ id: users.id, name: users.name, email: users.email, role: documentShares.role })
    .from(documentShares)
    .innerJoin(users, eq(users.id, documentShares.userId))
    .where(eq(documentShares.documentId, documentId))
    .orderBy(documentShares.createdAt);
  return [{ ...owner, role: "owner" }, ...rows];
}

/** Grant (or change) access for the user with `email`. Owner only. */
export async function shareDocument(
  db: DB,
  documentId: string,
  actorId: string,
  email: string,
  role: ShareRole,
): Promise<Collaborator[]> {
  const { doc } = await requireAccess(db, documentId, actorId, "manage");
  const normalized = email.trim().toLowerCase();

  const [target] = await db.select().from(users).where(eq(users.email, normalized)).limit(1);
  if (!target) throw badRequest(`No user found with email ${normalized}.`, "user_not_found");
  if (target.id === doc.ownerId) throw badRequest("You already own this document.", "already_owner");

  await db
    .insert(documentShares)
    .values({ documentId, userId: target.id, role })
    .onConflictDoUpdate({ target: [documentShares.documentId, documentShares.userId], set: { role } });

  return listCollaborators(db, documentId, actorId);
}

/** Remove a collaborator. The owner can remove anyone; a collaborator can remove themselves. */
export async function removeShare(db: DB, documentId: string, actorId: string, targetUserId: string): Promise<void> {
  const access = await requireAccess(db, documentId, actorId, "view");
  if (actorId !== targetUserId && !can(access.role, "manage")) throw forbidden("Only the owner can remove people.");
  if (targetUserId === access.doc.ownerId) throw badRequest("The owner can't be removed.");
  await db
    .delete(documentShares)
    .where(and(eq(documentShares.documentId, documentId), eq(documentShares.userId, targetUserId)));
}

export async function listUsers(db: DB, excludeUserId: string): Promise<PersonRef[]> {
  const rows = await db
    .select({ id: users.id, name: users.name, email: users.email })
    .from(users)
    .orderBy(users.name);
  return rows.filter((u) => u.id !== excludeUserId);
}
