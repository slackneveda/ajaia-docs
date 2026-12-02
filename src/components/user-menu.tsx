"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/client-api";
import { Avatar } from "./ui";

export function UserMenu({ user }: { user: { id: string; name: string; email: string } }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function signOut() {
    setBusy(true);
    await api("/api/auth/logout", { method: "POST" }).catch(() => {});
    router.replace("/login");
    router.refresh();
  }

  return (
    <div className="flex items-center gap-3">
      <div className="hidden text-right sm:block">
        <div className="text-[13px] font-medium leading-tight text-slate-900">{user.name}</div>
        <div className="text-xs leading-tight text-slate-500">{user.email}</div>
      </div>
      <Avatar id={user.id} name={user.name} size={32} />
      <button
        onClick={signOut}
        disabled={busy}
        className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
        title="Sign out"
        aria-label="Sign out"
      >
        <LogOut className="size-4" />
      </button>
    </div>
  );
}
