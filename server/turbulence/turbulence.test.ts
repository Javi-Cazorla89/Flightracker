import { describe, expect, it } from 'vitest';
import { AIRCRAFT, resolveAircraftType } from '../../shared/aircraft.ts';
import type { FlightSummary } from '../../shared/types.ts';
import { LEVELS, type Column, type Level } from '../providers/openmeteo.ts';
import { pirepSeverity } from '../providers/awc.ts';
import { atFlightLevel, deformation, diagnose, gradient, isaPressure } from './diagnostics.ts';
import { combine, edrFromDiagnostics, exceedance, logInterp, severityOf } from './edr.ts';
import { insidePolygon } from './observations.ts';
import { buildRoute } from './route.ts';
import { summarize } from './index.ts';

// Standard-atmosphere-ish heights (m) and temperatures (K) for the model levels.
const Z: Record<Level, number> = { 850: 1460, 700: 3010, 500: 5570, 400: 7190, 300: 9160, 250: 10360, 200: 11780 };
const T: Record<Level, number> = { 850: 278, 700: 268, 500: 252, 400: 241, 300: 229, 250: 221, 200: 217 };

/** A one-hour column with wind u(level) = uOf(level, lat, lon) and v = 0. */
function column(lat: number, lon: number, uOf: (l: Level, lat: number, lon: number) => number, extra: Partial<Column> = {}): Column {
  const levels = {} as Column['levels'];
  for (const l of LEVELS) levels[l] = { u: [uOf(l, lat, lon)], v: [0], t: [T[l]], z: [Z[l]] };
  return { lat, lon, elevation: 50, times: [Date.parse('2026-11-01T12:00Z') / 1000], levels, cape: [0], liftedIndex: [8], weatherCode: [0], ...extra };
}
const ETA = Date.parse('2026-11-01T12:00Z');

describe('geometry helpers', () => {
  it('recovers a linear gradient from irregular neighbours', () => {
    const f = (x: number, y: number) => 2 * x + 3 * y;
    const pts = [[1000, 0], [-800, 200], [100, 1200], [-50, -900]].map(([dx, dy]) => ({ dx, dy, f: f(dx, dy) }));
    const [gx, gy] = gradient(0, pts);
    expect(gx).toBeCloseTo(2, 6);
    expect(gy).toBeCloseTo(3, 6);
  });

  it('deformation of pure shear u = a·y is a', () => {
    expect(deformation(0, 4e-5, 0, 0)).toBeCloseTo(4e-5, 12);
    // Solid-body rotation has no deformation.
    expect(deformation(0, -1e-5, 1e-5, 0)).toBeCloseTo(0, 12);
  });

  it('ISA pressure matches the standard atmosphere', () => {
    expect(isaPressure(0)).toBeCloseTo(1013.25, 1);
    expect(isaPressure(36089)).toBeCloseTo(226.3, 0);
    expect(isaPressure(39000)).toBeGreaterThan(190);
    expect(isaPressure(39000)).toBeLessThan(200);
  });

  it('point-in-polygon handles the antimeridian', () => {
    const ring: [number, number][] = [[170, 10], [-170, 10], [-170, 20], [170, 20], [170, 10]];
    expect(insidePolygon({ lat: 15, lon: 179 }, ring)).toBe(true);
    expect(insidePolygon({ lat: 15, lon: -179 }, ring)).toBe(true);
    expect(insidePolygon({ lat: 15, lon: 160 }, ring)).toBe(false);
  });
});

describe('diagnostics', () => {
  it('computes shear at a flight level from the bracketing levels', () => {
    // 10 m/s per level step between 250 and 200 hPa.
    const col = column(45, 0, (l) => (l === 200 ? 40 : l === 250 ? 30 : 20));
    const at = atFlightLevel(col, 0, 37000);
    expect(at.shear).toBeCloseTo(10 / (Z[200] - Z[250]), 6);
    expect(at.n2).toBeGreaterThan(0); // stable: θ increases with height
  });

  it('Ellrod TI1 = shear × deformation for a sheared jet', () => {
    // u increases northward (DSH = ∂u/∂y) and with height.
    const shearY = 5e-5; // 1/s
    const uOf = (l: Level, lat: number) => (l === 200 ? 50 : l === 250 ? 40 : 30) + shearY * (lat - 45) * 111_195;
    const c = column(45, 0, uOf);
    const nb = [column(45.5, 0, uOf), column(44.5, 0, uOf), column(45, 0.7, uOf), column(45, -0.7, uOf)];
    const d = diagnose(c, nb, ETA, 37000);
    const vws = 10 / (Z[200] - Z[250]);
    expect(d.deformation).toBeCloseTo(shearY, 6);
    expect(d.ellrodTI1).toBeCloseTo(vws * shearY * 1e7, 2);
  });

  it('flags thunderstorms from the weather code anywhere in the neighbourhood', () => {
    const calm = (l: Level) => (l === 200 ? 20 : 15);
    const c = column(10, 10, calm, { cape: [2200], liftedIndex: [-4] });
    const storm = column(10.5, 10, calm, { weatherCode: [95] });
    const d = diagnose(c, [storm], ETA, 35000);
    expect(d.thunderstorm).toBe(1);
    expect(severityOf(edrFromDiagnostics(d, 35000).edr)).not.toBe('none');
  });
});

