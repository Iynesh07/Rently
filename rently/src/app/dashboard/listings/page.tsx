import Link from "next/link";
import { Eye, PackagePlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Container, EmptyState, PageHeader } from "@/components/ui-kit";
import { Pill } from "@/components/status-badge";
import { ListingRowActions } from "@/components/listing/row-actions";
import { requireViewer } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatINR, UNIT_LABEL, type RentalUnit } from "@/lib/domain/pricing";
import { relativeTime } from "@/lib/format";

export const metadata = { title: "My listings" };

const TONE: Record<string, "neutral" | "success" | "warning" | "danger" | "progress"> = {
  draft: "neutral",
  pending_review: "warning",
  changes_requested: "warning",
  published: "success",
  paused: "neutral",
  rejected: "danger",
  archived: "neutral",
};

export default async function MyListingsPage() {
  const viewer = await requireViewer("/dashboard/listings");
  const { data } = await createAdminClient()
    .from("products")
    .select("id, name, status, rental_price_paise, rental_unit, view_count, updated_at, wizard_step, moderation_note, product_media(media_url, source_type, display_order)")
    .eq("owner_id", viewer.id)
    .neq("status", "archived")
    .order("updated_at", { ascending: false });
  const rows = (data ?? []) as {
    id: string;
    name: string;
    status: string;
    rental_price_paise: number | null;
    rental_unit: RentalUnit;
    view_count: number;
    updated_at: string;
    wizard_step: number;
    moderation_note: string | null;
    product_media: { media_url: string; source_type: string; display_order: number }[];
  }[];

  return (
    <Container className="py-10">
      <PageHeader
        eyebrow="Owner"
        title="My listings"
        actions={
          <Button asChild>
            <Link href="/listings/new">
              <PackagePlus strokeWidth={1.75} /> New listing
            </Link>
          </Button>
        }
      />
      {rows.length === 0 ? (
        <EmptyState className="mt-8" icon={PackagePlus} title="No listings yet" body="List a camera, a jacket or a drill you rarely use. It takes a few minutes with AI help." />
      ) : (
        <ul className="mt-8 grid gap-3">
          {rows.map((p) => {
            const cover = p.product_media.filter((m) => m.source_type === "original_photo").sort((a, b) => a.display_order - b.display_order)[0];
            return (
              <li key={p.id} className="grid grid-cols-[64px_1fr] items-center gap-4 rounded-[1.5rem] border border-border bg-card p-4 md:grid-cols-[64px_1fr_auto]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {cover ? <img src={cover.media_url} alt="" className="size-16 rounded-2xl object-cover" /> : <div className="size-16 rounded-2xl bg-muted" />}
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate font-medium">{p.name || "Untitled draft"}</span>
                    <Pill tone={TONE[p.status]}>{p.status.replace("_", " ")}</Pill>
                  </div>
                  <p className="mt-1 flex flex-wrap gap-x-3 text-xs text-muted-foreground tabular">
                    <span>{p.rental_price_paise ? `${formatINR(p.rental_price_paise)} / ${UNIT_LABEL[p.rental_unit]}` : "No price"}</span>
                    <span className="flex items-center gap-1">
                      <Eye className="size-3" /> {p.view_count} views
                    </span>
                    <span>Updated {relativeTime(p.updated_at)}</span>
                  </p>
                  {p.moderation_note && ["changes_requested", "rejected"].includes(p.status) ? <p className="mt-1 text-xs text-warn">Moderator: {p.moderation_note}</p> : null}
                </div>
                <div className="col-span-2 md:col-span-1">
                  <ListingRowActions id={p.id} status={p.status} step={p.wizard_step} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Container>
  );
}
