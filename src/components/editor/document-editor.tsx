"use client";

import TextAlign from "@tiptap/extension-text-align";
import { CharacterCount, Placeholder } from "@tiptap/extensions";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CloudOff,
  Copy,
  Download,
  Eye,
  FileUp,
  Loader2,
  LogOut,
  MoreVertical,
  Printer,
  Trash2,
  UserPlus,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ShareDialog } from "@/components/share-dialog";
import { useToast } from "@/components/toast";
import { Avatar, Badge, Button, cn, Modal } from "@/components/ui";
import { api, uploadFile } from "@/lib/client-api";
import type { Collaborator, DocumentDetail } from "@/lib/documents";
import { exportMarkdown } from "@/lib/export";
import { ROLE_LABEL } from "@/lib/permissions";
import { ACCEPT_ATTR, MAX_UPLOAD_BYTES, SUPPORTED_LABEL } from "@/lib/upload-rules";
import { Toolbar } from "./toolbar";
import { useAutosave, type SaveStatus } from "./use-autosave";

interface Props {
  doc: DocumentDetail;
  user: { id: string; name: string; email: string };
}

export function DocumentEditor({ doc, user }: Props) {
  const router = useRouter();
  const toast = useToast();
  const canEdit = doc.role !== "viewer";
  const isOwner = doc.role === "owner";

  const [title, setTitle] = useState(doc.title);
  const savedTitle = useRef(doc.title);
  const [collaborators, setCollaborators] = useState<Collaborator[] | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [inserting, setInserting] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const { status, error, savedAt, locked, markDirty, flush } = useAutosave(doc.id, doc.version);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        link: { openOnClick: !canEdit, autolink: true, defaultProtocol: "https" },
      }),
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      Placeholder.configure({ placeholder: canEdit ? "Start writing, or use the toolbar to add headings and lists…" : "" }),
      CharacterCount,
    ],
    content: doc.content,
    editable: canEdit,
    immediatelyRender: false,
    editorProps: { attributes: { "aria-label": "Document body", spellcheck: "true" } },
    onUpdate: ({ editor: e }) => markDirty(e.getHTML()),
  });

  // Once saving is permanently halted, stop accepting edits that could never be saved.
  useEffect(() => {
    if (locked) editor?.setEditable(false);
  }, [locked, editor]);

  // Load the people with access (avatars in the header + share dialog).
  useEffect(() => {
    api<{ collaborators: Collaborator[] }>(`/api/documents/${doc.id}/shares`)
      .then((r) => setCollaborators(r.collaborators))
      .catch(() => setCollaborators([]));
  }, [doc.id]);

  useEffect(() => {
    document.title = `${title || "Untitled"} · Ajaia Docs`;
  }, [title]);

  // Keyboard shortcuts: Ctrl/Cmd+S saves now, Ctrl/Cmd+K edits a link.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return;
      const key = e.key.toLowerCase();
      if (key === "s") {
        e.preventDefault();
        void flush();
      } else if (key === "k" && canEdit && editor?.isFocused) {
        e.preventDefault();
        setLinkOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [flush, canEdit, editor]);

  const goBack = useCallback(async () => {
    await flush();
    router.push("/documents");
    router.refresh();
  }, [flush, router]);

  async function commitTitle() {
    const next = title.trim();
    if (next === savedTitle.current) {
      setTitle(next);
      return;
    }
    if (!next) {
      setTitle(savedTitle.current);
      toast("Title can't be empty.", "error");
      return;
    }
    try {
      await api(`/api/documents/${doc.id}`, { method: "PATCH", json: { title: next } });
      savedTitle.current = next;
      setTitle(next);
    } catch (err) {
      setTitle(savedTitle.current);
      toast((err as Error).message, "error");
    }
  }

  async function insertFromFile(file: File | undefined) {
    if (!file || !editor) return;
    if (file.size > MAX_UPLOAD_BYTES) {
      toast("File is too large. The limit is 4 MB.", "error");
      return;
    }
    setInserting(true);
    try {
      const { html } = await uploadFile<{ html: string; title: string }>("/api/import/convert", file);
      editor.chain().focus().insertContent(html).run();
      toast(`Inserted content from ${file.name}`);
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setInserting(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  async function deleteDoc() {
    setDeleting(true);
    try {
      await api(`/api/documents/${doc.id}`, { method: "DELETE" });
      toast(`Deleted “${savedTitle.current}”`);
      router.push("/documents");
      router.refresh();
    } catch (err) {
      toast((err as Error).message, "error");
      setDeleting(false);
    }
  }

  const ownerLabel = isOwner ? "Owned by you" : `Shared by ${doc.owner.name}`;
  const others = (collaborators ?? []).filter((c) => c.id !== user.id);

  return (
    <div className="min-h-screen bg-[#f1f3f5]">
      <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="flex h-16 items-center gap-3 px-3 sm:px-5">
          <button
            onClick={goBack}
            className="flex size-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
            aria-label="Back to documents"
            title="Back to documents"
          >
            <ArrowLeft className="size-5" />
          </button>

          <div className="min-w-0 flex-1">
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onBlur={commitTitle}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
                if (e.key === "Escape") {
                  setTitle(savedTitle.current);
                  requestAnimationFrame(() => (e.target as HTMLInputElement).blur());
                }
              }}
              readOnly={!canEdit}
              maxLength={200}
              aria-label="Document title"
              className={cn(
                "-ml-1.5 w-full max-w-xl truncate rounded-md border border-transparent px-1.5 py-0.5 text-[17px] font-semibold text-slate-900 outline-none transition",
                canEdit && "hover:border-slate-200 focus:border-brand-500 focus:ring-4 focus:ring-brand-50",
              )}
            />
            <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
              <span className="truncate">{ownerLabel}</span>
              {!isOwner && <Badge tone={doc.role === "editor" ? "green" : "neutral"}>{ROLE_LABEL[doc.role]}</Badge>}
              <span className="text-slate-300">•</span>
              {canEdit ? <SaveIndicator status={status} error={error} savedAt={savedAt} /> : (
                <span className="flex items-center gap-1"><Eye className="size-3.5" /> View only</span>
              )}
            </div>
          </div>

          <div className="hidden items-center -space-x-1.5 sm:flex" aria-label="People with access">
            {others.slice(0, 4).map((c) => (
              <Avatar key={c.id} id={c.id} name={`${c.name} · ${ROLE_LABEL[c.role]}`} size={30} ring />
            ))}
            {others.length > 4 && (
              <span className="flex size-[30px] items-center justify-center rounded-full bg-slate-200 text-[11px] font-semibold text-slate-600 ring-2 ring-white">
                +{others.length - 4}
              </span>
            )}
          </div>

          <Button variant="primary" onClick={() => setShareOpen(true)} className="shrink-0">
            <UserPlus className="size-4" />
            <span className="hidden sm:inline">Share</span>
          </Button>

          <OverflowMenu>
            {(close) => (
              <>
                {canEdit && (
                  <MenuItem
                    icon={inserting ? <Loader2 className="size-4 animate-spin" /> : <FileUp className="size-4" />}
                    hint={SUPPORTED_LABEL}
                    onClick={() => {
                      close();
                      fileInput.current?.click();
                    }}
                  >
                    Insert from file…
                  </MenuItem>
                )}
                <MenuItem
                  icon={<Download className="size-4" />}
                  onClick={() => {
                    close();
                    if (editor) exportMarkdown(title, editor.getHTML());
                  }}
                >
                  Download as Markdown
                </MenuItem>
                <MenuItem
                  icon={<Printer className="size-4" />}
                  onClick={() => {
                    close();
                    window.print();
                  }}
                >
                  Print / Save as PDF
                </MenuItem>
                <div className="my-1 h-px bg-slate-100" />
                {isOwner ? (
                  <MenuItem
                    danger
                    icon={<Trash2 className="size-4" />}
                    onClick={() => {
                      close();
                      setConfirmDelete(true);
                    }}
                  >
                    Delete document
                  </MenuItem>
                ) : (
                  <MenuItem
                    icon={<LogOut className="size-4" />}
                    onClick={() => {
                      close();
                      setShareOpen(true);
                    }}
                  >
                    Leave document…
                  </MenuItem>
                )}
              </>
            )}
          </OverflowMenu>
          <input ref={fileInput} type="file" accept={ACCEPT_ATTR} className="hidden" onChange={(e) => insertFromFile(e.target.files?.[0])} />
        </div>

        {canEdit && editor && !locked && (
          <div className="overflow-x-auto border-t border-slate-100 bg-white px-3 py-1.5 sm:px-5">
            <div className="mx-auto flex w-max min-w-full justify-center">
              <Toolbar editor={editor} onLink={() => setLinkOpen(true)} />
            </div>
          </div>
        )}
      </header>

      {!canEdit && (
        <Banner tone="info" icon={<Eye className="size-4" />}>
          You have view-only access. Ask {doc.owner.name} for edit access if you need to make changes.
        </Banner>
      )}
      {status === "conflict" && (
        <Banner tone="danger" icon={<AlertTriangle className="size-4" />}>
          <span className="flex-1">
            Someone else saved changes to this document while you were editing. Your latest edits were not saved.
          </span>
          <span className="flex gap-2">
            <Button
              size="sm"
              onClick={() => {
                void navigator.clipboard.writeText(editor?.getText() ?? "");
                toast("Your text was copied to the clipboard");
              }}
            >
              <Copy className="size-3.5" /> Copy my text
            </Button>
            <Button size="sm" variant="primary" onClick={() => window.location.reload()}>
              Load latest version
            </Button>
          </span>
        </Banner>
      )}

      <main className="px-3 py-6 sm:px-6 sm:py-10">
        <article
          className="doc-editor print-page mx-auto min-h-[calc(100vh-12rem)] max-w-[816px] rounded-md bg-white px-6 py-10 shadow-paper ring-1 ring-slate-900/[0.04] sm:px-[72px] sm:py-16"
          onClick={() => canEdit && editor && !editor.isFocused && editor.commands.focus("end")}
        >
          {editor ? <EditorContent editor={editor} /> : <EditorSkeleton />}
        </article>
        {editor && <DocFooter editor={editor} />}
      </main>

      <ShareDialog
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        documentId={doc.id}
        documentTitle={title}
        currentUserId={user.id}
        isOwner={isOwner}
        collaborators={collaborators}
        onCollaboratorsChange={setCollaborators}
        onLeft={() => {
          toast(`You left “${title}”`);
          router.push("/documents");
          router.refresh();
        }}
      />

      {editor && <LinkDialog open={linkOpen} onClose={() => setLinkOpen(false)} editor={editor} />}

      <Modal
        open={confirmDelete}
        onClose={() => !deleting && setConfirmDelete(false)}
        title="Delete document?"
        width={440}
        description={`“${title}” will be permanently deleted for you and everyone it's shared with.`}
      >
        <div className="flex justify-end gap-2">
          <Button onClick={() => setConfirmDelete(false)} disabled={deleting}>
            Cancel
          </Button>
          <Button variant="danger" onClick={deleteDoc} loading={deleting}>
            Delete
          </Button>
        </div>
      </Modal>
    </div>
  );
}

