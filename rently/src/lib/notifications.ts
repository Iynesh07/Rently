import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export interface Notice {
  userId: string;
  type: string;
  title: string;
  body?: string;
  link?: string;
  /** Also send outside the app (email / SMS) when channels are configured. */
  external?: boolean;
}

interface Channel {
  name: string;
  send(to: { userId: string; email?: string | null; phone?: string | null }, n: Notice): Promise<void>;
}

/** Development email channel: logs instead of sending. Replace with Resend/SES/SMTP in production. */
const consoleEmail: Channel = {
  name: "console-email",
  async send(to, n) {
    if (process.env.NODE_ENV !== "test") console.info(`[email:dev] to=${to.userId} subject="${n.title}"`);
  },
};

const resendEmail: Channel = {
  name: "resend",
  async send(to, n) {
    if (!to.email) return;
    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM ?? "Rently <no-reply@rently.in>",
        to: [to.email],
        subject: n.title,
        text: `${n.body ?? ""}\n\n${process.env.NEXT_PUBLIC_APP_URL ?? ""}${n.link ?? ""}`,
      }),
      signal: AbortSignal.timeout(10_000),
    });
  },
};

/** SMS / WhatsApp placeholder. Wire to an Indian DLT-registered provider (e.g. MSG91, Gupshup) later. */
const smsPlaceholder: Channel = {
  name: "sms-placeholder",
  async send() {},
};

const channels: Channel[] = [process.env.RESEND_API_KEY ? resendEmail : consoleEmail, smsPlaceholder];

export async function notify(n: Notice | Notice[]) {
  const list = Array.isArray(n) ? n : [n];
  if (list.length === 0) return;
  const admin = createAdminClient();
  const { error } = await admin.from("notifications").insert(
    list.map((x) => ({ user_id: x.userId, notification_type: x.type, title: x.title, body: x.body ?? null, link: x.link ?? null })),
  );
  if (error) console.error("[notify] insert failed", error.message);

  for (const x of list.filter((i) => i.external)) {
    const { data } = await admin.auth.admin.getUserById(x.userId);
    for (const ch of channels) {
      try {
        await ch.send({ userId: x.userId, email: data.user?.email, phone: data.user?.phone }, x);
      } catch (e) {
        console.error(`[notify] channel ${ch.name} failed`, (e as Error).message);
      }
    }
  }
}
