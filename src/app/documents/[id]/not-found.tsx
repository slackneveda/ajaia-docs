import { FileX2 } from "lucide-react";
import Link from "next/link";

export default function DocumentNotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="max-w-sm text-center">
        <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-slate-100 text-slate-400">
          <FileX2 className="size-7" />
        </div>
        <h1 className="mt-5 text-xl font-semibold text-slate-900">Document unavailable</h1>
        <p className="mt-2 text-sm text-slate-500">
          This document doesn&apos;t exist, was deleted, or hasn&apos;t been shared with you. Ask the owner to share it with your account.
        </p>
        <Link
          href="/documents"
          className="mt-6 inline-flex h-10 items-center rounded-lg bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-700"
        >
          Back to documents
        </Link>
      </div>
    </main>
  );
}
