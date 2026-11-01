// Matching pilot reports and advisories to route samples, as EDR floors.
import type { Severity, TurbulenceObservation } from '../../shared/types.ts';
import { distanceKm, type LatLon } from '../../shared/geo.ts';

const OBS_EDR: Record<Severity, number> = { none: 0, light: 0.13, moderate: 0.28, severe: 0.5 };
// An advisory covers a large area; any one aircraft inside it meets less than the headline severity.
const ADVISORY_EDR: Record<Severity, number> = { none: 0, light: 0.1, moderate: 0.2, severe: 0.3 };

/** Ray-casting point-in-polygon on [lon, lat] rings, unwrapped around the point's longitude. */
export function insidePolygon(p: LatLon, ring: [number, number][]): boolean {
  const unwrap = (lon: number) => {
    let d = lon - p.lon;
    while (d > 180) d -= 360;
    while (d < -180) d += 360;
    return p.lon + d;
  };
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = unwrap(ring[i][0]);
    const yi = ring[i][1];
    const xj = unwrap(ring[j][0]);
    const yj = ring[j][1];
    if (yi > p.lat !== yj > p.lat && p.lon < ((xj - xi) * (p.lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export interface ObservationMatch {
  edr: number;
  text: string;
  source: TurbulenceObservation;
}

/** The strongest observation-based EDR floor at a sample, with the reason. */
export function observationFloor(
  sample: LatLon & { altitudeFt: number; eta: number },
  obs: TurbulenceObservation[],
): ObservationMatch | null {
  let best: ObservationMatch | null = null;
  for (const o of obs) {
    if (o.baseFt != null && o.topFt != null && (sample.altitudeFt < o.baseFt - 1000 || sample.altitudeFt > o.topFt + 1000)) continue;
    let edr = 0;
    let text = o.text;
    if (o.kind === 'pirep' && o.lat != null && o.lon != null) {
      const d = distanceKm(sample, { lat: o.lat, lon: o.lon });
      if (d > 185) continue; // 100 NM
      const age = o.ageMinutes ?? 60;
      if (age > 120) continue;
      // Reports fade with distance and age; turbulence patches move and decay.
      const w = (1 - d / 185) * (1 - age / 150);
      edr = OBS_EDR[o.severity] * Math.max(0, w);
      text = `Pilot report: ${o.text}, ${Math.round(age)} min ago, ${Math.round(d / 1.852)} NM from the route`;
    } else if (o.polygon) {
      const from = o.validFrom ? Date.parse(o.validFrom) : -Infinity;
      const to = o.validTo ? Date.parse(o.validTo) : Infinity;
      if (sample.eta < from - 30 * 60_000 || sample.eta > to + 30 * 60_000) continue;
      if (!insidePolygon(sample, o.polygon)) continue;
      edr = ADVISORY_EDR[o.severity];
      text = `${o.text}${o.baseFt != null && o.topFt != null ? ` (FL${Math.round(o.baseFt / 100)}–${Math.round(o.topFt / 100)})` : ''}`;
    }
    if (edr > 0 && (!best || edr > best.edr)) best = { edr, text, source: o };
  }
  return best;
}
