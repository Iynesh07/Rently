import { Flag } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/ui-kit";
import { Pill } from "@/components/status-badge";
import { ReportButtons } from "@/components/admin/controls";
import { createAdminClient } from "@/lib/supabase/admin";
import { relativeTime } from "@/lib/format";

export const metadata = { title: "Reports" };

export default async function AdminReports() {
  const admin = createAdminClient();
  const { data } = await admin.from("reports").select("*").order("created_at", { ascending: false }).limit(100);
  const rows = (data ?? []) as { id: string; target_type: string; target_id: string; reason: string; details: string | null; status: string; created_at: string; resolution_note: string | null }[];
  const reviewIds = rows.filter((r) => r.target_type === "review").map((r) => r.target_id);
  const messageIds = rows.filter((r) => r.target_type === "message").map((r) => r.target_id);
  const [{ data: reviews }, { data: messages }] = await Promise.all([
    reviewIds.length ? admin.from("reviews").select("id, review_text, rating, is_hidden").in("id", reviewIds) : Promise.resolve({ data: [] }),
    messageIds.length ? admin.from("messages").select("id, content").in("id", messageIds) : Promise.resolve({ data: [] }),
  ]);
  const content = new Map<string, string>([
    ...((reviews ?? []) as { id: string; review_text: string | null; rating: number; is_hidden: boolean }[]).map((r) => [r.id, `${r.rating}/5 ${r.review_text ?? ""}${r.is_hidden ? " (hidden)" : ""}`] as [string, string]),
    ...((messages ?? []) as { id: string; content: string }[]).map((m) => [m.id, m.content] as [string, string]),
  ]);

  return (
    <div>
      <PageHeader eyebrow="Admin" title="Reports" description="Abusive, fraudulent or fake content reported by members." />
      {rows.length === 0 ? (
        <EmptyState className="mt-8" icon={Flag} title="No reports" body="Reported reviews, users, listings and messages show up here." />
      ) : (
        <ul className="mt-8 divide-y divide-border rounded-[1.5rem] border border-border bg-card">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-wrap items-start justify-between gap-3 p-4 text-sm">
              <div className="min-w-0 max-w-2xl">
                <div className="flex flex-wrap items-center gap-2">
                  <Pill>{r.target_type}</Pill>
                  <Pill tone="warning">{r.reason}</Pill>
                  <span className="text-xs text-muted-foreground">{relativeTime(r.created_at)}</span>
                </div>
                {content.get(r.target_id) ? <p className="mt-2 rounded-xl bg-muted px-3 py-2">{content.get(r.target_id)}</p> : <p className="mt-2 font-mono text-xs text-muted-foreground">{r.target_id}</p>}
                {r.details ? <p className="mt-1 text-muted-foreground">{r.details}</p> : null}
                {r.resolution_note ? <p className="mt-1 text-xs text-muted-foreground">Resolution: {r.resolution_note}</p> : null}
              </div>
              {r.status === "open" ? <ReportButtons reportId={r.id} canHide={["review", "product"].includes(r.target_type)} /> : <Pill tone="success">{r.status}</Pill>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
