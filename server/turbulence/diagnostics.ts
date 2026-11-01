// Turbulence diagnostics at flight level from model columns:
//   - vertical wind shear (VWS) and Ellrod TI1 = VWS × deformation (Ellrod & Knapp 1992)
//   - Richardson number from static stability (Kelvin–Helmholtz instability when Ri < 0.25)
//   - convection (CAPE, lifted index, thunderstorm weather codes)
//   - mountain-wave potential (terrain height and roughness × 700 hPa wind)
import { LEVELS, type Column, type Level } from '../providers/openmeteo.ts';

const G = 9.80665;
const KAPPA = 0.2857; // R/cp

export interface AtLevel {
  u: number;
  v: number;
  tK: number;
  shear: number; // 1/s
  n2: number; // Brunt–Väisälä frequency squared, 1/s²
}

export function nearestHour(col: Column, etaMs: number): number {
  const t = etaMs / 1000;
  let best = 0;
  for (let i = 1; i < col.times.length; i++) if (Math.abs(col.times[i] - t) < Math.abs(col.times[best] - t)) best = i;
  return best;
}

/** ISA pressure (hPa) at a pressure altitude in feet: flight levels are pressure altitudes. */
export function isaPressure(ft: number): number {
  if (ft <= 36089) return 1013.25 * Math.pow(1 - 6.8756e-6 * ft, 5.2559);
  return 226.32 * Math.exp(-(ft - 36089) / 20806);
}

/** Wind, temperature, shear and stability at a flight level, from the bracketing pressure levels. */
export function atFlightLevel(col: Column, hour: number, altitudeFt: number): AtLevel {
  const p = isaPressure(altitudeFt);
  const levels = LEVELS.map((lp) => ({ p: lp as number, ...pick(col, lp, hour) })); // 850 → 200 hPa
  let lo = 0;
  while (lo < levels.length - 2 && levels[lo + 1].p > p) lo++;
  const a = levels[lo];
  const b = levels[lo + 1];
  const f = Math.max(0, Math.min(1, Math.log(p / a.p) / Math.log(b.p / a.p)));
  const dz = Math.max(1, b.z - a.z);
  const thetaA = a.t * Math.pow(1000 / a.p, KAPPA);
  const thetaB = b.t * Math.pow(1000 / b.p, KAPPA);
  return {
    u: a.u + (b.u - a.u) * f,
    v: a.v + (b.v - a.v) * f,
    tK: a.t + (b.t - a.t) * f,
    shear: Math.hypot(b.u - a.u, b.v - a.v) / dz,
    n2: (G / ((thetaA + thetaB) / 2)) * ((thetaB - thetaA) / dz),
  };
}

function pick(col: Column, p: Level, hour: number) {
  const s = col.levels[p];
  return { u: s.u[hour] ?? 0, v: s.v[hour] ?? 0, t: s.t[hour] ?? 250, z: s.z[hour] ?? 0 };
}

/** Local east/north offsets in metres from a to b (equirectangular, fine over ~200 km). */
function offsetM(a: { lat: number; lon: number }, b: { lat: number; lon: number }): [number, number] {
  const k = 111_195;
  let dLon = b.lon - a.lon;
  if (dLon > 180) dLon -= 360;
  if (dLon < -180) dLon += 360;
  return [dLon * k * Math.cos(((a.lat + b.lat) / 2) * (Math.PI / 180)), (b.lat - a.lat) * k];
}

/**
 * Least-squares horizontal gradient (∂f/∂x, ∂f/∂y) from a centre value and neighbours at known offsets.
 * Works for any neighbour geometry, so grid snapping of the model columns doesn't skew it.
 */
