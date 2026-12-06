import "server-only";
import type { LatLng } from "@/lib/domain/geo";

export interface GeocodeResult extends LatLng {
  label: string;
  pincode?: string;
}

export interface MapsProvider {
  readonly name: string;
  readonly isConfigured: boolean;
  geocode(address: string): Promise<GeocodeResult | null>;
}

class NoopMapsProvider implements MapsProvider {
  readonly name = "none";
  readonly isConfigured = false;
  async geocode(): Promise<GeocodeResult | null> {
    return null;
  }
}

class GoogleMapsProvider implements MapsProvider {
  readonly name = "google";
  readonly isConfigured = true;
  constructor(private readonly key: string) {}
  async geocode(address: string): Promise<GeocodeResult | null> {
    const url = new URL("https://maps.googleapis.com/maps/api/geocode/json");
    url.searchParams.set("address", address);
    url.searchParams.set("region", "in");
    url.searchParams.set("key", this.key);
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return null;
    const body = (await res.json()) as {
      results?: { formatted_address: string; geometry: { location: LatLng }; address_components: { types: string[]; long_name: string }[] }[];
    };
    const r = body.results?.[0];
    if (!r) return null;
    return {
      lat: r.geometry.location.lat,
      lng: r.geometry.location.lng,
      label: r.formatted_address,
      pincode: r.address_components.find((c) => c.types.includes("postal_code"))?.long_name,
    };
  }
}

class MapplsProvider implements MapsProvider {
  readonly name = "mappls";
  readonly isConfigured = true;
  constructor(private readonly token: string) {}
  async geocode(address: string): Promise<GeocodeResult | null> {
    const url = new URL("https://atlas.mappls.com/api/places/geocode");
    url.searchParams.set("address", address);
    const res = await fetch(url, { headers: { Authorization: `Bearer ${this.token}` }, signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return null;
    const body = (await res.json()) as { copResults?: { latitude?: number; longitude?: number; formattedAddress?: string; pincode?: string } };
    const r = body.copResults;
    if (!r?.latitude || !r.longitude) return null;
    return { lat: r.latitude, lng: r.longitude, label: r.formattedAddress ?? address, pincode: r.pincode };
  }
}

let cached: MapsProvider | null = null;

export function getMapsProvider(): MapsProvider {
  if (cached) return cached;
  const name = process.env.MAPS_PROVIDER ?? "none";
  if (name === "google" && process.env.GOOGLE_MAPS_API_KEY) cached = new GoogleMapsProvider(process.env.GOOGLE_MAPS_API_KEY);
  else if (name === "mappls" && process.env.MAPPLS_ACCESS_TOKEN) cached = new MapplsProvider(process.env.MAPPLS_ACCESS_TOKEN);
  else cached = new NoopMapsProvider();
  return cached;
}
