// Turbulence forecast for the rest of a flight: route samples → model diagnostics → EDR, raised by
// pilot reports and advisories → per-segment and whole-flight probabilities.
import { GENERIC_NARROWBODY, resolveAircraftType } from '../../shared/aircraft.ts';
import { destination } from '../../shared/geo.ts';
import type {
  FlightSummary,
  LivePosition,
  Severity,
  TurbulenceForecast,
  TurbulenceObservation,
  TurbulenceSegment,
} from '../../shared/types.ts';
import { fetchAdvisories, fetchPireps } from '../providers/awc.ts';
import { fetchColumns } from '../providers/openmeteo.ts';
import { diagnose } from './diagnostics.ts';
import { CLASS_RESPONSE, combine, EDR_LIGHT, EDR_MODERATE, EDR_SEVERE, edrFromDiagnostics, exceedance, severityOf } from './edr.ts';
import { observationFloor } from './observations.ts';
import { buildRoute } from './route.ts';

const CROSS_KM = 50;
const RANK: Record<Severity, number> = { none: 0, light: 1, moderate: 2, severe: 3 };

export const DISCLAIMER =
  'An estimate from public model data (GFS via Open-Meteo), pilot reports and SIGMETs, using published ' +
  'turbulence diagnostics. It is not an operational forecast and does not replace airline or ATC information.';

export async function forecastTurbulence(
  flight: FlightSummary,
  live: LivePosition | null,
  now = Date.now(),
): Promise<TurbulenceForecast> {
  const type = resolveAircraftType(flight.aircraft.typeCode, live?.typeCode, flight.aircraft.model) ?? GENERIC_NARROWBODY;
  const samples = buildRoute(flight, live, type, now);
  const sources = ['GFS via Open-Meteo'];

  if (!samples.length) {
    return empty(flight, type.class, sources, 'The flight has landed or is about to, so there is no route left to forecast.');
  }

  const left = samples.map((s) => destination(s, s.bearing - 90, CROSS_KM));
  const right = samples.map((s) => destination(s, s.bearing + 90, CROSS_KM));
  const horizonHours = (samples[samples.length - 1].eta - now) / 3_600_000;

  const lats = samples.map((s) => s.lat);
  const lons = samples.map((s) => s.lon);
  const bbox: [number, number, number, number] = [
    Math.max(-90, Math.min(...lats) - 2), Math.max(-180, Math.min(...lons) - 2),
    Math.min(90, Math.max(...lats) + 2), Math.min(180, Math.max(...lons) + 2),
  ];

  const [columns, pireps, advisories] = await Promise.all([
    fetchColumns([...samples, ...left, ...right], horizonHours),
    fetchPireps(bbox).catch(() => [] as TurbulenceObservation[]),
    fetchAdvisories().catch(() => [] as TurbulenceObservation[]),
  ]);
  if (pireps.length) sources.push(`${pireps.length} pilot reports (aviationweather.gov)`);
  if (advisories.length) sources.push('SIGMETs and G-AIRMETs (aviationweather.gov)');
  const observations = [...pireps, ...advisories];

  const n = samples.length;
  const centre = (i: number) => columns[i];
  const response = CLASS_RESPONSE[type.class];
  const used = new Set<TurbulenceObservation>();
  const totalKm = samples[n - 1].alongKm || 1;
  const totalMin = horizonHours * 60;

  const segments: TurbulenceSegment[] = samples.map((s, i) => {
    const neighbours = [columns[n + i], columns[2 * n + i]];
    if (i > 0) neighbours.push(centre(i - 1));
    if (i < n - 1) neighbours.push(centre(i + 1));
    const d = diagnose(centre(i), neighbours, s.eta, s.altitudeFt);
    const model = edrFromDiagnostics(d, s.altitudeFt);
    let edr = model.edr;
    const drivers = [...model.drivers];
    const obs = observationFloor(s, observations);
    if (obs && obs.edr > edr * 0.9) {
      edr = Math.max(edr, obs.edr);
      drivers.unshift(obs.text);
      used.add(obs.source);
    }
    edr = Math.min(0.9, edr * response);
    const lead = Math.max(0, (s.eta - now) / 3_600_000);
    return {
      index: i,
      fromKm: Math.max(0, s.alongKm - s.stepKm / 2),
      toKm: Math.min(totalKm, s.alongKm + s.stepKm / 2),
      lat: s.lat,
      lon: s.lon,
      eta: new Date(s.eta).toISOString(),
      minutesFromNow: Math.round((s.eta - now) / 60_000),
      flightLevel: Math.round(s.altitudeFt / 100),
      phase: s.phase,
      edr: round(edr, 3),
      severity: severityOf(edr),
      pLight: round(exceedance(edr, EDR_LIGHT, lead), 3),
      pModerate: round(exceedance(edr, EDR_MODERATE, lead), 3),
      pSevere: round(exceedance(edr, EDR_SEVERE, lead), 3),
      drivers,
      diagnostics: {
        windKt: Math.round(d.windKt),
        shear: d.shear,
        ellrodTI1: round(d.ellrodTI1, 2),
        richardson: d.richardson == null ? null : round(d.richardson, 2),
        cape: Math.round(d.cape),
        convective: d.thunderstorm > 0 || d.showers,
        mountainWave: round(d.mountainWave, 2),
      },
    };
  });

  const weights = samples.map((s) => s.stepKm);
  const segMinutes = (i: number) => (weights[i] / totalKm) * totalMin;
  const pLight = combine(segments.map((g, i) => ({ p: g.pLight, stepKm: weights[i] })));
  const pModerate = combine(segments.map((g, i) => ({ p: g.pModerate, stepKm: weights[i] })));
  const pSevere = combine(segments.map((g, i) => ({ p: g.pSevere, stepKm: weights[i] })));
  const worstSeg = segments.reduce<TurbulenceSegment | null>((w, g) => (!w || g.edr > w.edr ? g : w), null);
  const worst = segments.reduce<Severity>((w, g) => (RANK[g.severity] > RANK[w] ? g.severity : w), 'none');

  return {
    flightId: flight.id,
    generatedAt: new Date(now).toISOString(),
    aircraftClass: type.class,
    segments,
    observations: [...used.values()],
    overall: {
      pLight: round(pLight, 3),
      pModerate: round(pModerate, 3),
      pSevere: round(pSevere, 3),
      worst,
      worstSegment: worst === 'none' ? null : (worstSeg?.index ?? null),
      minutesLight: Math.round(segments.reduce((m, g, i) => m + g.pLight * segMinutes(i), 0)),
      minutesModerate: Math.round(segments.reduce((m, g, i) => m + g.pModerate * segMinutes(i), 0)),
      summary: summarize({ pLight, pModerate }, segments),
    },
    sources,
    disclaimer: DISCLAIMER,
  };
}

