// GeoJSON builders and paint for the flight map. Severity colours come from Lucent tokens, read at
// runtime so they follow the theme.
import { greatCircle, type LatLon } from '@shared/geo';
import type { FlightSummary, Severity, TrailPoint, TurbulenceForecast } from '@shared/types';
import { fmtDuration } from '../lib/format';

export const SEVERITY_TOKEN: Record<Severity, string> = {
  none: '--teal',
  light: '--yellow',
  moderate: '--orange',
  severe: '--red',
};

export const SEVERITY_LABEL: Record<Severity, string> = { none: 'Smooth', light: 'Light', moderate: 'Moderate', severe: 'Severe' };

export function token(name: string, el: Element = document.documentElement): string {
  return getComputedStyle(el).getPropertyValue(name).trim() || '#888';
}

type Line = GeoJSON.Feature<GeoJSON.LineString>;
type Pt = GeoJSON.Feature<GeoJSON.Point>;
const fc = <T extends GeoJSON.Feature>(features: T[]): GeoJSON.FeatureCollection => ({ type: 'FeatureCollection', features });

export const plannedRoute = (f: FlightSummary) =>
  fc<Line>([{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: greatCircle(f.departure.airport, f.arrival.airport, 40) } }]);

/** Flown path: the polled trail, led in by a great circle from the departure airport. */
export function flownRoute(f: FlightSummary, trail: TrailPoint[], current: LatLon | null) {
  if (!current) return fc<Line>([]);
  const first = trail[0] ?? current;
  const lead = greatCircle(f.departure.airport, first, 40);
  const coords = [...lead, ...trail.map((p) => [p.lon, p.lat] as [number, number]), [current.lon, current.lat] as [number, number]];
  // Unwrap longitudes so the line doesn't streak across the antimeridian.
  for (let i = 1; i < coords.length; i++) {
    while (coords[i][0] - coords[i - 1][0] > 180) coords[i][0] -= 360;
    while (coords[i][0] - coords[i - 1][0] < -180) coords[i][0] += 360;
  }
  return fc<Line>([{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: coords } }]);
}

/** Remaining route split at the forecast samples, each piece tagged with its severity. */
export function turbulenceRoute(f: FlightSummary, t: TurbulenceForecast | undefined, from: LatLon | null) {
  if (!t?.segments.length) return fc<Line>([]);
  const segs = t.segments;
  const pts: LatLon[] = segs.map((s) => ({ lat: s.lat, lon: s.lon }));
  if (from) pts[0] = from;
  pts[pts.length - 1] = f.arrival.airport;
  const features: Line[] = [];
  for (let i = 0; i < segs.length - 1; i++) {
    // Colour each half-step by the nearer sample.
    const mid = { lat: (pts[i].lat + pts[i + 1].lat) / 2, lon: (pts[i].lon + pts[i + 1].lon) / 2 };
    features.push(
      { type: 'Feature', properties: { severity: segs[i].severity }, geometry: { type: 'LineString', coordinates: greatCircle(pts[i], mid, 25) } },
      { type: 'Feature', properties: { severity: segs[i + 1].severity }, geometry: { type: 'LineString', coordinates: greatCircle(mid, pts[i + 1], 25) } },
    );
  }
  return fc(features);
}

/** Labels for the worst stretch, so the map doesn't rely on colour alone. */
export function turbulenceLabels(t: TurbulenceForecast | undefined) {
  if (!t || t.overall.worstSegment == null) return fc<Pt>([]);
  const s = t.segments[t.overall.worstSegment];
  const label = `${SEVERITY_LABEL[s.severity]} · ${s.minutesFromNow <= 2 ? 'now' : `in ${fmtDuration(s.minutesFromNow * 60_000)}`}`;
  return fc<Pt>([{ type: 'Feature', properties: { label }, geometry: { type: 'Point', coordinates: [s.lon, s.lat] } }]);
}

export function airports(f: FlightSummary) {
  const p = (a: FlightSummary['departure']['airport'], role: string): Pt => ({
    type: 'Feature',
    properties: { code: a.iata ?? a.icao, role },
    geometry: { type: 'Point', coordinates: [a.lon, a.lat] },
  });
  return fc<Pt>([p(f.departure.airport, 'dep'), p(f.arrival.airport, 'arr')]);
}

export function aircraftPoint(p: (LatLon & { track: number; estimated: boolean }) | null) {
  if (!p) return fc<Pt>([]);
  return fc<Pt>([{ type: 'Feature', properties: { track: p.track, estimated: p.estimated }, geometry: { type: 'Point', coordinates: [p.lon, p.lat] } }]);
}

/** Top-down airliner silhouette for the map marker, drawn once into an image. */
export function aircraftIcon(size = 96): ImageData {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const s = size / 100;
  g.scale(s, s);
  const shape = new Path2D(
    'M50 4c3 0 4.6 4 4.6 9v24l34 19.5v7.5L54.6 54v22l9.5 7.2V89L50 85.5 35.9 89v-5.8l9.5-7.2V54L11.4 64v-7.5L45.4 37V13c0-5 1.6-9 4.6-9z',
  );
  g.shadowColor = 'rgba(0,0,0,.55)';
  g.shadowBlur = 8;
  g.shadowOffsetY = 2;
  g.fillStyle = '#ffffff';
  g.fill(shape);
  g.shadowColor = 'transparent';
  g.lineWidth = 2.2;
  g.strokeStyle = 'rgba(10,16,28,.85)';
  g.stroke(shape);
  return g.getImageData(0, 0, size, size);
}