function SaveIndicator({ status, error, savedAt }: { status: SaveStatus; error: string | null; savedAt: Date | null }) {
  switch (status) {
    case "saving":
      return (
        <span className="flex items-center gap-1">
          <Loader2 className="size-3.5 animate-spin" /> Saving…
        </span>
      );
    case "dirty":
      return <span>Unsaved changes</span>;
    case "error":
      return (
        <span className="flex items-center gap-1 text-red-600" title={error ?? undefined}>
          <CloudOff className="size-3.5" /> {error?.includes("view-only") || error?.includes("no longer") ? error : "Couldn't save · retrying"}
        </span>
      );
    case "conflict":
      return (
        <span className="flex items-center gap-1 text-red-600">
          <AlertTriangle className="size-3.5" /> Not saved · edit conflict
        </span>
      );
    default:
      return (
        <span className="flex items-center gap-1" title={savedAt ? `Saved at ${savedAt.toLocaleTimeString()}` : undefined}>
          <Check className="size-3.5 text-emerald-600" /> {savedAt ? "Saved" : "All changes saved"}
        </span>
      );
  }
}

function DocFooter({ editor }: { editor: Editor }) {
  const shortcutHint = typeof navigator !== "undefined" && /Mac/.test(navigator.platform) ? "⌘S to save now" : "Ctrl+S to save now";
  const counts = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      words: e.storage.characterCount.words(),
      chars: e.storage.characterCount.characters(),
    }),
  });
  return (
    <p className="no-print mx-auto mt-4 flex max-w-[816px] justify-between px-1 text-xs text-slate-400">
      <span>
        {counts.words.toLocaleString()} {counts.words === 1 ? "word" : "words"} · {counts.chars.toLocaleString()} characters
      </span>
      <span>Autosaves as you type · {shortcutHint}</span>
    </p>
  );
}

