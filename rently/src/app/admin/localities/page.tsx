import { PageHeader } from "@/components/ui-kit";
import { LocalityForm } from "@/components/admin/controls";
import { getLocalities } from "@/lib/location";

export const metadata = { title: "Localities" };

export default async function AdminLocalities() {
  const localities = await getLocalities();
  return (
    <div>
      <PageHeader
        eyebrow="Admin"
        title="Service area"
        description="Enable neighbourhoods, their PIN codes and radius. Listings outside live neighbourhoods cannot be published, and visitors outside see the launch message. No code changes needed to expand."
      />
      <div className="mt-8 grid gap-3">
        {localities.map((l) => (
          <div key={l.id} className="rounded-[1.25rem] border border-border bg-card p-4">
            <LocalityForm initial={{ ...l, radius_km: Number(l.radius_km) }} />
          </div>
        ))}
        <div className="rounded-[1.25rem] border border-dashed border-border p-4">
          <p className="mb-3 text-sm font-medium">Add a neighbourhood</p>
          <LocalityForm />
        </div>
      </div>
    </div>
  );
}
