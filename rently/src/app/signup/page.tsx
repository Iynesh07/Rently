import { redirect } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { SignupForm } from "@/components/auth-forms";
import { AuthShell } from "@/components/auth-shell";

export const metadata = { title: "Create account" };

export default async function SignupPage() {
  if (await getViewer()) redirect("/dashboard");
  return (
    <AuthShell title="Join your neighbourhood" subtitle="One account to rent nearby and earn from what you own.">
      <SignupForm />
    </AuthShell>
  );
}