export function gradient(f0: number, neighbours: { dx: number; dy: number; f: number }[]): [number, number] {
  let sxx = 0, sxy = 0, syy = 0, sxf = 0, syf = 0;
  for (const n of neighbours) {
    const df = n.f - f0;
    sxx += n.dx * n.dx;
    sxy += n.dx * n.dy;
    syy += n.dy * n.dy;
    sxf += n.dx * df;
    syf += n.dy * df;
  }
  const det = sxx * syy - sxy * sxy;
  if (Math.abs(det) < 1e-6) return [0, 0];
  return [(syy * sxf - sxy * syf) / det, (sxx * syf - sxy * sxf) / det];
}

/** Total deformation √(DST² + DSH²), with DST = ∂u/∂x − ∂v/∂y and DSH = ∂v/∂x + ∂u/∂y. */
export function deformation(ux: number, uy: number, vx: number, vy: number): number {
  return Math.hypot(ux - vy, vx + uy);
}

export interface PointDiagnostics {
  windKt: number;
  shear: number;
  shearKtPer1000ft: number;
  deformation: number;
  ellrodTI1: number; // ×1e-7 s⁻²
  richardson: number | null;
  cape: number;
  liftedIndex: number;
  thunderstorm: 0 | 1 | 2; // 2 = with hail
  showers: boolean;
  mountainWave: number; // 0..1
  maxElevationM: number;
}

/**
 * Diagnostics for one route sample. `centre` is the column at the sample; `neighbours` are the columns
 * along-track (previous/next sample) and cross-track (±50 km) used for gradients, convection and terrain.
 */
export function diagnose(centre: Column, neighbours: Column[], etaMs: number, altitudeFt: number): PointDiagnostics {
  const h = nearestHour(centre, etaMs);
  const c = atFlightLevel(centre, h, altitudeFt);

  const near = neighbours.map((col) => {
    const lv = atFlightLevel(col, nearestHour(col, etaMs), altitudeFt);
    const [dx, dy] = offsetM(centre, col);
    return { dx, dy, u: lv.u, v: lv.v };
  }).filter((n) => Math.hypot(n.dx, n.dy) > 5_000);
  const [ux, uy] = gradient(c.u, near.map((n) => ({ dx: n.dx, dy: n.dy, f: n.u })));
  const [vx, vy] = gradient(c.v, near.map((n) => ({ dx: n.dx, dy: n.dy, f: n.v })));
  const def = near.length >= 2 ? deformation(ux, uy, vx, vy) : 0;

  const all = [centre, ...neighbours];
  const hourOf = (col: Column) => nearestHour(col, etaMs);
  const cape = Math.max(...all.map((col) => col.cape[hourOf(col)] ?? 0));
  const li = Math.min(...all.map((col) => col.liftedIndex[hourOf(col)] ?? 10));
  const codes = all.map((col) => col.weatherCode[hourOf(col)] ?? 0);
  const thunderstorm = codes.some((w) => w === 96 || w === 99) ? 2 : codes.some((w) => w === 95) ? 1 : 0;
  const showers = codes.some((w) => w >= 80 && w <= 82);

  // Mountain waves: high, rough terrain with a strong low-level flow.
  const elev = all.map((col) => col.elevation);
  const maxElev = Math.max(...elev);
  const rough = maxElev - Math.min(...elev);
  const w700 = Math.hypot(centre.levels[700].u[h] ?? 0, centre.levels[700].v[h] ?? 0);
  const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
  const mw = clamp01((maxElev - 900) / 1500) * clamp01((rough - 300) / 1200) * clamp01((w700 - 10) / 15) * (altitudeFt < 25000 ? 1 : 0.65);

  const ri = c.shear > 1e-5 ? c.n2 / (c.shear * c.shear) : null;
  return {
    windKt: Math.hypot(c.u, c.v) * 1.94384,
    shear: c.shear,
    shearKtPer1000ft: c.shear * 1.94384 * 304.8,
    deformation: def,
    ellrodTI1: c.shear * def * 1e7,
    richardson: ri != null && Number.isFinite(ri) ? ri : null,
    cape,
    liftedIndex: li,
    thunderstorm,
    showers,
    mountainWave: mw,
    maxElevationM: maxElev,
  };
}
