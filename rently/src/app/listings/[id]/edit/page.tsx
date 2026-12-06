import { notFound } from "next/navigation";
import { Container } from "@/components/ui-kit";
import { ListingWizard } from "@/components/listing/wizard";
import { requireViewer } from "@/lib/auth";
import { loadOwnedListing, readinessFor } from "@/lib/services/listings";
import { buildShowcaseProps } from "@/lib/services/render";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCategories } from "@/lib/queries";
import { getLocalities } from "@/lib/location";
import { getSettings } from "@/lib/settings";
import { WIZARD_STEPS } from "@/lib/domain/listing";

export const metadata = { title: "Edit listing" };

export default async function EditListingPage({ params, searchParams }: PageProps<"/listings/[id]/edit">) {
  const { id } = await params;
  const sp = await searchParams;
  const viewer = await requireViewer(`/listings/${id}/edit`);
  let listing;
  try {
    listing = await loadOwnedListing(viewer, id);
  } catch {
    notFound();
  }
  if (listing.product.owner_id !== viewer.id) notFound();

  const step = Math.min(WIZARD_STEPS.length, Math.max(1, Number(sp.step) || listing.product.wizard_step || 1));
  const admin = createAdminClient();
  const [categories, localities, settings, issues, { data: addresses }, { data: blocks }, { data: jobs }, showcase] = await Promise.all([
    getCategories(false),
    getLocalities(),
    getSettings(),
    readinessFor(listing),
    admin.from("user_addresses").select("id, label, address_line, pincode, locality_id, is_default").eq("user_id", viewer.id).order("created_at"),
    admin.from("product_availability").select("id, start_at, end_at, availability_status, note").eq("product_id", id).order("start_at"),
    admin.from("render_jobs").select("id, template_id, status, progress, error, created_at, finished_at").eq("product_id", id).order("created_at", { ascending: false }).limit(6),
    buildShowcaseProps(id).catch(() => null),
  ]);

  return (
    <Container className="py-8 md:py-12">
      <ListingWizard
        step={step}
        listing={{
          product: listing.product,
          categorySlug: listing.category?.slug ?? null,
          categoryName: listing.category?.name ?? null,
          pricingUnits: listing.category?.pricing_units ?? ["day"],
          cleaningSupported: listing.category?.cleaning_supported ?? false,
          schema: listing.schema,
          media: listing.media,
          attributes: listing.attributes,
        }}
        categories={categories.map((c) => ({ id: c.id, name: c.name, slug: c.slug, icon: c.icon, description: c.description, isActive: c.is_active, regulatoryNotes: c.regulatory_notes }))}
        localities={localities.map((l) => ({ id: l.id, name: l.name, pincodes: l.pincodes, enabled: l.is_enabled }))}
        addresses={(addresses ?? []) as { id: string; label: string; address_line: string; pincode: string; locality_id: string; is_default: boolean }[]}
        blocks={(blocks ?? []) as { id: string; start_at: string; end_at: string; availability_status: string; note: string | null }[]}
        renderJobs={(jobs ?? []) as { id: string; template_id: string; status: string; progress: number; error: string | null; created_at: string }[]}
        showcase={showcase}
        issues={issues}
        fees={{ commissionPercent: settings.commissionPercent, serviceFeePercent: settings.serviceFeePercent, requireReview: settings.requireListingReview }}
      />
    </Container>
  );
}
