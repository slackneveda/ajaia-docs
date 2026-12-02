import { notFound, redirect } from "next/navigation";
import { DocumentEditor } from "@/components/editor/document-editor";
import { getDb } from "@/lib/db";
import { getDocument } from "@/lib/documents";
import { HttpError } from "@/lib/errors";
import { getSessionUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function DocumentPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  const { id } = await params;

  let doc;
  try {
    doc = await getDocument(await getDb(), id, user.id);
  } catch (err) {
    if (err instanceof HttpError && err.status === 404) notFound();
    throw err;
  }

  return <DocumentEditor key={doc.id} doc={doc} user={user} />;
}
