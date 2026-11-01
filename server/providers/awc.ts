// aviationweather.gov Data API (free, no key): pilot reports and turbulence/convective advisories.
// PIREPs and US SIGMETs / G-AIRMETs cover North America; international SIGMETs are global.
import type { Severity, TurbulenceObservation } from '../../shared/types.ts';
import { cached } from '../cache.ts';
import { getJson } from '../http.ts';

const BASE = 'https://aviationweather.gov/api/data';
const iso = (s?: number) => (s ? new Date(s * 1000).toISOString() : undefined);

interface RawPirep {
  obsTime?: number;
  lat?: number;
  lon?: number;
  fltLvl?: number;
  acType?: string;
  tbInt1?: string;
  tbBas1?: number | null;
  tbTop1?: number | null;
  rawOb?: string;
}
interface RawCoord {
  lat: number | string;
  lon: number | string;
}
interface RawIsigmet {
  hazard?: string;
  qualifier?: string;
  base?: number;
  top?: number;
  validTimeFrom?: number;
  validTimeTo?: number;
  firName?: string;
  coords?: RawCoord[];
  rawSigmet?: string;
}
interface RawAirsigmet {
  airSigmetType?: string;
  hazard?: string;
  altitudeLow1?: number | null;
  altitudeLow2?: number | null;
  altitudeHi1?: number | null;
  altitudeHi2?: number | null;
  validTimeFrom?: number;
  validTimeTo?: number;
  coords?: RawCoord[];
  rawAirSigmet?: string;
}
interface RawGairmet {
  hazard?: string;
  severity?: string;
  base?: string;
  top?: string;
  validTime?: string;
  coords?: RawCoord[];
  product?: string;
}

/** PIREP intensity → severity. "LGT-MOD" counts as moderate, the conservative side. */
export function pirepSeverity(intensity = ''): Severity | null {
  const s = intensity.toUpperCase();
  if (!s) return null;
  if (/EXTRM|SEV/.test(s)) return 'severe';
  if (/MOD/.test(s)) return 'moderate';
  if (/LGT|LIGHT/.test(s)) return 'light';
  if (/NEG|SMTH|SMOOTH/.test(s)) return 'none';
  return null;
}

const polygon = (coords?: RawCoord[]) =>
  (coords ?? []).map((c) => [Number(c.lon), Number(c.lat)] as [number, number]).filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y));

export async function fetchPireps(bbox: [number, number, number, number]): Promise<TurbulenceObservation[]> {
  const [s, w, n, e] = bbox.map((x) => x.toFixed(1));
  const raw = await cached(`pirep:${s},${w},${n},${e}`, 5 * 60_000, () =>
    getJson<RawPirep[]>(`${BASE}/pirep?format=json&age=1.5&bbox=${s},${w},${n},${e}`).catch(() => []),
  );
  const now = Date.now() / 1000;
  return (raw ?? []).flatMap((p): TurbulenceObservation[] => {
    const severity = pirepSeverity(p.tbInt1);
    if (severity == null || p.lat == null || p.lon == null) return [];
    const levelFt = (p.fltLvl ?? 0) * 100;
    return [
      {
        kind: 'pirep',
        hazard: 'turbulence',
        severity,
        text: `${p.tbInt1} turbulence reported by ${p.acType ?? 'an aircraft'} at FL${String(p.fltLvl ?? 0).padStart(3, '0')}`,
        ageMinutes: p.obsTime ? Math.round((now - p.obsTime) / 60) : undefined,
        baseFt: p.tbBas1 ? p.tbBas1 * 100 : levelFt - 2000,
        topFt: p.tbTop1 ? p.tbTop1 * 100 : levelFt + 2000,
        lat: p.lat,
        lon: p.lon,
      },
    ];
  });
}

export async function fetchAdvisories(): Promise<TurbulenceObservation[]> {
  const [intl, us, gairmet] = await Promise.all([
    cached('isigmet', 5 * 60_000, () => getJson<RawIsigmet[]>(`${BASE}/isigmet?format=json`).catch(() => [])),
    cached('airsigmet', 5 * 60_000, () => getJson<RawAirsigmet[]>(`${BASE}/airsigmet?format=json`).catch(() => [])),
    cached('gairmet', 10 * 60_000, () => getJson<RawGairmet[]>(`${BASE}/gairmet?format=json&hazard=turb-hi`).catch(() => [])),
  ]);
  const out: TurbulenceObservation[] = [];

  for (const s of intl ?? []) {
    const hazard = (s.hazard ?? '').toUpperCase();
    const isTurb = hazard === 'TURB' || hazard === 'MTW';
    const isTs = hazard === 'TS' || hazard === 'TSGR';
    if (!isTurb && !isTs) continue;
    out.push({
      kind: 'isigmet',
      hazard: isTs ? 'convection' : 'turbulence',
      severity: s.qualifier === 'SEV' || isTs ? 'severe' : 'moderate',
      text: `SIGMET ${s.qualifier ?? ''} ${isTs ? 'thunderstorms' : hazard === 'MTW' ? 'mountain wave' : 'turbulence'}${s.firName ? ` · ${s.firName}` : ''}`.replace(/\s+/g, ' '),
      validFrom: iso(s.validTimeFrom),
      validTo: iso(s.validTimeTo),
      baseFt: s.base ?? 0,
      topFt: s.top ?? 60000,
      polygon: polygon(s.coords),
    });
  }

  for (const s of us ?? []) {
    const hazard = (s.hazard ?? '').toUpperCase();
    const isTurb = hazard === 'TURB';
    const isTs = hazard === 'CONVECTIVE';
    if (!isTurb && !isTs) continue;
    const sigmet = (s.airSigmetType ?? '').toUpperCase() === 'SIGMET';
    out.push({
      kind: 'sigmet',
      hazard: isTs ? 'convection' : 'turbulence',
      severity: sigmet || isTs ? 'severe' : 'moderate',
      text: `${sigmet ? 'SIGMET' : 'AIRMET'} ${isTs ? 'convective' : 'turbulence'}`,
      validFrom: iso(s.validTimeFrom),
      validTo: iso(s.validTimeTo),
      baseFt: s.altitudeLow1 ?? s.altitudeLow2 ?? 0,
      topFt: s.altitudeHi2 ?? s.altitudeHi1 ?? 60000,
      polygon: polygon(s.coords),
    });
  }

  for (const g of gairmet ?? []) {
    const valid = g.validTime ? Date.parse(g.validTime) : NaN;
    out.push({
      kind: 'gairmet',
      hazard: 'turbulence',
      severity: (g.severity ?? '').toUpperCase() === 'SEV' ? 'severe' : 'moderate',
      text: `G-AIRMET ${g.product ?? ''} high-level turbulence`.replace(/\s+/g, ' '),
      // G-AIRMET snapshots are valid ±90 minutes around their time.
      validFrom: Number.isFinite(valid) ? new Date(valid - 90 * 60_000).toISOString() : undefined,
      validTo: Number.isFinite(valid) ? new Date(valid + 90 * 60_000).toISOString() : undefined,
      baseFt: g.base === 'SFC' ? 0 : Number(g.base ?? 0) * 100,
      topFt: Number(g.top ?? 450) * 100,
      polygon: polygon(g.coords),
    });
  }
  return out.filter((o) => (o.polygon?.length ?? 0) >= 3);
}
