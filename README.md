# Ajaia Docs

A lightweight collaborative document editor: create and format documents in the browser, import files, share them with teammates as **editors** or **viewers**, and pick up where you left off. All data is stored in Postgres.

**Live demo:** https://ajaia-docs-eosin-eta.vercel.app · **Source:** https://github.com/slackneveda/ajaia-docs · **Walkthrough video:** see [`VIDEO_URL.txt`](VIDEO_URL.txt)

---

## Demo accounts

All accounts are seeded automatically on first start. The password for every account is **`demo1234`**.

| Name          | Email             |
| ------------- | ----------------- |
| Alice Johnson | `alice@ajaia.dev` |
| Bob Martinez  | `bob@ajaia.dev`   |
| Carol Nguyen  | `carol@ajaia.dev` |

The sign-in page has one-click buttons for each account. To try sharing, sign in as Alice in one browser and as Bob in a private window.

## Features

| Area | What works |
| --- | --- |
| **Documents** | Create, rename (click the title), edit, delete (owner only), and reopen. The dashboard has tabs for *All*, *Owned by me* and *Shared with me*, plus search. |
| **Rich text** | Bold, italic, underline, strikethrough, Normal text / Heading 1–3, bulleted and numbered lists, quotes, code blocks, dividers, links, text alignment, undo/redo, and the usual keyboard shortcuts. |
| **Saving** | Autosaves 0.8 s after you stop typing, and **Ctrl/⌘+S** saves straight away. A status indicator shows Saving…, Saved or an error, and failed saves are retried. If a collaborator saved first, the save is rejected with a conflict banner instead of silently overwriting their work. |
| **File upload** | **Supported: `.txt`, `.md`, `.docx` (max 4 MB).** Uploading a file (with *Browse* or drag-and-drop on the dashboard) creates a new editable document. In the editor, *⋮ → Insert from file…* imports a file's content into the current document at the cursor. |
| **Sharing** | The owner shares by email with **Can edit** or **Can view** access, can change a person's role, and can remove access. Collaborators can leave a document. Owned and shared documents are clearly separated, with role badges in the dashboard and editor. Viewers get a read-only editor. |
| **Export** *(stretch)* | Download as Markdown, or Print / Save as PDF with a print stylesheet that prints only the page. |
| **Security basics** | HMAC-signed httpOnly session cookies and scrypt-hashed passwords. All document HTML is sanitized on the server with an allow-list (shared docs can't carry XSS). If you have no access to a document you get a 404, so its existence isn't revealed. Input is validated with zod. |

Sample files for trying the import are in [`samples/`](samples/).

## Screenshots

| Dashboard (owned vs shared) | Editor |
| --- | --- |
| ![Dashboard](docs/screenshots/02-dashboard.png) | ![Editor](docs/screenshots/04-editor.png) |
| **Sharing with roles** | **Viewer (read-only) mode** |
| ![Share dialog](docs/screenshots/05-share-dialog.png) | ![Viewer mode](docs/screenshots/07-viewer-mode.png) |
| **Edit-conflict protection** | **Mobile** |
| ![Conflict banner](docs/screenshots/09-conflict-banner.png) | <img src="docs/screenshots/08-mobile.png" width="260" alt="Mobile dashboard"> |

More screenshots are in [`docs/screenshots/`](docs/screenshots/).

## Tech stack

- **Next.js 15** (App Router, route handlers) with React 19 and TypeScript
- **TipTap 3** (ProseMirror) rich-text editor
- **Postgres** via **Drizzle ORM**:
  - **PGlite** (embedded Postgres compiled to WASM) for local development and tests, with no install or Docker needed
  - **Neon** serverless Postgres (free tier) in production
- **Tailwind CSS 4** and lucide icons
- **mammoth** (.docx → HTML), **marked** (Markdown → HTML), **sanitize-html**, **turndown** (HTML → Markdown export)
- **Vitest** for tests

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for the reasoning behind these choices.

## Run locally

Requirements: **Node.js 20.9+** (developed on Node 22).

```bash
npm install
npm run dev
```

Open http://localhost:3000 and sign in with a demo account. No database setup is needed: data is stored in `./.data/pglite` and survives restarts. To start fresh, stop the server and delete `.data/`.

Optional: copy `.env.example` to `.env.local` to point at a real Postgres database (`DATABASE_URL`) or to set `SESSION_SECRET`.

### Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server |
| `npm test` | Run the automated tests (Vitest; each test file uses an in-memory Postgres) |
| `npm run typecheck` | TypeScript type check |
| `npm run build && npm start` | Production build and server (requires `SESSION_SECRET`) |

## Tests

`npm test` runs 16 tests in two files:

- **`tests/documents.test.ts`** covers the domain service against a real (in-memory) Postgres:
  - the create → rename → save → reopen round trip, with formatting preserved
  - XSS sanitization
  - optimistic-concurrency conflict detection
  - owned/shared separation
  - viewer vs editor permissions
  - only the owner can share, delete or remove people
  - revoking access
  - 404 (not 403) for documents you have no access to
- **`tests/importer.test.ts`** covers `.txt`, `.md` and a real generated `.docx` conversion, and the rejection of unsupported, empty, oversized and disguised files.

### End-to-end checks (optional)

These scripts run against a live server. They were used to verify the production build.

```bash
npm run build && SESSION_SECRET=dev npm start            # in one terminal
BASE=http://localhost:3000 bash scripts/e2e/api-smoke.sh  # 37 HTTP checks: auth, CRUD, roles, imports, conflicts
read Q1 H < <(bash scripts/e2e/seed-demo.sh http://localhost:3000)
node scripts/e2e/ui-check.mjs http://localhost:3000 docs/screenshots $Q1 $H   # 9 headless-Chrome UI checks + screenshots
```

## Deploy (Vercel + Neon, both free)

1. **Create a database:** sign up at [neon.tech](https://neon.tech), create a project, and copy the **pooled connection string** (`postgresql://…`).
2. **Import the repo** at [vercel.com/new](https://vercel.com/new). Vercel detects Next.js automatically.
3. **Add environment variables** in Vercel (*Project → Settings → Environment Variables*):
   - `DATABASE_URL`: the Neon connection string
   - `SESSION_SECRET`: a long random string, for example from `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
4. **Deploy.** Tables and demo users are created automatically on the first request, so there is no migration step.

Without `DATABASE_URL`, the app falls back to PGlite in `/tmp`. That works, but data is lost whenever the serverless instance is recycled, so use Neon for a real deployment.

## Project structure

```
src/
  app/
    api/                  REST route handlers (thin: validate → call service → JSON)
    documents/            dashboard + editor pages (server components load data)
    login/                sign-in page with demo-account shortcuts
  components/
    editor/               TipTap editor, toolbar, autosave hook
    share-dialog.tsx      sharing UI
    ui.tsx, toast.tsx     small UI kit
  lib/
    documents.ts          domain service: all access-control rules live here
    importer.ts           file → sanitized HTML conversion
    sanitize.ts           server-side HTML allow-list
    session.ts            signed-cookie sessions
    db/                   Drizzle schema, connection (PGlite | Neon), bootstrap/seed
tests/                    Vitest suites + a tiny .docx fixture builder
scripts/e2e/              HTTP smoke test + headless-Chrome UI check (verification)
docs/                     architecture and AI-workflow notes
samples/                  example .txt / .md / .docx files for import
```

## Known limitations

- No real-time co-editing. Concurrent edits are detected (version conflict) rather than merged. See *What's next* in the architecture note.
- Users are seeded demo accounts; there is no sign-up or password reset.
- Import keeps text structure (headings, lists, bold/italic/underline, links). Images and tables in `.docx` files are dropped.
- Sharing only works with existing accounts (no email invites to new users).