/** Plain-language summary driven by the probabilities, pointing at the most likely stretch. */
export function summarize(p: { pLight: number; pModerate: number }, segments: TurbulenceSegment[]): string {
  const moderate = p.pModerate >= 0.15;
  const headline =
    p.pModerate >= 0.35 ? 'Moderate turbulence is likely'
    : moderate ? 'Moderate turbulence is possible'
    : p.pLight >= 0.6 ? 'Some light chop is likely'
    : p.pLight >= 0.3 ? 'Mostly smooth, with a chance of light chop'
    : null;
  if (!headline) return 'A smooth ride is expected for the rest of the flight.';
  const seg = segments.reduce((w, g) => ((moderate ? g.pModerate > w.pModerate : g.pLight > w.pLight) ? g : w), segments[0]);
  const when = seg.minutesFromNow <= 5 ? 'right now' : `in about ${formatMinutes(seg.minutesFromNow)}`;
  const why = seg.drivers[0] ? `, from ${lowerFirst(seg.drivers[0].replace(/\s*\(.*\)$/, ''))}` : '';
  return `${headline}, most of all ${when} at FL${seg.flightLevel}${why}.`;
}

const formatMinutes = (m: number) => (m < 90 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`);

function empty(flight: FlightSummary, cls: TurbulenceForecast['aircraftClass'], sources: string[], summary: string): TurbulenceForecast {
  return {
    flightId: flight.id,
    generatedAt: new Date().toISOString(),
    aircraftClass: cls,
    segments: [],
    observations: [],
    overall: { pLight: 0, pModerate: 0, pSevere: 0, worst: 'none', worstSegment: null, minutesLight: 0, minutesModerate: 0, summary },
    sources,
    disclaimer: DISCLAIMER,
  };
}

const round = (x: number, d: number) => Math.round(x * 10 ** d) / 10 ** d;
const lowerFirst = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