function Banner({ tone, icon, children }: { tone: "info" | "danger"; icon: ReactNode; children: ReactNode }) {
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={cn(
        "no-print flex flex-wrap items-center gap-3 border-b px-4 py-2.5 text-sm sm:px-6",
        tone === "danger" ? "border-red-200 bg-red-50 text-red-800" : "border-sky-100 bg-sky-50 text-sky-800",
      )}
    >
      {icon}
      {children}
    </div>
  );
}

function OverflowMenu({ children }: { children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex size-9 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
        aria-label="More actions"
        aria-expanded={open}
        aria-haspopup="menu"
      >
        <MoreVertical className="size-5" />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-11 z-40 w-64 rounded-xl border border-slate-200 bg-white p-1 shadow-xl">
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

function MenuItem({
  icon,
  children,
  hint,
  onClick,
  danger,
}: {
  icon: ReactNode;
  children: ReactNode;
  hint?: string;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button
      role="menuitem"
      onClick={onClick}
      className={cn(
        "flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition",
        danger ? "text-red-600 hover:bg-red-50" : "text-slate-700 hover:bg-slate-50",
      )}
    >
      <span className="mt-0.5 text-current opacity-80">{icon}</span>
      <span>
        {children}
        {hint && <span className="block text-xs text-slate-400">{hint}</span>}
      </span>
    </button>
  );
}

function normalizeUrl(raw: string): string | null {
  const v = raw.trim();
  if (!v) return "";
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(v) ? v : `https://${v}`;
  try {
    const u = new URL(withScheme);
    return ["http:", "https:", "mailto:"].includes(u.protocol) ? u.toString() : null;
  } catch {
    return null;
  }
}

function LinkDialog({ open, onClose, editor }: { open: boolean; onClose: () => void; editor: Editor }) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setUrl((editor.getAttributes("link").href as string | undefined) ?? "");
      setError(null);
    }
  }, [open, editor]);

  function apply() {
    const href = normalizeUrl(url);
    if (href === null) {
      setError("Enter a valid http(s) or mailto link.");
      return;
    }
    const chain = editor.chain().focus().extendMarkRange("link");
    if (href === "") chain.unsetLink().run();
    else if (editor.state.selection.empty && !editor.isActive("link")) {
      editor.chain().focus().insertContent({ type: "text", text: url.trim(), marks: [{ type: "link", attrs: { href } }] }).run();
    } else chain.setLink({ href }).run();
    onClose();
  }

  return (
    <Modal open={open} onClose={onClose} title="Insert link" width={440}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          apply();
        }}
        className="space-y-3"
      >
        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://example.com"
          aria-label="Link URL"
          className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
        />
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex justify-between">
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              editor.chain().focus().extendMarkRange("link").unsetLink().run();
              onClose();
            }}
          >
            Remove link
          </Button>
          <div className="flex gap-2">
            <Button type="button" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Apply
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}

function EditorSkeleton() {
  return (
    <div className="animate-pulse space-y-4" aria-hidden>
      <div className="h-7 w-2/3 rounded bg-slate-100" />
      <div className="h-4 w-full rounded bg-slate-100" />
      <div className="h-4 w-11/12 rounded bg-slate-100" />
      <div className="h-4 w-4/5 rounded bg-slate-100" />
    </div>
  );
}
