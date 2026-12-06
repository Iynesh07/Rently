"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LocateFixed, MapPin } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Slider } from "@/components/ui/slider";
import { setDeviceLocationAction, setLocalityAction } from "@/app/actions/location";
import { cn } from "@/lib/utils";

interface Props {
  current: { localityId: string; label: string; radiusKm: number; pincode: string | null };
  localities: { id: string; name: string; pincodes: string[]; enabled: boolean }[];
  hasEnabled: boolean;
}

export function LocationPicker({ current, localities, hasEnabled }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [localityId, setLocalityId] = useState(current.localityId);
  const [radius, setRadius] = useState(current.radiusKm);
  const [pincode, setPincode] = useState(current.pincode ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function apply() {
    setError(null);
    start(async () => {
      const res = await setLocalityAction({ localityId, radiusKm: radius, pincode: pincode.trim() || undefined });
      if (!res.ok) return setError(res.error);
      toast.success(`Showing rentals near ${res.data?.label}`);
      setOpen(false);
      router.refresh();
    });
  }

  function useDevice() {
    setError(null);
    if (!("geolocation" in navigator)) return setError("Your browser does not support location access.");
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        start(async () => {
          const res = await setDeviceLocationAction({ lat: pos.coords.latitude, lng: pos.coords.longitude, radiusKm: radius });
          if (!res.ok) return setError(res.error);
          toast.success(`Showing rentals near you (${res.data?.label})`);
          setOpen(false);
          router.refresh();
        }),
      () => setError("Location permission was denied. Choose a neighbourhood instead."),
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 },
    );
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button
          className="flex min-w-0 items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-sm transition hover:bg-accent active:scale-[0.98]"
          aria-label={`Search area: ${current.label}. Change`}
        >
          <MapPin className="size-4 shrink-0 text-brand" strokeWidth={1.75} />
          <span className="truncate font-medium">{current.label}</span>
          <span className="hidden text-muted-foreground sm:inline tabular">- {current.radiusKm} km</span>
        </button>
      </SheetTrigger>
      <SheetContent side="left" className="w-full gap-0 sm:max-w-md">
        <SheetHeader className="px-6 pt-6">
          <SheetTitle className="font-display text-2xl">Where are you renting?</SheetTitle>
          <SheetDescription>Rently is currently available in selected Chennai neighbourhoods. More areas open soon.</SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-6 px-6 py-6">
          <div className="grid gap-2">
            <Label>City</Label>
            <div className="rounded-xl border border-border bg-muted/60 px-3.5 py-2.5 text-sm">Chennai, Tamil Nadu</div>
          </div>
          <div className="grid gap-2">
            <Label>Neighbourhood</Label>
            <div className="grid grid-cols-2 gap-2">
              {localities.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  disabled={!l.enabled}
                  onClick={() => setLocalityId(l.id)}
                  className={cn(
                    "rounded-xl border px-3 py-2.5 text-left text-sm transition active:scale-[0.98]",
                    l.id === localityId ? "border-brand bg-brand-soft text-foreground" : "border-border bg-card hover:bg-accent",
                    !l.enabled && "cursor-not-allowed opacity-55",
                  )}
                >
                  <span className="block font-medium">{l.name}</span>
                  <span className="block text-xs text-muted-foreground">{l.enabled ? l.pincodes.join(", ") : "Coming soon"}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="pincode">PIN code (optional)</Label>
            <Input id="pincode" inputMode="numeric" maxLength={6} placeholder="600045" value={pincode} onChange={(e) => setPincode(e.target.value.replace(/\D/g, ""))} />
            <p className="text-xs text-muted-foreground">Narrows results to one PIN code inside a live neighbourhood.</p>
          </div>
          <div className="grid gap-3">
            <div className="flex items-center justify-between">
              <Label>Search radius</Label>
              <span className="text-sm font-medium tabular">{radius} km</span>
            </div>
            <Slider min={1} max={15} step={1} value={[radius]} onValueChange={(v) => setRadius(v[0])} aria-label="Search radius in kilometres" />
          </div>
          {error ? <p className="rounded-xl bg-warn-soft px-3.5 py-2.5 text-sm text-warn">{error}</p> : null}
          <div className="flex flex-col gap-2">
            <Button onClick={apply} disabled={pending || !hasEnabled}>
              {pending ? "Saving..." : "Show rentals here"}
            </Button>
            <Button variant="outline" onClick={useDevice} disabled={pending}>
              <LocateFixed strokeWidth={1.75} /> Use my current location
            </Button>
            <p className="text-center text-xs text-muted-foreground">Your precise location stays in your browser and is only used to sort by distance.</p>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
