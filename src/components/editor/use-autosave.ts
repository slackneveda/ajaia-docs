"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError } from "@/lib/client-api";
import type { DocumentDetail } from "@/lib/documents";

export type SaveStatus = "saved" | "dirty" | "saving" | "error" | "conflict";

const DEBOUNCE_MS = 800;
const RETRY_MS = 4000;

/**
 * Debounced autosave with optimistic concurrency.
 *  - Only one save request is in flight at a time; edits made meanwhile are
 *    coalesced into the next save.
 *  - Each save sends the version it is based on. A 409 means someone else saved
 *    first: we stop autosaving and surface a conflict instead of overwriting.
 *  - Network/server errors keep the pending content and retry.
 */
export function useAutosave(documentId: string, initialVersion: number) {
  const [status, setStatus] = useState<SaveStatus>("saved");
  const [error, setError] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  /** True once saving is permanently halted (conflict or lost access): the editor should become read-only. */
  const [locked, setLocked] = useState(false);

  const version = useRef(initialVersion);
  const pending = useRef<string | null>(null);
  const inFlight = useRef<Promise<void> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const halted = useRef(false); // conflict or permission loss: stop writing

  const flush = useCallback(async (): Promise<void> => {
    clearTimeout(timer.current);
    timer.current = undefined;
    while (inFlight.current) await inFlight.current;
    if (halted.current || pending.current === null) return;

    const content = pending.current;
    pending.current = null;
    setStatus("saving");

    const request = (async () => {
      try {
        const { document } = await api<{ document: DocumentDetail }>(`/api/documents/${documentId}`, {
          method: "PATCH",
          json: { content, baseVersion: version.current },
        });
        version.current = document.version;
        setSavedAt(new Date());
        setError(null);
        setStatus(pending.current === null ? "saved" : "dirty");
      } catch (err) {
        const e = err as ApiError;
        if (e.status === 409) {
          halted.current = true;
          setLocked(true);
          setStatus("conflict");
          return;
        }
        if (e.status === 403 || e.status === 404) {
          halted.current = true;
          setLocked(true);
          setError(e.status === 403 ? "Your access changed to view-only. Changes can't be saved." : "This document no longer exists or you lost access.");
          setStatus("error");
          return;
        }
        // Transient failure: put the content back (unless newer edits exist) and retry.
        if (pending.current === null) pending.current = content;
        setError(e.message);
        setStatus("error");
        timer.current = setTimeout(() => void flush(), RETRY_MS);
      }
    })();

    inFlight.current = request;
    await request;
    inFlight.current = null;

    if (pending.current !== null && !halted.current && !timer.current) {
      timer.current = setTimeout(() => void flush(), DEBOUNCE_MS);
    }
  }, [documentId]);

  const markDirty = useCallback(
    (content: string) => {
      if (halted.current) return;
      pending.current = content;
      setStatus((s) => (s === "saving" ? s : "dirty"));
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        timer.current = undefined;
        void flush();
      }, DEBOUNCE_MS);
    },
    [flush],
  );

  const hasUnsavedChanges = useCallback(() => pending.current !== null || inFlight.current !== null, []);

  // Warn before closing the tab with unsaved edits; flush when the tab is hidden or the editor unmounts.
  useEffect(() => {
    const beforeUnload = (e: BeforeUnloadEvent) => {
      if (hasUnsavedChanges() && !halted.current) {
        void flush();
        e.preventDefault();
      }
    };
    const onHide = () => document.visibilityState === "hidden" && void flush();
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("visibilitychange", onHide);
      void flush();
    };
  }, [flush, hasUnsavedChanges]);

  return { status, error, savedAt, locked, markDirty, flush };
}
