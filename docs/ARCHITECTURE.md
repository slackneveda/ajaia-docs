# Architecture note

## What I optimized for

The brief rewards **depth in a few areas** over breadth. I picked the parts that make a document tool trustworthy and put most of the time there:

1. **An editor that feels solid.** Formatting is real rich text, autosave never silently loses work, and the save state is always visible.
2. **Sharing logic that is correct.** Every rule lives in one server-side module and is covered by tests against a real Postgres.
3. **A deployable, $0, zero-setup build.** Reviewers can run it with `npm install && npm run dev`, with no database install, and deploy it on free tiers.

Real-time co-editing, comments and version history were scoped out on purpose (see below).

## System overview

```
Browser (React 19 + TipTap)                 Next.js server (Node runtime)                Postgres
┌────────────────────────────┐   fetch    ┌──────────────────────────────────┐        ┌───────────────┐
│ Dashboard  /documents      │──────────▶ │ Route handlers  /api/*           │        │ users         │
│ Editor     /documents/[id] │   JSON     │   validate (zod) → service call  │ Drizzle│ documents     │
│  - toolbar, autosave hook  │ ◀──────────│ lib/documents.ts  ← access rules │──────▶ │ document_     │
│  - share dialog            │            │ lib/importer.ts   ← file → HTML  │        │   shares      │
└────────────────────────────┘            │ lib/sanitize.ts   ← allow-list   │        └───────────────┘
        ▲ server components load the      │ lib/session.ts    ← signed cookie│     PGlite (local/tests)
        └─ initial data directly ─────────┴──────────────────────────────────┘     Neon (production)
```

- **Server components** (`app/documents/page.tsx`, `app/documents/[id]/page.tsx`) call the domain service directly for the first render, so there is no loading spinner and no extra round trip. **Client components** handle interaction and call the REST API.
- **Route handlers stay thin.** Each one authenticates, parses input with zod, calls `lib/documents.ts`, and maps errors to JSON with a shared `handle()` wrapper.

## Key decisions

