// Spherical geometry on a mean-radius Earth. Angles in degrees unless a name says otherwise.

export const EARTH_KM = 6371.0088;
export const KM_PER_NM = 1.852;
export const FT_PER_M = 3.28084;

const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

export interface LatLon {
  lat: number;
  lon: number;
}

export function distanceKm(a: LatLon, b: LatLon): number {
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Initial bearing from a to b, 0..360. */
export function bearing(a: LatLon, b: LatLon): number {
  const φ1 = rad(a.lat);
  const φ2 = rad(b.lat);
  const Δλ = rad(b.lon - a.lon);
  const y = Math.sin(Δλ) * Math.cos(φ2);
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
  return (deg(Math.atan2(y, x)) + 360) % 360;
}

/** Point a fraction f (0..1) of the way along the great circle from a to b. */
export function interpolate(a: LatLon, b: LatLon, f: number): LatLon {
  const φ1 = rad(a.lat);
  const λ1 = rad(a.lon);
  const φ2 = rad(b.lat);
  const λ2 = rad(b.lon);
  const δ = distanceKm(a, b) / EARTH_KM;
  if (δ < 1e-9) return { ...a };
  const A = Math.sin((1 - f) * δ) / Math.sin(δ);
  const B = Math.sin(f * δ) / Math.sin(δ);
  const x = A * Math.cos(φ1) * Math.cos(λ1) + B * Math.cos(φ2) * Math.cos(λ2);
  const y = A * Math.cos(φ1) * Math.sin(λ1) + B * Math.cos(φ2) * Math.sin(λ2);
  const z = A * Math.sin(φ1) + B * Math.sin(φ2);
  return { lat: deg(Math.atan2(z, Math.hypot(x, y))), lon: deg(Math.atan2(y, x)) };
}

/** Destination from a start point, bearing and distance. */
export function destination(a: LatLon, bearingDeg: number, km: number): LatLon {
  const δ = km / EARTH_KM;
  const θ = rad(bearingDeg);
  const φ1 = rad(a.lat);
  const λ1 = rad(a.lon);
  const φ2 = Math.asin(Math.sin(φ1) * Math.cos(δ) + Math.cos(φ1) * Math.sin(δ) * Math.cos(θ));
  const λ2 = λ1 + Math.atan2(Math.sin(θ) * Math.sin(δ) * Math.cos(φ1), Math.cos(δ) - Math.sin(φ1) * Math.sin(φ2));
  return { lat: deg(φ2), lon: ((deg(λ2) + 540) % 360) - 180 };
}

/** Great-circle polyline with roughly one vertex every stepKm, as [lon, lat] pairs for maps. */
export function greatCircle(a: LatLon, b: LatLon, stepKm = 50): [number, number][] {
  const n = Math.max(2, Math.ceil(distanceKm(a, b) / stepKm));
  const out: [number, number][] = [];
  let prevLon: number | null = null;
  for (let i = 0; i <= n; i++) {
    const p = interpolate(a, b, i / n);
    let lon = p.lon;
    // Keep the line continuous across the antimeridian so maps draw it the short way.
    if (prevLon !== null) {
      while (lon - prevLon > 180) lon -= 360;
      while (lon - prevLon < -180) lon += 360;
    }
    out.push([lon, p.lat]);
    prevLon = lon;
  }
  return out;
}

/** Fraction along a→b of the point on the great circle closest to p (clamped 0..1). */
export function progressAlong(a: LatLon, b: LatLon, p: LatLon): number {
  const total = distanceKm(a, b);
  if (total < 1e-6) return 1;
  const d13 = distanceKm(a, p) / EARTH_KM;
  const θ13 = rad(bearing(a, p));
  const θ12 = rad(bearing(a, b));
  const xt = Math.asin(Math.sin(d13) * Math.sin(θ13 - θ12));
  const along = Math.acos(Math.max(-1, Math.min(1, Math.cos(d13) / Math.cos(xt)))) * EARTH_KM;
  const sign = Math.cos(θ13 - θ12) < 0 ? -1 : 1;
  return Math.max(0, Math.min(1, (sign * along) / total));
}

export function normalizeLon(lon: number): number {
  return ((((lon + 180) % 360) + 360) % 360) - 180;
}
