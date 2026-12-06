import Link from "next/link";
import { FilePlus2, PencilLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Container, EmptyState, PageHeader } from "@/components/ui-kit";
import { requireViewer } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { startListingAction } from "@/app/actions/listings";
import { relativeTime } from "@/lib/format";
import { WIZARD_STEPS } from "@/lib/domain/listing";

export const metadata = { title: "List an item" };

export default async function NewListingPage() {
  const viewer = await requireViewer("/listings/new");
  const { data: drafts } = await createAdminClient()
    .from("products")
    .select("id, name, wizard_step, updated_at, status")
    .eq("owner_id", viewer.id)
    .in("status", ["draft", "changes_requested"])
    .order("updated_at", { ascending: false })
    .limit(10);

  return (
    <Container className="max-w-4xl py-12">
      <PageHeader
        eyebrow="Earn from what you own"
        title="List an item"
        description="Twelve short steps. Upload real photos, let AI draft the details, confirm everything yourself, set your price and deposit. Drafts save as you go."
      />
      <form action={startListingAction} className="mt-8">
        <Button size="lg" type="submit">
          <FilePlus2 strokeWidth={1.75} /> Start a new listing
        </Button>
      </form>
      {viewer.accountStatus !== "active" ? <p className="mt-4 text-sm text-destructive">Your account is suspended, so you cannot create listings.</p> : null}

      <h2 className="mt-14 text-xl font-semibold">Continue a draft</h2>
      {drafts && drafts.length > 0 ? (
        <ul className="mt-4 divide-y divide-border rounded-[1.75rem] border border-border bg-card">
          {drafts.map((d) => (
            <li key={d.id} className="flex items-center justify-between gap-4 p-5">
              <div>
                <p className="font-medium">{d.name || "Untitled draft"}</p>
                <p className="text-sm text-muted-foreground">
                  {d.status === "changes_requested" ? "Changes requested - " : ""}Step {d.wizard_step} of {WIZARD_STEPS.length} - edited {relativeTime(d.updated_at)}
                </p>
              </div>
              <Button asChild variant="outline" size="sm">
                <Link href={`/listings/${d.id}/edit?step=${d.wizard_step}`}>
                  <PencilLine strokeWidth={1.75} /> Continue
                </Link>
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState className="mt-4" icon={PencilLine} title="No drafts" body="Listings you start but don't finish will wait for you here." />
      )}
    </Container>
  );
}
