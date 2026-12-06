import { PageHeader } from "@/components/ui-kit";
import { Pill } from "@/components/status-badge";
import { AccountButtons } from "@/components/admin/controls";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatDate } from "@/lib/format";

export const metadata = { title: "Users" };

export default async function AdminUsers({ searchParams }: PageProps<"/admin/users">) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 60) : "";
  const filter = typeof sp.filter === "string" ? sp.filter : "";
  const admin = createAdminClient();
  let query = admin
    .from("profiles")
    .select("id, full_name, role, account_status, account_type, email_verified_at, phone_verified_at, identity_status, created_at, suspended_reason, businesses(business_name, verification_status)")
    .order("created_at", { ascending: false })
    .limit(100);
  if (q) query = query.ilike("full_name", `%${q.replace(/[%_]/g, "")}%`);
  if (filter === "identity") query = query.eq("identity_status", "pending");
  if (filter === "suspended") query = query.eq("account_status", "suspended");
  const { data } = await query;
  const rows = (data ?? []) as unknown as {
    id: string;
    full_name: string;
    role: string;
    account_status: string;
    email_verified_at: string | null;
    phone_verified_at: string | null;
    identity_status: string;
    created_at: string;
    suspended_reason: string | null;
    businesses: { business_name: string; verification_status: string } | null;
  }[];
  const { data: open } = await admin.from("reports").select("target_id").eq("target_type", "user").eq("status", "open");
  const reported = new Set((open ?? []).map((r: { target_id: string }) => r.target_id));

  return (
    <div>
      <PageHeader eyebrow="Admin" title="Users" description="Review verification, handle reports and suspend accounts. All actions are audit-logged and the user is told why." />
      <form className="mt-6 flex flex-wrap gap-2">
        <input name="q" defaultValue={q} placeholder="Search by name" className="h-10 rounded-full border border-input bg-card px-4 text-sm" />
        <select name="filter" defaultValue={filter} className="h-10 rounded-full border border-input bg-card px-4 text-sm">
          <option value="">All</option>
          <option value="identity">Identity pending</option>
          <option value="suspended">Suspended</option>
        </select>
        <button className="h-10 rounded-full bg-foreground px-4 text-sm text-background">Filter</button>
      </form>
      <div className="mt-6 overflow-x-auto rounded-[1.5rem] border border-border bg-card">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="border-b border-border text-left text-xs text-muted-foreground">
            <tr>
              <th className="p-3 font-medium">Member</th>
              <th className="p-3 font-medium">Verification</th>
              <th className="p-3 font-medium">Status</th>
              <th className="p-3 font-medium">Joined</th>
              <th className="p-3 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((u) => (
              <tr key={u.id}>
                <td className="p-3">
                  <a href={`/users/${u.id}`} className="font-medium hover:underline">
                    {u.full_name || "(no name)"}
                  </a>
                  <div className="mt-0.5 flex gap-1">
                    {u.role === "admin" ? <Pill tone="progress">admin</Pill> : null}
                    {u.businesses ? <Pill>{u.businesses.business_name}</Pill> : null}
                    {reported.has(u.id) ? <Pill tone="danger">reported</Pill> : null}
                  </div>
                </td>
                <td className="p-3">
                  <div className="flex flex-wrap gap-1">
                    <Pill tone={u.email_verified_at ? "success" : "neutral"}>email</Pill>
                    <Pill tone={u.phone_verified_at ? "success" : "neutral"}>mobile</Pill>
                    <Pill tone={u.identity_status === "verified" ? "success" : u.identity_status === "pending" ? "warning" : "neutral"}>id {u.identity_status}</Pill>
                  </div>
                </td>
                <td className="p-3">
                  <Pill tone={u.account_status === "active" ? "success" : "danger"}>{u.account_status}</Pill>
                  {u.suspended_reason ? <p className="mt-1 max-w-48 text-xs text-muted-foreground">{u.suspended_reason}</p> : null}
                </td>
                <td className="p-3 text-muted-foreground">{formatDate(u.created_at)}</td>
                <td className="p-3">
                  <AccountButtons userId={u.id} status={u.account_status} identity={u.identity_status} business={u.businesses?.verification_status ?? null} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
