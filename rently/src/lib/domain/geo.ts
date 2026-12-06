export interface LatLng {
  lat: number;
  lng: number;
}

const EARTH_RADIUS_KM = 6371.0088;

export function haversineKm(a: LatLng, b: LatLng): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

/** Matches products_derive_location(): snap to a ~550 m grid so public points never reveal a doorstep. */
export function approximate(point: LatLng, grid = 0.005): LatLng {
  const snap = (v: number) => Math.round(v / grid) * grid;
  return { lat: Number(snap(point.lat).toFixed(6)), lng: Number(snap(point.lng).toFixed(6)) };
}

export function formatDistance(km: number | null | undefined): string {
  if (km === null || km === undefined) return "Nearby";
  if (km < 1) return "Under 1 km";
  return `~${km.toFixed(km < 10 ? 1 : 0)} km`;
}

export function isValidPincode(pin: string): boolean {
  return /^[1-9][0-9]{5}$/.test(pin);
}
