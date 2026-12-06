import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import type { LocalityRow } from "@/lib/types";

export const LOCATION_COOKIE = "rently_loc";

export const LocationPrefSchema = z.object({
  localityId: z.string().uuid(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  radiusKm: z.number().min(1).max(25),
  pincode: z.string().regex(/^[1-9][0-9]{5}$/).nullable().optional(),
  source: z.enum(["locality", "device", "pincode"]).default("locality"),
});
export type LocationPref = z.infer<typeof LocationPrefSchema>;

export const getLocalities = cache(async (): Promise<LocalityRow[]> => {
  const { data } = await createAdminClient().rpc("list_localities");
  return (data ?? []) as LocalityRow[];
});

export async function getEnabledLocalities() {
  return (await getLocalities()).filter((l) => l.is_enabled);
}

/** The visitor's chosen search area (cookie), falling back to the first enabled launch locality. */
export const getLocationPref = cache(async (): Promise<{ pref: LocationPref; locality: LocalityRow | null; isDefault: boolean }> => {
  const localities = await getLocalities();
  const store = await cookies();
  const raw = store.get(LOCATION_COOKIE)?.value;
  if (raw) {
    try {
      const pref = LocationPrefSchema.parse(JSON.parse(raw));
      return { pref, locality: localities.find((l) => l.id === pref.localityId) ?? null, isDefault: false };
    } catch {
      // ignore malformed cookie
    }
  }
  const first = localities.find((l) => l.is_enabled) ?? localities[0];
  return {
    pref: {
      localityId: first?.id ?? "00000000-0000-0000-0000-000000000000",
      lat: first?.lat ?? 12.9249,
      lng: first?.lng ?? 80.1,
      radiusKm: 5,
      pincode: null,
      source: "locality",
    },
    locality: first ?? null,
    isDefault: true,
  };
});
