"use client";

import { FilePlus2, FileText, LogOut as LeaveIcon, Search, Trash2, Upload, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, type DragEvent } from "react";
import { Logo } from "@/components/logo";
import { useToast } from "@/components/toast";
import { Avatar, Badge, Button, cn, Modal } from "@/components/ui";
import { UserMenu } from "@/components/user-menu";
import { api, uploadFile } from "@/lib/client-api";
import type { DocumentDetail, DocumentSummary } from "@/lib/documents";
import { relativeTime } from "@/lib/format";
import { ROLE_LABEL } from "@/lib/permissions";
import { ACCEPT_ATTR, MAX_UPLOAD_BYTES, SUPPORTED_EXTENSIONS, SUPPORTED_LABEL } from "@/lib/upload-rules";

type Tab = "all" | "owned" | "shared";
type User = { id: string; name: string; email: string };

export function Dashboard({ user, owned, shared }: { user: User; owned: DocumentSummary[]; shared: DocumentSummary[] }) {
  const router = useRouter();
  const toast = useToast();
  const fileInput = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState<Tab>("all");
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const [importing, setImporting] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [pendingRemoval, setPendingRemoval] = useState<DocumentSummary | null>(null);
  const [removing, setRemoving] = useState(false);

  const docs = useMemo(() => {
    const base =
      tab === "owned" ? owned : tab === "shared" ? shared : [...owned, ...shared].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const q = query.trim().toLowerCase();
    return q ? base.filter((d) => d.title.toLowerCase().includes(q) || d.owner.name.toLowerCase().includes(q)) : base;
  }, [tab, owned, shared, query]);

  async function createBlank() {
    setCreating(true);
    try {
      const { document } = await api<{ document: DocumentDetail }>("/api/documents", { method: "POST", json: {} });
      router.push(`/documents/${document.id}`);
    } catch (err) {
      toast((err as Error).message, "error");
      setCreating(false);
    }
  }

  async function importFile(file: File | undefined) {
    if (!file) return;
    const ext = file.name.slice(file.name.lastIndexOf(".")).toLowerCase();
    if (!(SUPPORTED_EXTENSIONS as readonly string[]).includes(ext)) {
      toast(`Unsupported file type. Supported: ${SUPPORTED_LABEL}.`, "error");
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      toast("File is too large. The limit is 4 MB.", "error");
      return;
    }
    setImporting(true);
    try {
      const { document } = await uploadFile<{ document: DocumentDetail }>("/api/documents/import", file);
      toast(`Imported “${document.title}”`);
      router.push(`/documents/${document.id}`);
    } catch (err) {
      toast((err as Error).message, "error");
      setImporting(false);
    } finally {
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragOver(false);
    void importFile(e.dataTransfer.files[0]);
  }

  async function confirmRemoval() {
    if (!pendingRemoval) return;
    const doc = pendingRemoval;
    setRemoving(true);
    try {
      if (doc.role === "owner") {
        await api(`/api/documents/${doc.id}`, { method: "DELETE" });
        toast(`Deleted “${doc.title}”`);
      } else {
        await api(`/api/documents/${doc.id}/shares/${user.id}`, { method: "DELETE" });
        toast(`Removed “${doc.title}” from your documents`);
      }
      setPendingRemoval(null);
      router.refresh();
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setRemoving(false);
    }
  }

  const tabs: Array<{ id: Tab; label: string; short: string; count: number }> = [
    { id: "all", label: "All documents", short: "All", count: owned.length + shared.length },
    { id: "owned", label: "Owned by me", short: "Owned", count: owned.length },
    { id: "shared", label: "Shared with me", short: "Shared", count: shared.length },
  ];

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-4 sm:px-6">
          <Logo />
          <div className="relative ml-auto hidden max-w-sm flex-1 md:block">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search documents"
              aria-label="Search documents"
              className="h-9 w-full rounded-lg border border-transparent bg-slate-100 pl-9 pr-3 text-sm outline-none transition focus:border-brand-200 focus:bg-white focus:ring-4 focus:ring-brand-50"
            />
          </div>
          <div className="ml-auto md:ml-0">
            <UserMenu user={user} />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <section aria-labelledby="start-heading">
          <h1 id="start-heading" className="text-xl font-semibold tracking-tight text-slate-900">
            Welcome back, {user.name.split(" ")[0]}
          </h1>
          <p className="mt-1 text-sm text-slate-500">Start something new or pick up where you left off.</p>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <button
              onClick={createBlank}
              disabled={creating}
              className="group flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-xs transition hover:border-brand-200 hover:shadow-md disabled:opacity-70"
            >
              <span className="flex size-12 items-center justify-center rounded-xl bg-brand-50 text-brand-600 transition group-hover:bg-brand-600 group-hover:text-white">
                <FilePlus2 className="size-6" />
              </span>
              <span>
                <span className="block font-medium text-slate-900">{creating ? "Creating…" : "Blank document"}</span>
                <span className="block text-sm text-slate-500">Start writing from scratch</span>
              </span>
            </button>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={onDrop}
              className={cn(
                "flex items-center gap-4 rounded-2xl border-2 border-dashed bg-white p-5 transition",
                dragOver ? "border-brand-500 bg-brand-50/60" : "border-slate-200",
              )}
            >
              <span className="flex size-12 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <Upload className="size-6" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium text-slate-900">{importing ? "Importing…" : "Import a file"}</span>
                <span className="block text-sm text-slate-500">Drop a file here or browse</span>
                <span className="mt-0.5 block text-xs text-slate-400">Supported: {SUPPORTED_LABEL}</span>
              </span>
              <Button size="sm" onClick={() => fileInput.current?.click()} loading={importing}>
                Browse
              </Button>
              <input
                ref={fileInput}
                type="file"
                accept={ACCEPT_ATTR}
                className="hidden"
                onChange={(e) => importFile(e.target.files?.[0])}
              />
            </div>
          </div>
        </section>

        <section className="mt-10" aria-label="Documents">
          <div className="relative mb-4 md:hidden">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search documents"
              aria-label="Search documents"
              className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none focus:border-brand-200 focus:ring-4 focus:ring-brand-50"
            />
          </div>
          <div className="overflow-x-auto border-b border-slate-200">
            <nav className="-mb-px flex gap-5 sm:gap-6" role="tablist">
              {tabs.map((t) => (
                <button
                  key={t.id}
                  role="tab"
                  aria-selected={tab === t.id}
                  onClick={() => setTab(t.id)}
                  className={cn(
                    "flex shrink-0 items-center gap-2 whitespace-nowrap border-b-2 pb-3 text-sm font-medium transition",
                    tab === t.id ? "border-brand-600 text-brand-700" : "border-transparent text-slate-500 hover:text-slate-800",
                  )}
                >
                  <span className="hidden sm:inline">{t.label}</span>
                  <span className="sm:hidden">{t.short}</span>
                  <span className={cn("rounded-full px-1.5 text-xs", tab === t.id ? "bg-brand-50 text-brand-700" : "bg-slate-100 text-slate-500")}>
                    {t.count}
                  </span>
                </button>
              ))}
            </nav>
          </div>

          {docs.length === 0 ? (
            <EmptyState tab={tab} searching={!!query.trim()} />
          ) : (
            <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
              <table className="w-full text-sm">
                <thead className="border-b border-slate-100 bg-slate-50/60 text-left text-xs font-medium uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-5 py-3 font-medium">Name</th>
                    <th className="hidden px-5 py-3 font-medium sm:table-cell">Owner</th>
                    <th className="hidden px-5 py-3 font-medium md:table-cell">Your access</th>
                    <th className="hidden px-5 py-3 font-medium sm:table-cell">Last modified</th>
                    <th className="w-12 px-3 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {docs.map((d) => (
                    <tr key={d.id} className="group cursor-pointer transition hover:bg-slate-50/80" onClick={() => router.push(`/documents/${d.id}`)}>
                      <td className="px-5 py-3.5">
                        <Link href={`/documents/${d.id}`} className="flex items-center gap-3" onClick={(e) => e.stopPropagation()}>
                          <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", d.role === "owner" ? "bg-brand-50 text-brand-600" : "bg-amber-50 text-amber-600")}>
                            {d.role === "owner" ? <FileText className="size-[18px]" /> : <Users className="size-[18px]" />}
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate font-medium text-slate-900 group-hover:text-brand-700">{d.title}</span>
                            {d.role !== "owner" && <span className="block text-xs text-slate-500 sm:hidden">Shared by {d.owner.name}</span>}
                          </span>
                        </Link>
                      </td>
                      <td className="hidden px-5 py-3.5 sm:table-cell">
                        <span className="flex items-center gap-2 text-slate-600">
                          <Avatar id={d.owner.id} name={d.owner.name} size={24} />
                          {d.role === "owner" ? "me" : d.owner.name}
                        </span>
                      </td>
                      <td className="hidden px-5 py-3.5 md:table-cell">
                        <Badge tone={d.role === "owner" ? "brand" : d.role === "editor" ? "green" : "neutral"}>{ROLE_LABEL[d.role]}</Badge>
                      </td>
                      <td className="hidden px-5 py-3.5 text-slate-500 sm:table-cell" suppressHydrationWarning>
                        {relativeTime(d.updatedAt)}
                      </td>
                      <td className="px-3 py-3.5 text-right">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setPendingRemoval(d);
                          }}
                          className="rounded-lg p-2 text-slate-400 opacity-100 transition hover:bg-red-50 hover:text-red-600 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100"
                          title={d.role === "owner" ? "Delete document" : "Remove from my documents"}
                          aria-label={d.role === "owner" ? `Delete ${d.title}` : `Remove ${d.title} from my documents`}
                        >
                          {d.role === "owner" ? <Trash2 className="size-4" /> : <LeaveIcon className="size-4" />}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>

      <Modal
        open={!!pendingRemoval}
        onClose={() => !removing && setPendingRemoval(null)}
        title={pendingRemoval?.role === "owner" ? "Delete document?" : "Remove shared document?"}
        width={440}
        description={
          pendingRemoval?.role === "owner"
            ? `“${pendingRemoval?.title}” will be permanently deleted for you and everyone it's shared with.`
            : `You'll lose access to “${pendingRemoval?.title}”. ${pendingRemoval?.owner.name} can share it with you again.`
        }
      >
        <div className="flex justify-end gap-2">
          <Button onClick={() => setPendingRemoval(null)} disabled={removing}>
            Cancel
          </Button>
          <Button variant="danger" onClick={confirmRemoval} loading={removing}>
            {pendingRemoval?.role === "owner" ? "Delete" : "Remove"}
          </Button>
        </div>
      </Modal>
    </div>
  );
}

function EmptyState({ tab, searching }: { tab: Tab; searching: boolean }) {
  const copy = searching
    ? { title: "No matching documents", body: "Try a different search term." }
    : tab === "shared"
      ? { title: "Nothing shared with you yet", body: "When a teammate shares a document with you, it will appear here." }
      : { title: "No documents yet", body: "Create a blank document or import a file to get started." };
  return (
    <div className="mt-4 rounded-2xl border border-dashed border-slate-200 bg-white px-6 py-16 text-center">
      <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
        {tab === "shared" ? <Users className="size-6" /> : <FileText className="size-6" />}
      </div>
      <h3 className="mt-4 font-medium text-slate-900">{copy.title}</h3>
      <p className="mt-1 text-sm text-slate-500">{copy.body}</p>
    </div>
  );
}
