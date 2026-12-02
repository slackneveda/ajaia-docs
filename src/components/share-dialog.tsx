"use client";

import { Check, Link2, X } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { api } from "@/lib/client-api";
import type { Collaborator, PersonRef } from "@/lib/documents";
import { ROLE_LABEL } from "@/lib/permissions";
import { useToast } from "./toast";
import { Avatar, Badge, Button, Modal, Spinner } from "./ui";

interface Props {
  open: boolean;
  onClose: () => void;
  documentId: string;
  documentTitle: string;
  currentUserId: string;
  isOwner: boolean;
  collaborators: Collaborator[] | null;
  onCollaboratorsChange: (c: Collaborator[]) => void;
  onLeft: () => void;
}

export function ShareDialog({
  open,
  onClose,
  documentId,
  documentTitle,
  currentUserId,
  isOwner,
  collaborators,
  onCollaboratorsChange,
  onLeft,
}: Props) {
  const toast = useToast();
  const [people, setPeople] = useState<PersonRef[]>([]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"editor" | "viewer">("editor");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [busyUser, setBusyUser] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open || !isOwner) return;
    api<{ users: PersonRef[] }>("/api/users")
      .then((r) => setPeople(r.users))
      .catch(() => setPeople([]));
  }, [open, isOwner]);

  useEffect(() => {
    if (!open) {
      setEmail("");
      setError(null);
    }
  }, [open]);

  const sharedIds = new Set(collaborators?.map((c) => c.id));
  const suggestions = people.filter((p) => !sharedIds.has(p.id));

  async function grant(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!email.trim()) {
      setError("Enter the email of the person you want to share with.");
      return;
    }
    setSubmitting(true);
    try {
      const r = await api<{ collaborators: Collaborator[] }>(`/api/documents/${documentId}/shares`, {
        method: "POST",
        json: { email, role },
      });
      onCollaboratorsChange(r.collaborators);
      toast(`Shared with ${email.trim().toLowerCase()}`);
      setEmail("");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  async function changeRole(person: Collaborator, next: "editor" | "viewer") {
    setBusyUser(person.id);
    try {
      const r = await api<{ collaborators: Collaborator[] }>(`/api/documents/${documentId}/shares`, {
        method: "POST",
        json: { email: person.email, role: next },
      });
      onCollaboratorsChange(r.collaborators);
      toast(`${person.name} ${next === "editor" ? "can now edit" : "can now only view"}`);
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setBusyUser(null);
    }
  }

  async function remove(person: Collaborator) {
    setBusyUser(person.id);
    try {
      await api(`/api/documents/${documentId}/shares/${person.id}`, { method: "DELETE" });
      if (person.id === currentUserId) {
        onLeft();
        return;
      }
      onCollaboratorsChange((collaborators ?? []).filter((c) => c.id !== person.id));
      toast(`Removed ${person.name}`);
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setBusyUser(null);
    }
  }

  async function copyLink() {
    await navigator.clipboard.writeText(window.location.href).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Share “${documentTitle}”`}
      description={isOwner ? "Invite teammates by email and choose what they can do." : "Only the owner can change who has access."}
    >
      {isOwner && (
        <form onSubmit={grant} className="space-y-2" noValidate>
          <div className="flex gap-2">
            <input
              type="email"
              list="share-suggestions"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Add people by email"
              aria-label="Email address"
              className="h-10 min-w-0 flex-1 rounded-lg border border-slate-300 px-3 text-sm outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
            />
            <datalist id="share-suggestions">
              {suggestions.map((p) => (
                <option key={p.id} value={p.email}>
                  {p.name}
                </option>
              ))}
            </datalist>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as "editor" | "viewer")}
              aria-label="Access level"
              className="h-10 rounded-lg border border-slate-300 bg-white px-2 text-sm outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
            >
              <option value="editor">Can edit</option>
              <option value="viewer">Can view</option>
            </select>
            <Button type="submit" variant="primary" loading={submitting}>
              Share
            </Button>
          </div>
          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}
          {suggestions.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1 text-xs text-slate-500">
              Suggestions:
              {suggestions.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setEmail(p.email)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 py-0.5 pl-0.5 pr-2 text-slate-700 hover:border-brand-200 hover:bg-brand-50"
                >
                  <Avatar id={p.id} name={p.name} size={18} />
                  {p.name}
                </button>
              ))}
            </div>
          )}
        </form>
      )}

      <h3 className="mt-6 text-xs font-semibold uppercase tracking-wide text-slate-500">People with access</h3>
      {!collaborators ? (
        <div className="flex justify-center py-6">
          <Spinner className="text-slate-400" />
        </div>
      ) : (
        <ul className="mt-2 divide-y divide-slate-100">
          {collaborators.map((c) => (
            <li key={c.id} className="flex items-center gap-3 py-2.5">
              <Avatar id={c.id} name={c.name} size={34} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium text-slate-900">
                  {c.name} {c.id === currentUserId && <span className="font-normal text-slate-500">(you)</span>}
                </div>
                <div className="truncate text-xs text-slate-500">{c.email}</div>
              </div>
              {c.role === "owner" ? (
                <Badge tone="brand">Owner</Badge>
              ) : isOwner ? (
                <div className="flex items-center gap-1">
                  {busyUser === c.id && <Spinner className="text-slate-400" />}
                  <select
                    value={c.role}
                    disabled={busyUser === c.id}
                    onChange={(e) => changeRole(c, e.target.value as "editor" | "viewer")}
                    aria-label={`Access for ${c.name}`}
                    className="h-8 rounded-md border-0 bg-transparent px-1.5 text-[13px] text-slate-700 outline-none hover:bg-slate-100"
                  >
                    <option value="editor">Can edit</option>
                    <option value="viewer">Can view</option>
                  </select>
                  <button
                    onClick={() => remove(c)}
                    disabled={busyUser === c.id}
                    className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    aria-label={`Remove ${c.name}`}
                    title="Remove access"
                  >
                    <X className="size-4" />
                  </button>
                </div>
              ) : c.id === currentUserId ? (
                <div className="flex items-center gap-2">
                  <Badge tone={c.role === "editor" ? "green" : "neutral"}>{ROLE_LABEL[c.role]}</Badge>
                  <Button size="sm" variant="ghost" onClick={() => remove(c)} loading={busyUser === c.id}>
                    Leave
                  </Button>
                </div>
              ) : (
                <Badge tone={c.role === "editor" ? "green" : "neutral"}>{ROLE_LABEL[c.role]}</Badge>
              )}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
        <p className="text-xs text-slate-500">Only people listed above can open this link.</p>
        <Button size="sm" onClick={copyLink}>
          {copied ? <Check className="size-4 text-emerald-600" /> : <Link2 className="size-4" />}
          {copied ? "Copied" : "Copy link"}
        </Button>
      </div>
    </Modal>
  );
}
