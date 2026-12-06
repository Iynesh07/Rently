import Link from "next/link";
import { Bell, Plus, Search } from "lucide-react";
import { getViewer } from "@/lib/auth";
import { getEnabledLocalities, getLocalities, getLocationPref } from "@/lib/location";
import { createClient } from "@/lib/supabase/server";
import { Button } from "@/components/ui/button";
import { LocationPicker } from "@/components/location-picker";
import { UserMenu } from "@/components/user-menu";
import { Logo } from "@/components/logo";

export async function SiteHeader() {
  const [viewer, { pref, locality }, enabled, all] = await Promise.all([getViewer(), getLocationPref(), getEnabledLocalities(), getLocalities()]);
  let unread = 0;
  if (viewer) {
    const supabase = await createClient();
    const { count } = await supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null);
    unread = count ?? 0;
  }

  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-background/85 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-[1400px] items-center gap-3 px-4 md:gap-6 md:px-8">
        <Logo />
        <LocationPicker
          current={{ localityId: pref.localityId, label: locality?.name ?? "Choose area", radiusKm: pref.radiusKm, pincode: pref.pincode ?? null }}
          localities={all.map((l) => ({ id: l.id, name: l.name, pincodes: l.pincodes, enabled: l.is_enabled }))}
          hasEnabled={enabled.length > 0}
        />
        <form action="/explore" className="relative hidden flex-1 md:block md:max-w-md">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" strokeWidth={1.75} />
          <input
            name="q"
            placeholder="Search cameras, jackets, drills..."
            aria-label="Search rentals"
            className="h-10 w-full rounded-full border border-input bg-card pr-4 pl-10 text-sm outline-none transition focus-visible:ring-[3px] focus-visible:ring-ring/40"
          />
        </form>
        <nav className="ml-auto flex items-center gap-1 md:gap-2">
          <Button asChild variant="ghost" size="sm" className="hidden md:inline-flex">
            <Link href="/explore">Explore</Link>
          </Button>
          <Button asChild variant="outline" size="sm" className="hidden sm:inline-flex">
            <Link href="/listings/new">
              <Plus strokeWidth={1.75} /> List an item
            </Link>
          </Button>
          {viewer ? (
            <>
              <Button asChild variant="ghost" size="icon-sm" className="relative" aria-label={`Notifications${unread ? ` (${unread} unread)` : ""}`}>
                <Link href="/notifications">
                  <Bell strokeWidth={1.75} />
                  {unread > 0 ? (
                    <span className="absolute -top-0.5 -right-0.5 flex size-4 items-center justify-center rounded-full bg-brand text-[10px] font-semibold text-brand-foreground tabular">
                      {unread > 9 ? "9+" : unread}
                    </span>
                  ) : null}
                </Link>
              </Button>
              <UserMenu name={viewer.fullName || viewer.email || "Account"} avatarUrl={viewer.avatarUrl} isAdmin={viewer.role === "admin"} userId={viewer.id} />
            </>
          ) : (
            <>
              <Button asChild variant="ghost" size="sm">
                <Link href="/login">Log in</Link>
              </Button>
              <Button asChild size="sm">
                <Link href="/signup">Sign up</Link>
              </Button>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
