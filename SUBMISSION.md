# Submission: Ajaia Docs

**Live product:** https://ajaia-docs-eosin-eta.vercel.app
**Sign-in page:** https://ajaia-docs-eosin-eta.vercel.app/login
**Source repository:** https://github.com/slackneveda/ajaia-docs
**Submission folder (Google Drive):** https://drive.google.com/drive/folders/1FBQ8krLztqTRC4inbuXwZBIoOvqOX6gj?usp=drive_link
**Walkthrough video:** in [`https://drive.google.com/file/d/1LH2_ngLbBE9W8H02preHgayKyfZSTfLP/view?usp=drive_link`](VIDEO_URL.txt)

## Test accounts

All passwords are **`demo1234`**. The sign-in page also has one-click buttons.

| User | Email | Suggested use |
| --- | --- | --- |
| Alice Johnson | `alice@ajaia.dev` | Owner: create, import and share documents |
| Bob Martinez | `bob@ajaia.dev` | Collaborator: receives shared documents |
| Carol Nguyen | `carol@ajaia.dev` | Second collaborator, for testing viewer vs editor |

**Quick sharing test**

1. As Alice, create a document and click **Share**.
2. Add `bob@ajaia.dev` as *Can edit* and `carol@ajaia.dev` as *Can view*.
3. Open a private window and sign in as Bob. The document appears under **Shared with me**, and Bob can edit it.
4. Sign in as Carol. Her editor is read-only.

## What's included

| Item | Location |
| --- | --- |
| Source code | `src/` (app, components, lib), `tests/`, `scripts/` and config files at the root |
| README with local setup and run instructions | [`README.md`](README.md) |
| Architecture note | [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) and [`docs/ARCHITECTURE.pdf`](docs/ARCHITECTURE.pdf) |
| AI workflow note | [`docs/AI_WORKFLOW.md`](docs/AI_WORKFLOW.md) and [`docs/AI_WORKFLOW.pdf`](docs/AI_WORKFLOW.pdf) |
| This file | `SUBMISSION.md` |
| Walkthrough video URL | [`VIDEO_URL.txt`](VIDEO_URL.txt) |
| Automated tests (16) | `tests/documents.test.ts`, `tests/importer.test.ts` (run with `npm test`) |
| End-to-end verification scripts | `scripts/e2e/` (HTTP smoke test with 37 checks; headless-Chrome UI check with 9 checks) |
| Sample files for the import feature | `samples/project-brief.docx`, `samples/meeting-notes.md`, `samples/plain-notes.txt` |
| Screenshots | `docs/screenshots/` |

## Status

**Working end to end**

- **Documents:** create, rename, edit with rich text, autosave and Ctrl/⌘+S, reopen with formatting preserved, delete.
- **Rich text:** bold, italic, underline, strikethrough, headings H1–H3, bulleted and numbered lists, quotes, code blocks, links, alignment, undo/redo.
- **File upload** (`.txt`, `.md`, `.docx`, max 4 MB):
  - import as a new document, with drag-and-drop on the dashboard
  - insert a file's content into an existing document
- **Sharing:**
  - the owner grants *Can edit* or *Can view*, changes roles and removes access
  - collaborators can leave a document
  - owned and shared documents are shown separately
  - viewers get a read-only editor
- **Persistence:** Postgres (Neon in production, embedded PGlite locally).
- **Edit conflicts:** concurrent edits are detected through optimistic versioning. A conflict banner appears instead of silently overwriting the other person's work.
- **Stretch:** role-based permissions; export to Markdown; Print / Save as PDF.

**Intentionally not included**

- Real-time co-editing and live cursors
- Comments and suggestion mode
- Version history
- Sign-up and password reset
- Images and tables (in the editor and in `.docx` imports)

**Next, with another 2–4 hours**

1. Version history with restore.
2. Presence indicators ("Bob is viewing").
3. Keep original uploads as attachments.
4. Playwright end-to-end test of the two-user share flow.
5. Proper migrations, and rate limiting on login.

The reasoning for each is in `docs/ARCHITECTURE.md`.

## Run locally

```bash
npm install
npm run dev      # http://localhost:3000, no database setup needed
npm test
```
