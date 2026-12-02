import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db";
import { listDocuments } from "@/lib/documents";
import { getSessionUser } from "@/lib/session";
import { Dashboard } from "./dashboard";

export const metadata: Metadata = { title: "Documents" };
export const dynamic = "force-dynamic";

export default async function DocumentsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  const { owned, shared } = await listDocuments(await getDb(), user.id);
  return <Dashboard user={user} owned={owned} shared={shared} />;
}
