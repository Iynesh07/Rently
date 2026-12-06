import Link from "next/link";
import { BellOff } from "lucide-react";
import { Container, EmptyState, PageHeader } from "@/components/ui-kit";
import { MarkAllRead } from "@/components/mark-all-read";
import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { relativeTime } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  await requireViewer("/notifications");
  const supabase = await createClient();
  const { data } = await supabase.from("notifications").select("*").order("created_at", { ascending: false }).limit(100);
  const rows = (data ?? []) as { id: string; title: string; body: string | null; link: string | null; read_at: string | null; created_at: string }[];
  return (
    <Container className="max-w-3xl py-10">
      <PageHeader eyebrow="Inbox" title="Notifications" actions={rows.some((r) => !r.read_at) ? <MarkAllRead /> : undefined} />
      {rows.length === 0 ? (
        <EmptyState className="mt-8" icon={BellOff} title="All quiet" body="Booking requests, payments, handover reminders and reviews will appear here." />
      ) : (
        <ul className="mt-8 divide-y divide-border rounded-[1.75rem] border border-border bg-card">
          {rows.map((n) => (
            <li key={n.id}>
              <Link href={n.link ?? "#"} className="flex gap-4 p-5 transition hover:bg-accent/60">
                <span className={cn("mt-2 size-2 shrink-0 rounded-full", n.read_at ? "bg-transparent" : "bg-brand")} />
                <span className="min-w-0 flex-1">
                  <span className={cn("block", !n.read_at && "font-semibold")}>{n.title}</span>
                  {n.body ? <span className="mt-0.5 block text-sm text-muted-foreground">{n.body}</span> : null}
                </span>
                <span className="shrink-0 text-xs text-muted-foreground">{relativeTime(n.created_at)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Container>
  );
}
