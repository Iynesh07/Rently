import Link from "next/link";
import { ClipboardList } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/ui-kit";
import { Pill } from "@/components/status-badge";
import { ModerateButtons } from "@/components/admin/controls";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatINR, UNIT_LABEL, type RentalUnit } from "@/lib/domain/pricing";
import { relativeTime } from "@/lib/format";
import { CONDITION_LABEL, type ProductCondition } from "@/lib/types";

export const metadata = { title: "Listing moderation" };

export default async function AdminListings({ searchParams }: PageProps<"/admin/listings">) {
  const sp = await searchParams;
  const status = typeof sp.status === "string" ? sp.status : "pending_review";
  const { data } = await createAdminClient()
    .from("products")
    .select(
      "id, name, status, condition, existing_damage, rental_price_paise, rental_unit, security_deposit_paise, estimated_value_paise, ai_assisted, updated_at, owner_id, categories(name), product_media(media_url, source_type, media_type), product_attributes(attribute_key, attribute_value, source, verification_status)",
    )
    .eq("status", status)
    .order("updated_at", { ascending: true })
    .limit(50);
  const rows = (data ?? []) as unknown as {
    id: string;
    name: string;
    status: string;
    condition: ProductCondition | null;
    existing_damage: string | null;
    rental_price_paise: number | null;
    rental_unit: RentalUnit;
    security_deposit_paise: number;
    estimated_value_paise: number | null;
    ai_assisted: boolean;
    updated_at: string;
    categories: { name: string } | null;
    product_media: { media_url: string; source_type: string; media_type: string }[];
    product_attributes: { attribute_key: string; attribute_value: unknown; source: string; verification_status: string }[];
  }[];

  return (
    <div>
      <PageHeader eyebrow="Admin" title="Listing moderation" description="Check that photos are real, details are plausible, AI-suggested fields were confirmed, and pricing and deposits are fair." />
      <div className="mt-6 flex flex-wrap gap-2 text-sm">
        {["pending_review", "published", "changes_requested", "rejected", "paused"].map((s) => (
          <Link key={s} href={`/admin/listings?status=${s}`} className={s === status ? "rounded-full bg-foreground px-3 py-1.5 text-background" : "rounded-full border border-border bg-card px-3 py-1.5"}>
            {s.replace("_", " ")}
          </Link>
        ))}
      </div>
      {rows.length === 0 ? (
        <EmptyState className="mt-8" icon={ClipboardList} title="Queue is empty" body="No listings in this state." />
      ) : (
        <ul className="mt-6 grid gap-4">
          {rows.map((p) => (
            <li key={p.id} className="rounded-[1.75rem] border border-border bg-card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <Link href={`/products/${p.id}`} className="font-semibold hover:underline" target="_blank">
                    {p.name}
                  </Link>
                  <p className="text-xs text-muted-foreground">
                    {p.categories?.name} - {p.condition ? CONDITION_LABEL[p.condition] : "no condition"} - updated {relativeTime(p.updated_at)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {p.ai_assisted ? <Pill tone="warning">AI-assisted</Pill> : null}
                  <Pill>{p.rental_price_paise ? `${formatINR(p.rental_price_paise)} / ${UNIT_LABEL[p.rental_unit]}` : "No price"}</Pill>
                  <Pill>Deposit {formatINR(p.security_deposit_paise)}</Pill>
                  {p.estimated_value_paise ? <Pill>Value {formatINR(p.estimated_value_paise)}</Pill> : null}
                </div>
              </div>
              <div className="scrollbar-none mt-4 flex gap-2 overflow-x-auto">
                {p.product_media.map((m) =>
                  m.media_type === "image" || m.media_type === "spin360_frame" ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img key={m.media_url} src={m.media_url} alt="" className="size-24 shrink-0 rounded-xl object-cover" title={m.source_type} />
                  ) : (
                    <video key={m.media_url} src={m.media_url} className="h-24 shrink-0 rounded-xl bg-foreground" controls />
                  ),
                )}
              </div>
              <div className="mt-4 grid gap-4 md:grid-cols-[1.3fr_1fr]">
                <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
                  {p.product_attributes
                    .filter((a) => a.attribute_value !== null)
                    .map((a) => (
                      <div key={a.attribute_key} className="flex justify-between gap-2 border-b border-border/60 py-1">
                        <dt className="text-muted-foreground">{a.attribute_key}</dt>
                        <dd className="text-right">
                          {Array.isArray(a.attribute_value) ? a.attribute_value.join(", ") : String(a.attribute_value)}
                          {a.verification_status === "ai_suggested" ? <span className="ml-1 text-warn">(AI, unconfirmed)</span> : a.source === "ai" ? <span className="ml-1 text-muted-foreground">(AI)</span> : null}
                        </dd>
                      </div>
                    ))}
                  {p.existing_damage ? <p className="col-span-2 pt-2 text-warn">Damage: {p.existing_damage}</p> : null}
                </dl>
                {p.status === "pending_review" ? <ModerateButtons productId={p.id} /> : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
