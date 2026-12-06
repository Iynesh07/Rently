import { PageHeader } from "@/components/ui-kit";
import { Pill } from "@/components/status-badge";
import { CategoryEditor, NewCategoryForm } from "@/components/admin/controls";
import { createAdminClient } from "@/lib/supabase/admin";
import type { CategoryRow } from "@/lib/types";

export const metadata = { title: "Categories" };

export default async function AdminCategories() {
  const { data } = await createAdminClient().from("categories").select("*").order("display_order");
  const rows = (data ?? []) as CategoryRow[];
  return (
    <div>
      <PageHeader eyebrow="Admin" title="Categories and attribute schemas" description="Each category defines its own listing form. New categories start inactive. Changes apply without code or database migrations." />
      <div className="mt-6">
        <NewCategoryForm />
      </div>
      <div className="mt-8 grid gap-4">
        {rows.map((c) => (
          <details key={c.id} className="rounded-[1.5rem] border border-border bg-card p-5">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3">
              <span className="font-semibold">{c.name}</span>
              <span className="flex gap-1.5">
                {c.requires_admin_enablement ? <Pill tone="warning">regulated</Pill> : null}
                <Pill tone={c.is_active ? "success" : "neutral"}>{c.is_active ? "active" : "inactive"}</Pill>
              </span>
            </summary>
            <div className="mt-5">
              <CategoryEditor c={c} />
            </div>
          </details>
        ))}
      </div>
    </div>
  );
}
