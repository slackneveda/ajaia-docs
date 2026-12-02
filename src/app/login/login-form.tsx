"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Avatar, Button } from "@/components/ui";
import { api } from "@/lib/client-api";

interface DemoUser {
  id: string;
  name: string;
  email: string;
}

export function LoginForm({ demoUsers, demoPassword }: { demoUsers: DemoUser[]; demoPassword: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function signIn(e?: FormEvent, creds = { email, password }) {
    e?.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await api("/api/auth/login", { method: "POST", json: creds });
      router.replace("/documents");
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
      setLoading(false);
    }
  }

  return (
    <>
      <div className="mt-6 space-y-2">
        {demoUsers.map((u) => (
          <button
            key={u.id}
            type="button"
            disabled={loading}
            onClick={() => {
              setEmail(u.email);
              setPassword(demoPassword);
              void signIn(undefined, { email: u.email, password: demoPassword });
            }}
            className="flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-left transition hover:border-brand-200 hover:bg-brand-50/50 disabled:opacity-60"
          >
            <Avatar id={u.id} name={u.name} size={34} />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium text-slate-900">{u.name}</span>
              <span className="block truncate text-xs text-slate-500">{u.email}</span>
            </span>
            <span className="text-xs font-medium text-brand-600">Sign in →</span>
          </button>
        ))}
      </div>

      <div className="my-6 flex items-center gap-3 text-xs text-slate-400">
        <span className="h-px flex-1 bg-slate-200" /> or sign in manually <span className="h-px flex-1 bg-slate-200" />
      </div>

      <form onSubmit={signIn} className="space-y-4" noValidate>
        <label className="block">
          <span className="text-sm font-medium text-slate-700">Email</span>
          <input
            type="email"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
            placeholder="alice@ajaia.dev"
          />
        </label>
        <label className="block">
          <span className="text-sm font-medium text-slate-700">Password</span>
          <input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
            placeholder="demo1234"
          />
        </label>
        {error && (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}
        <Button type="submit" variant="primary" className="w-full" loading={loading}>
          Sign in
        </Button>
        <p className="text-center text-xs text-slate-400">All demo accounts use the password <code className="rounded bg-slate-100 px-1 py-0.5 text-slate-600">{demoPassword}</code></p>
      </form>
    </>
  );
}
