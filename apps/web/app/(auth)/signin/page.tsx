import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/session";

export default async function SignInPage() {
  const session = await getCurrentSession();
  if (session) {
    redirect("/chat");
  }

  redirect("/api/auth/feishu");
}
