import {
  fetchKnowledgeDocument,
  listFolderTargets
} from "@agent/feishu-sdk";
import { uploadDocument } from "@agent/vectordb-client";
import { NextResponse } from "next/server";
import { requireCurrentSession } from "@/lib/session";

export async function POST(request: Request) {
  try {
    const session = await requireCurrentSession();
    const form = await request.formData();
    const token = String(form.get("token") ?? "");
    const kind = String(form.get("kind") ?? "doc");

    if (!token) {
      return NextResponse.json({ error: "Missing token." }, { status: 400 });
    }

    if (kind === "folder") {
      const targets = await listFolderTargets(token, session.accessToken);
      const syncable = targets.filter(
        (target) => target.kind === "doc" || target.kind === "sheet"
      );

      for (const target of syncable) {
        const document = await fetchKnowledgeDocument(target, session.accessToken);
        await uploadDocument(document);
      }

      return NextResponse.json({
        ok: true,
        folder: token,
        synced: syncable.length
      });
    }

    const document = await fetchKnowledgeDocument({
      kind: kind === "sheet" ? "sheet" : "doc",
      token
    }, session.accessToken);
    await uploadDocument(document);

    return NextResponse.json({
      ok: true,
      documentId: document.id,
      title: document.title
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown sync error.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