describe('EDR mapping and probabilities', () => {
  it('log-log interpolation hits its anchors and is monotonic', () => {
    const a: [number, number][] = [[1, 0.02], [4, 0.1], [8, 0.2]];
    expect(logInterp(4, a)).toBeCloseTo(0.1, 9);
    expect(logInterp(2, a)).toBeGreaterThan(0.02);
    expect(logInterp(2, a)).toBeLessThan(0.1);
    expect(logInterp(100, a)).toBe(0.2);
  });

  it('calm air is smooth, strong shear is moderate', () => {
    const base = { windKt: 60, shear: 0.001, shearKtPer1000ft: 0.6, deformation: 1e-5, ellrodTI1: 0.1, richardson: 40, cape: 0, liftedIndex: 10, thunderstorm: 0 as const, showers: false, mountainWave: 0, maxElevationM: 100 };
    expect(severityOf(edrFromDiagnostics(base, 37000).edr)).toBe('none');
    const jet = { ...base, windKt: 150, shearKtPer1000ft: 8, ellrodTI1: 11, richardson: 0.4 };
    const e = edrFromDiagnostics(jet, 37000);
    expect(severityOf(e.edr)).toBe('moderate');
    expect(e.drivers[0]).toMatch(/Jet-stream/);
  });

  it('exceedance is 50% at the threshold and widens with lead time', () => {
    expect(exceedance(0.2, 0.2, 0)).toBeCloseTo(0.5, 3);
    expect(exceedance(0.03, 0.2, 0)).toBeLessThan(0.001);
    expect(exceedance(0.1, 0.2, 8)).toBeGreaterThan(exceedance(0.1, 0.2, 0));
  });

  it('combines correlated segments as independent 300 km patches', () => {
    expect(combine([{ p: 0.5, stepKm: 300 }])).toBeCloseTo(0.5, 6);
    expect(combine([{ p: 0.5, stepKm: 300 }, { p: 0.5, stepKm: 300 }])).toBeCloseTo(0.75, 6);
    expect(combine([{ p: 0.5, stepKm: 150 }])).toBeCloseTo(1 - Math.sqrt(0.5), 6);
  });

  it('PIREP intensities map conservatively', () => {
    expect(pirepSeverity('NEG')).toBe('none');
    expect(pirepSeverity('LGT')).toBe('light');
    expect(pirepSeverity('LGT-MOD')).toBe('moderate');
    expect(pirepSeverity('MOD-SEV')).toBe('severe');
    expect(pirepSeverity('')).toBeNull();
  });
});

describe('route and summary', () => {
  const flight = {
    id: 'T1', number: 'T 1', airline: { name: 'Test' }, status: 'en-route',
    departure: { airport: { icao: 'LEMD', name: 'Madrid', lat: 40.47, lon: -3.56 }, times: { scheduled: '2026-11-01T10:00:00Z' } },
    arrival: { airport: { icao: 'EGLL', name: 'London', lat: 51.47, lon: -0.45 }, times: { scheduled: '2026-11-01T12:10:00Z' } },
    aircraft: {}, greatCircleKm: 1246, lastUpdated: '', source: 'mock',
  } as FlightSummary;

  it('profiles a scheduled flight as climb, cruise, descent', () => {
    const r = buildRoute(flight, null, AIRCRAFT.A20N, Date.parse('2026-11-01T09:00:00Z'));
    expect(r[0].phase).toBe('climb');
    expect(r.some((s) => s.phase === 'cruise')).toBe(true);
    expect(r[r.length - 1].phase).toBe('descent');
    expect(r[0].eta).toBe(Date.parse('2026-11-01T10:12:00Z')); // departure + taxi
  });

  it('resolves provider model text to ICAO types', () => {
    expect(resolveAircraftType('Airbus A321 NEO')?.code).toBe('A21N');
    expect(resolveAircraftType('Boeing 737 MAX 8-200')?.code).toBe('B38M');
    expect(resolveAircraftType('Boeing 737-800')?.code).toBe('B738');
    expect(resolveAircraftType('Boeing 777-336(ER)')?.code).toBe('B77W');
    expect(resolveAircraftType('B789')?.code).toBe('B789');
    expect(resolveAircraftType('Airbus A220-300')?.code).toBe('BCS3');
    expect(resolveAircraftType('Something else')).toBeNull();
  });

  it('summarises from probabilities', () => {
    const seg = { minutesFromNow: 40, flightLevel: 370, pLight: 0.7, pModerate: 0.4, drivers: ['Jet-stream wind shear (8 kt per 1,000 ft)'] };
    expect(summarize({ pLight: 0.1, pModerate: 0 }, [seg as never])).toMatch(/smooth/);
    expect(summarize({ pLight: 0.9, pModerate: 0.4 }, [seg as never])).toBe(
      'Moderate turbulence is likely, most of all in about 40 min at FL370, from jet-stream wind shear.',
    );
  });
});
