import { redirect } from "next/navigation";
import { ChatShell } from "@/components/chat/chat-shell";
import { AppShell } from "@/components/layout/app-shell";
import { getCurrentSession } from "@/lib/session";

export default async function ChatPage() {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/api/auth/feishu");
  }

  return (
    <AppShell
      active="chat"
      userName={session.name}
      eyebrow="Knowledge Feed"
      title="知识库问答"
      stats={[
        { label: "Access", value: "Feishu", live: true },
        { label: "Mode", value: "RAG + MiniMax" },
        { label: "Scope", value: "Current user only" }
      ]}
    >
      <ChatShell />
    </AppShell>
  );
}
