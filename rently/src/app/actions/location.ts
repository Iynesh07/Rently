"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { getLocalities, LOCATION_COOKIE, type LocationPref } from "@/lib/location";
import type { ActionResult } from "@/lib/action-result";

const COOKIE_OPTS = { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 180 };

async function save(pref: LocationPref) {
  (await cookies()).set(LOCATION_COOKIE, JSON.stringify(pref), COOKIE_OPTS);
  revalidatePath("/", "layout");
}

const ByLocality = z.object({
  localityId: z.string().uuid(),
  radiusKm: z.coerce.number().min(1).max(25),
  pincode: z.string().trim().regex(/^([1-9][0-9]{5})?$/, "Enter a 6-digit PIN code").optional(),
});

export async function setLocalityAction(input: z.input<typeof ByLocality>): Promise<ActionResult<{ label: string }>> {
  const parsed = ByLocality.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const localities = await getLocalities();
  let locality = localities.find((l) => l.id === parsed.data.localityId);
  if (parsed.data.pincode) {
    const byPin = localities.find((l) => l.pincodes.includes(parsed.data.pincode!));
    if (!byPin) return { ok: false, error: "That PIN code is outside the areas Rently serves today." };
    locality = byPin;
  }
  if (!locality) return { ok: false, error: "Unknown neighbourhood." };
  if (!locality.is_enabled) return { ok: false, error: `Rently is not live in ${locality.name} yet. Rently is currently available in selected Chennai neighbourhoods.` };
  await save({
    localityId: locality.id,
    lat: locality.lat,
    lng: locality.lng,
    radiusKm: parsed.data.radiusKm,
    pincode: parsed.data.pincode || null,
    source: parsed.data.pincode ? "pincode" : "locality",
  });
  return { ok: true, data: { label: locality.name } };
}

const ByDevice = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), radiusKm: z.number().min(1).max(25) });

export async function setDeviceLocationAction(input: z.input<typeof ByDevice>): Promise<ActionResult<{ label: string }>> {
  const parsed = ByDevice.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Could not read your location." };
  const { data } = await createAdminClient().rpc("locality_for_point", { p_lat: parsed.data.lat, p_lng: parsed.data.lng });
  const hit = (data as { id: string; name: string; is_enabled: boolean }[] | null)?.[0];
  if (!hit || !hit.is_enabled) {
    return { ok: false, error: "You appear to be outside Rently's service area. Rently is currently available in selected Chennai neighbourhoods." };
  }
  // The device position itself is only kept in the visitor's own cookie, never stored server-side.
  await save({ localityId: hit.id, lat: parsed.data.lat, lng: parsed.data.lng, radiusKm: parsed.data.radiusKm, pincode: null, source: "device" });
  return { ok: true, data: { label: hit.name } };
}
