# AI workflow note

## Tools used

- **Claude Code (Claude Opus 5.5) in VS Code** was the main pair-programmer. It scaffolded the project, wrote first drafts of modules, and ran the test, type-check and build loop in the terminal.
- **Package registry lookups (`npm view`)** checked current versions before pinning. I chose known-stable major versions (Next 15, TypeScript 5, Zod 3, Vitest 3) over the very latest majors, to avoid fighting brand-new breaking changes under a deadline.

## Where AI materially sped things up

- **Boilerplate across many surfaces:** route handlers, zod schemas, the Drizzle schema, the Tailwind UI components, the toolbar's ~20 buttons, and the share dialog. This is where most of the time was saved.
- **Test scaffolding:** the in-memory Postgres test harness and a table of access-control cases.
- **A dependency-free `.docx` fixture:** a ~60-line ZIP writer that generates a real Word file for the import test and for `samples/project-brief.docx`. This avoided committing opaque binaries or importing a transitive dependency.
- **Documentation drafts.** I then edited them for accuracy against the actual code.

## What I changed or rejected

| AI output / suggestion | What I did and why |
| --- | --- |
| Put the `cn()` class-name helper inside a `"use client"` UI module and imported it from a server component | **Fixed.** Next.js turns exports of client modules into client references, so calling it on the server would fail at runtime. I moved it to a plain `lib/cn.ts`. |
| Autosave hook used `clearTimeout(timer)` but never reset the ref | **Fixed in review.** A manual Ctrl+S save during a pending debounce would have stopped the follow-up save for text typed while the request was in flight. That is a silent data-loss bug, caught by reading the code rather than by testing. |
| 5 MB upload limit | **Changed to 4 MB.** Vercel rejects request bodies over 4.5 MB before the app sees them, so users would have seen a generic platform error instead of our message. |
| A fresh database for every test (`beforeEach`) | **Changed.** It timed out on a slower machine (PGlite boots in several seconds). Now there is one database per file with `TRUNCATE … CASCADE` between tests. The suite went from timing out to about 20 s. |
| Store editor content as ProseMirror JSON | **Rejected.** Imports produce HTML, and HTML can be sanitized with a strict allow-list on the server. Sanitization is the security property that matters most for shared documents. |
| Add real-time collaboration with Yjs | **Rejected for scope.** It needs a persistent WebSocket or a paid sync service, and doesn't fit a free serverless deploy. I added optimistic concurrency (a `version` column plus HTTP 409) so concurrent edits are detected instead of silently overwritten. |
| Return 403 for documents the user can't access | **Changed to 404** when the user has no access at all, so private document IDs can't be probed. 403 is kept for "you can view but not edit". |
| After a save conflict, the editor stayed editable | **Fixed.** I found this while reviewing a screenshot from the browser test. A user could keep typing into a document that can no longer save, so the editor now locks (and hides the toolbar) once saving is permanently halted. |
| Loose `Record<string, unknown>` type for the update patch | **Tightened** to an explicit type after the type checker flagged the `version + 1` SQL expression. |
| Installed the newest `sanitize-html` (2.18) | **Pinned to 2.17 and pinned Node 22.** It passed every local check but broke production: after sign-in, every page returned 500. Version 2.18 loads an ES-module-only parser with `require()`. That works on my Node 22.17 but throws `ERR_REQUIRE_ESM` on Vercel's older runtime. I diagnosed it in three steps: comparing working and failing routes, reading the build's file traces, and reproducing the crash locally with Node 20 module rules (`--no-experimental-require-module`). The lesson: a "latest version" suggestion must be checked against the runtime the code will actually run on, not only the dev machine. |

## How I verified correctness, UX and reliability

- **Automated tests (16, `npm test`)** run against a real Postgres engine (PGlite), not mocks. They cover the access-control matrix (owner/editor/viewer/stranger), conflict detection, XSS sanitization, the save → reopen round trip with formatting preserved, and file conversion including a real `.docx`.
- **`tsc --noEmit` and `next build`** must pass. They catch server/client boundary mistakes that unit tests miss.
- **HTTP smoke test against the production build (`scripts/e2e/api-smoke.sh`, 37 checks):**
  - login, create, save and rename
  - sharing, then signing in as the other user
  - a viewer's edit is blocked (403) and a stranger is blocked (404)
  - stale save → 409
  - `.docx`, `.md` and `.txt` import, and an unsupported type → 415
  - revoking access and logout
- **Scripted browser test (`scripts/e2e/ui-check.mjs`, 9 checks):** headless Chrome drives the real UI through the DevTools protocol:
  - sign in and use the owned/shared tabs
  - create a document with the button, rename it, and type with toolbar bold and a bullet list
  - wait for "Saved", reload, and assert the formatting persisted
  - the share dialog, viewer read-only mode, the conflict banner, and mobile layout with no horizontal overflow
  - fail on any console error or hydration warning

  It also produced the screenshots in `docs/screenshots/`.
- **Production check on the live Vercel + Neon deployment (20 checks):** sign-in for all three accounts; create, save and reopen with formatting; sanitization; 409 on a stale save; the editor/viewer/stranger permission matrix; and `.docx`/`.md` import with unsupported types rejected. The check deletes everything it creates, so reviewers start with clean demo accounts.
- **Manual two-browser walkthrough:** Alice in a normal window and Bob in a private window, checking:
  - the owned/shared tabs
  - role changes taking effect on reload
  - the conflict banner, by editing the same document in two tabs
  - keyboard shortcuts
  - print preview
  - mobile width
- **Reading the code critically:** I treated AI output as a draft from a fast junior collaborator. I read every diff that touches persistence, auth or access control before accepting it. The `cn()` server/client bug and the autosave data-loss bug were caught that way. The locked-editor gap and the production crash were caught by the browser and production checks. Each layer of verification caught something the others missed.
