import { generateChatAnswer } from "@agent/rag-engine";
import type { ChatRequest } from "@agent/shared-types";
import { NextResponse } from "next/server";
import { requireCurrentSession } from "@/lib/session";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as ChatRequest;
    const session = await requireCurrentSession();

    const answer = await generateChatAnswer({
      message: body.message,
      history: body.history ?? [],
      userAccessToken: session.accessToken
    });

    return NextResponse.json(answer);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown server error.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
