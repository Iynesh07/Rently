import { PageHeader } from "@/components/ui-kit";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatDateTime } from "@/lib/format";

export const metadata = { title: "Audit log" };

export default async function AdminAudit() {
  const admin = createAdminClient();
  const { data } = await admin.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(200);
  const rows = (data ?? []) as { id: number; actor_id: string | null; action: string; entity_type: string; entity_id: string | null; metadata: Record<string, unknown>; created_at: string }[];
  const actorIds = [...new Set(rows.map((r) => r.actor_id).filter(Boolean))] as string[];
  const { data: actors } = actorIds.length ? await admin.from("profiles").select("id, full_name").in("id", actorIds) : { data: [] };
  const names = new Map((actors ?? []).map((a: { id: string; full_name: string }) => [a.id, a.full_name]));
  return (
    <div>
      <PageHeader eyebrow="Admin" title="Audit log" description="Append-only record of moderation, verification, dispute and settings actions." />
      <div className="mt-8 overflow-x-auto rounded-[1.5rem] border border-border bg-card">
        <table className="w-full min-w-[720px] text-xs">
          <thead className="border-b border-border text-left text-muted-foreground">
            <tr>
              <th className="p-3 font-medium">When</th>
              <th className="p-3 font-medium">Actor</th>
              <th className="p-3 font-medium">Action</th>
              <th className="p-3 font-medium">Entity</th>
              <th className="p-3 font-medium">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border font-mono">
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="p-3 whitespace-nowrap">{formatDateTime(r.created_at)}</td>
                <td className="p-3">{r.actor_id ? (names.get(r.actor_id) ?? r.actor_id.slice(0, 8)) : "system"}</td>
                <td className="p-3">{r.action}</td>
                <td className="p-3">
                  {r.entity_type}:{r.entity_id?.slice(0, 8)}
                </td>
                <td className="max-w-xs truncate p-3 text-muted-foreground">{JSON.stringify(r.metadata)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
