import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Logo } from "@/components/logo";
import { DEMO_USERS, demoPassword } from "@/lib/db/bootstrap";
import { getSessionUser } from "@/lib/session";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage() {
  if (await getSessionUser()) redirect("/documents");

  return (
    <main className="flex min-h-screen">
      <section className="hidden w-[44%] flex-col justify-between bg-gradient-to-br from-brand-700 via-brand-600 to-indigo-500 p-12 text-white lg:flex">
        <Logo inverted />
        <div className="max-w-md">
          <h1 className="text-4xl font-semibold leading-tight tracking-tight">Write, import and share documents with your team.</h1>
          <ul className="mt-8 space-y-3 text-[15px] text-brand-100">
            <li>• Rich-text editing with autosave</li>
            <li>• Import .txt, .md and .docx files</li>
            <li>• Share with teammates as editor or viewer</li>
          </ul>
        </div>
        <p className="text-sm text-brand-200">Ajaia Docs · internal productivity prototype</p>
      </section>

      <section className="flex flex-1 items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <div className="lg:hidden">
            <Logo />
          </div>
          <h2 className="mt-8 text-2xl font-semibold tracking-tight text-slate-900 lg:mt-0">Sign in</h2>
          <p className="mt-1.5 text-sm text-slate-500">Use one of the demo accounts below to explore sharing.</p>
          <LoginForm demoUsers={DEMO_USERS.map((u) => ({ ...u }))} demoPassword={demoPassword()} />
        </div>
      </section>
    </main>
  );
}
