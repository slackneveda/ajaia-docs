import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  createDocument,
  deleteDocument,
  getDocument,
  listCollaborators,
  listDocuments,
  removeShare,
  shareDocument,
  updateDocument,
} from "@/lib/documents";
import type { DB } from "@/lib/db/types";
import { HttpError } from "@/lib/errors";
import { ALICE, BOB, CAROL, createTestDb, resetDocuments } from "./helpers";

let db: DB;
let close: () => Promise<void>;

// One in-memory Postgres per file (booting PGlite is the slow part); wipe documents between tests.
beforeAll(async () => {
  ({ db, close } = await createTestDb());
});
beforeEach(async () => {
  await resetDocuments(db);
});
afterAll(async () => {
  await close();
});

/** Assert a promise rejects with an HttpError of the given status. */
async function expectStatus(p: Promise<unknown>, status: number) {
  const err = await p.then(
    () => null,
    (e) => e,
  );
  expect(err, `expected HTTP ${status} error`).toBeInstanceOf(HttpError);
  expect((err as HttpError).status).toBe(status);
}

describe("document lifecycle", () => {
  it("creates, renames, saves, and reopens a document with formatting intact", async () => {
    const doc = await createDocument(db, ALICE);
    expect(doc.title).toBe("Untitled document");
    expect(doc.role).toBe("owner");
    expect(doc.version).toBe(1);

    await updateDocument(db, doc.id, ALICE, { title: "Q3 Planning" });
    const html = "<h1>Goals</h1><p><strong>Ship</strong> <em>fast</em> <u>safely</u></p><ul><li><p>One</p></li></ul>";
    const saved = await updateDocument(db, doc.id, ALICE, { content: html, baseVersion: 1 });
    expect(saved.version).toBe(2);

    const reopened = await getDocument(db, doc.id, ALICE);
    expect(reopened.title).toBe("Q3 Planning");
    expect(reopened.content).toBe(html);
  });

  it("strips dangerous HTML before it is stored", async () => {
    const doc = await createDocument(db, ALICE, {
      content: '<p onclick="steal()">Hi<script>alert(1)</script><img src=x onerror=alert(1)></p><a href="javascript:alert(1)">x</a>',
    });
    expect(doc.content).not.toMatch(/script|onclick|onerror|javascript:|<img/i);
    expect(doc.content).toContain("Hi");
  });

  it("rejects a stale save instead of silently overwriting newer content", async () => {
    const doc = await createDocument(db, ALICE);
    await shareDocument(db, doc.id, ALICE, "bob@ajaia.dev", "editor");

    // Both open version 1; Bob saves first.
    await updateDocument(db, doc.id, BOB, { content: "<p>Bob's edit</p>", baseVersion: 1 });
    await expectStatus(updateDocument(db, doc.id, ALICE, { content: "<p>Alice's edit</p>", baseVersion: 1 }), 409);

    expect((await getDocument(db, doc.id, ALICE)).content).toBe("<p>Bob's edit</p>");
  });

  it("does not let renames conflict with content saves", async () => {
    const doc = await createDocument(db, ALICE);
    await updateDocument(db, doc.id, ALICE, { title: "Renamed" });
    const saved = await updateDocument(db, doc.id, ALICE, { content: "<p>Still fine</p>", baseVersion: 1 });
    expect(saved.version).toBe(2);
    expect(saved.title).toBe("Renamed");
  });
});

describe("sharing and access control", () => {
  it("hides documents from users they were not shared with", async () => {
    const doc = await createDocument(db, ALICE, { title: "Private" });
    // 404 (not 403) so the existence of the document isn't leaked.
    await expectStatus(getDocument(db, doc.id, BOB), 404);
    expect((await listDocuments(db, BOB)).shared).toHaveLength(0);
  });

  it("separates owned and shared documents for each user", async () => {
    const doc = await createDocument(db, ALICE, { title: "Roadmap" });
    await shareDocument(db, doc.id, ALICE, "BOB@ajaia.dev", "viewer"); // email is case-insensitive

    const alice = await listDocuments(db, ALICE);
    const bob = await listDocuments(db, BOB);
    expect(alice.owned.map((d) => d.title)).toEqual(["Roadmap"]);
    expect(alice.shared).toHaveLength(0);
    expect(bob.owned).toHaveLength(0);
    expect(bob.shared).toMatchObject([{ title: "Roadmap", role: "viewer", owner: { id: ALICE } }]);
  });

  it("enforces viewer vs editor permissions", async () => {
    const doc = await createDocument(db, ALICE);
    await shareDocument(db, doc.id, ALICE, "bob@ajaia.dev", "viewer");
    await shareDocument(db, doc.id, ALICE, "carol@ajaia.dev", "editor");

    await expectStatus(updateDocument(db, doc.id, BOB, { title: "Hijacked" }), 403);
    await expect(updateDocument(db, doc.id, CAROL, { title: "Edited by Carol" })).resolves.toMatchObject({
      title: "Edited by Carol",
      role: "editor",
    });
  });

  it("only lets the owner share, and validates the target", async () => {
    const doc = await createDocument(db, ALICE);
    await shareDocument(db, doc.id, ALICE, "bob@ajaia.dev", "editor");

    await expectStatus(shareDocument(db, doc.id, BOB, "carol@ajaia.dev", "editor"), 403);
    await expectStatus(shareDocument(db, doc.id, ALICE, "nobody@ajaia.dev", "editor"), 400);
    await expectStatus(shareDocument(db, doc.id, ALICE, "alice@ajaia.dev", "editor"), 400);
  });

  it("updates the role when sharing with an existing collaborator", async () => {
    const doc = await createDocument(db, ALICE);
    await shareDocument(db, doc.id, ALICE, "bob@ajaia.dev", "viewer");
    const collaborators = await shareDocument(db, doc.id, ALICE, "bob@ajaia.dev", "editor");
    expect(collaborators.map((c) => [c.id, c.role])).toEqual([
      [ALICE, "owner"],
      [BOB, "editor"],
    ]);
  });

  it("revokes access when a share is removed", async () => {
    const doc = await createDocument(db, ALICE);
    await shareDocument(db, doc.id, ALICE, "bob@ajaia.dev", "editor");
    await shareDocument(db, doc.id, ALICE, "carol@ajaia.dev", "editor");

    await expectStatus(removeShare(db, doc.id, BOB, CAROL), 403); // editors can't remove others
    await removeShare(db, doc.id, BOB, BOB); // but can leave
    await removeShare(db, doc.id, ALICE, CAROL);

    await expectStatus(getDocument(db, doc.id, BOB), 404);
    await expectStatus(getDocument(db, doc.id, CAROL), 404);
    expect(await listCollaborators(db, doc.id, ALICE)).toHaveLength(1);
  });

  it("only lets the owner delete, and deletion removes shares", async () => {
    const doc = await createDocument(db, ALICE);
    await shareDocument(db, doc.id, ALICE, "bob@ajaia.dev", "editor");

    await expectStatus(deleteDocument(db, doc.id, BOB), 403);
    await deleteDocument(db, doc.id, ALICE);
    expect((await listDocuments(db, BOB)).shared).toHaveLength(0);
  });
});