| Decision | Why | Trade-off |
| --- | --- | --- |
| **Next.js full-stack (one deployable)** | Frontend and API in one repo, one deploy and one language. Vercel deploys it with no configuration. | Ties the app to Node/Next conventions. Fine at this scale. |
| **TipTap (ProseMirror)** | A proven document model, with keyboard shortcuts, undo history, lists and paste handling built in. Writing a contenteditable editor by hand would have used the whole timebox. | The editor route is about 150 KB gzipped (252 KB first load in total). |
| **Store sanitized HTML, not ProseMirror JSON** | Imports (.docx/.md/.txt) naturally produce HTML. HTML is portable for export and print, and it can be sanitized on the server with a strict allow-list that matches exactly what the editor can produce. | Less structured than JSON for future features like comments anchored to nodes. I would move to JSON (or Yjs) together with real-time work. |
| **Postgres everywhere: PGlite locally, Neon in prod** | The same SQL dialect and Drizzle schema in dev, tests and production, so there is no "works on SQLite, breaks on Postgres". PGlite needs no install. Tests run against real Postgres semantics (FKs, cascades, conditional `UPDATE … RETURNING`). | PGlite takes a few seconds to boot. Tests share one instance per file and truncate between tests. |
| **Self-bootstrapping schema** | Idempotent `CREATE TABLE IF NOT EXISTS` and the seed run on first connection, so a reviewer's deploy needs no migration step. | No migration history. A real product would switch to `drizzle-kit` migrations. |
| **Optimistic concurrency (`version` column)** | Without real-time sync, two people editing could silently overwrite each other. Each content save sends `baseVersion`, and the `UPDATE … WHERE version = $base` is atomic in a single statement (no transaction needed, which also suits Neon's HTTP driver). A stale save gets HTTP 409 and the UI shows a conflict banner with "copy my text" and "load latest". | Detects conflicts rather than merging them. Renames deliberately don't bump the version, so renaming never conflicts with typing. |
| **Roles: owner / editor / viewer** | Picked as the stretch goal because it deepens the core sharing feature instead of adding a new surface. Capabilities live in one table (`lib/permissions.ts`) and are checked in one place (`requireAccess`). | No per-section permissions and no link sharing. |
| **404 for no access, 403 for insufficient role** | Doesn't reveal that a private document exists. A viewer trying to edit gets a clear "view-only" message. | None. |
| **Mocked auth with seeded users** | The brief allows it, and it keeps the focus on the document product. Sessions are still built properly: HMAC-signed, httpOnly, SameSite=Lax cookies and scrypt password hashes. | No sign-up or password reset. Swapping in Auth.js or Clerk would only touch `lib/session.ts`. |
| **File import → new doc, or insert into the current doc** | Covers both product flows ("I have a Word doc, make it shareable" and "pull these notes into my draft") with one converter. Extension and magic-byte checks, a 4 MB limit (under Vercel's 4.5 MB body cap) and clear errors. | `.docx` images and tables are dropped. That is stated in the UI and the README. |

## Security and validation

- **Stored XSS:** documents are shared between users, so all HTML (from the editor and from imports) goes through `sanitize-html` on the server with a tag, attribute and style allow-list. Links are limited to `http`, `https` and `mailto`. This is covered by a test.
- **Access control:** enforced only on the server, in `requireAccess()`. The UI hides controls for convenience, but it is never what enforces access.
- **Input validation:** zod schemas cap title length and content size (1 MB), normalize emails, and require `baseVersion` when content is sent.
- **Uploads:** checks size from `Content-Length` and again after reading, plus an extension allow-list, a ZIP magic-byte check for `.docx`, and binary detection for text files.
- **Known gap:** `/api/users` lists every account so the share dialog can suggest people. That's fine for three seeded users, but a real organisation directory would need to be scoped.

## Deployment and verification

- **Hosting:** Vercel (Next.js) and Neon serverless Postgres, both on free tiers. `DATABASE_URL` and `SESSION_SECRET` are the only configuration. The schema and demo users are created on the first request.
- **Runtime parity:** `engines.node` is pinned to `22.x`, the same major version as local development. Server-only dependencies are checked to load under the production runtime. A `sanitize-html` release that loaded an ES-module-only dependency with `require()` crashed production while passing locally, so it is pinned to 2.17.
- **Verification layers:**
  - 16 unit tests against an in-memory Postgres
  - type check and production build
  - a 37-check HTTP smoke test (`scripts/e2e/api-smoke.sh`)
  - a 9-check headless-Chrome UI test (`scripts/e2e/ui-check.mjs`), which also fails on console errors or hydration warnings
  - a self-cleaning check against the live deployment

## What I deliberately did not build

- **Real-time co-editing (CRDT/Yjs, presence cursors).** This is the biggest-ticket item. Doing it properly needs a WebSocket or hosted sync service, which doesn't fit the timebox or a free serverless deployment. Conflict detection gives safety without the complexity.
- **Comments and suggestion mode, and version history.** Each is a new surface. I preferred finishing sharing and roles end to end.
- **Sign-up, password reset, email invitations to non-users.**
- **Tables and images in the editor.**

## What I would build next (with another 2–4 hours)

1. **Version history.** Snapshot content into a `document_versions` table on each save (throttled), with a side panel to preview and restore. The `version` column is already there.
2. **Presence indicators.** Poll every ~10 s (or use SSE) to show "Bob is viewing" and, on 409, offer a diff of the two versions.
3. **Attachments.** Keep the original uploaded file (Vercel Blob or S3) linked to the document.
4. **End-to-end tests in CI.** Port the scripted browser check to Playwright, add a two-browser share flow, and run it on every pull request.
5. **Migrations.** Move from bootstrap DDL to `drizzle-kit` migrations, and add rate limiting on login.
