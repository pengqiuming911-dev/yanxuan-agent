import { listFolderTargets } from "@agent/feishu-sdk";
import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/session";

interface FolderCheckResult {
  folder: string;
  ok: boolean;
  discovered?: number;
  error?: string;
}

async function checkVectorDb() {
  const baseUrl = process.env.VECTOR_DB_BASE_URL;
  if (!baseUrl) {
    return {
      configured: false,
      ok: false,
      error: "VECTOR_DB_BASE_URL is not configured."
    };
  }

  try {
    const response = await fetch(baseUrl, { method: "GET" });
    return {
      configured: true,
      ok: response.ok,
      status: response.status,
      statusText: response.statusText
    };
  } catch (error) {
    return {
      configured: true,
      ok: false,
      error: error instanceof Error ? error.message : String(error)
    };
  }
}

function loadFolderInputs() {
  return (process.env.SYNC_ROOT_FOLDERS ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

export async function GET() {
  try {
    const session = await getCurrentSession();
    const vectorDb = await checkVectorDb();

    if (!session) {
      return NextResponse.json({
        ok: false,
        session: {
          signedIn: false
        },
        vectorDb,
        folders: []
      });
    }

    const folders = await Promise.all(
      loadFolderInputs().map(async (folder): Promise<FolderCheckResult> => {
        try {
          const targets = await listFolderTargets(folder, session.accessToken);
          return {
            folder,
            ok: true,
            discovered: targets.length
          };
        } catch (error) {
          return {
            folder,
            ok: false,
            error: error instanceof Error ? error.message : String(error)
          };
        }
      })
    );

    return NextResponse.json({
      ok: true,
      session: {
        signedIn: true,
        userId: session.userId,
        name: session.name ?? null
      },
      vectorDb,
      folders
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown doctor error.";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
