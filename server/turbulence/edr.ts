// Diagnostics → eddy dissipation rate (EDR, m^⅔ s⁻¹) → probabilities.
// Each diagnostic is mapped to EDR by log-log interpolation between published thresholds, as GTG maps
// its diagnostics onto one EDR scale (Sharman et al. 2006; Sharman & Pearson 2017) before combining.
// Severity bands follow ICAO Annex 3 EDR: light ≥ 0.10, moderate > 0.20, severe > 0.45.
import type { Severity } from '../../shared/types.ts';
import type { PointDiagnostics } from './diagnostics.ts';

export const EDR_LIGHT = 0.1;
export const EDR_MODERATE = 0.2;
export const EDR_SEVERE = 0.45;
export const EDR_FLOOR = 0.01;

/** Piecewise log-log interpolation through [x, edr] anchors (x ascending). */
export function logInterp(x: number, anchors: [number, number][]): number {
  if (!(x > 0)) return anchors[0][1];
  if (x <= anchors[0][0]) return anchors[0][1];
  for (let i = 1; i < anchors.length; i++) {
    const [x1, y1] = anchors[i];
    if (x <= x1) {
      const [x0, y0] = anchors[i - 1];
      const f = Math.log(x / x0) / Math.log(x1 / x0);
      return Math.exp(Math.log(y0) + f * (Math.log(y1) - Math.log(y0)));
    }
  }
  return anchors[anchors.length - 1][1];
}

// Ellrod TI1 (×1e-7 s⁻²): ~4 light, ~8 moderate, ~12 moderate-to-severe.
const TI1: [number, number][] = [[0.5, 0.02], [2, 0.05], [4, 0.1], [8, 0.2], [12, 0.34], [20, 0.5]];
// Vertical shear (kt per 1,000 ft): ≥ 4 light, ≥ 6 moderate CAT is the classic forecaster rule.
const VWS: [number, number][] = [[1, 0.02], [2, 0.04], [4, 0.1], [6, 0.2], [9, 0.34], [12, 0.48]];
// Inverse Richardson number: Ri < 0.25 is dynamically unstable (Kelvin–Helmholtz).
const INV_RI: [number, number][] = [[0.1, 0.02], [0.5, 0.05], [1, 0.08], [2, 0.14], [4, 0.24], [10, 0.38]];
// CAPE (J/kg): energy available to convection; the turbulence extends well outside the cloud.
const CAPE: [number, number][] = [[100, 0.02], [300, 0.05], [1000, 0.14], [2000, 0.26], [3500, 0.4]];

export interface EdrBreakdown {
  cat: number;
  convective: number;
  mountainWave: number;
  edr: number;
  drivers: string[];
}

export function edrFromDiagnostics(d: PointDiagnostics, altitudeFt: number): EdrBreakdown {
  const eTI = logInterp(d.ellrodTI1, TI1);
  const eVWS = logInterp(d.shearKtPer1000ft, VWS);
  const eRi = d.richardson == null ? EDR_FLOOR : d.richardson <= 0 ? 0.38 : logInterp(1 / d.richardson, INV_RI);
  // Weighted mean, like GTG's ensemble of CAT diagnostics; TI1 already folds in shear. These are
  // upper-level diagnostics: near the ground, shear is mostly the ordinary boundary layer, so they fade.
  const lowLevel = Math.max(0.5, Math.min(1, (altitudeFt - 5000) / 15000 + 0.5));
  const cat = lowLevel * Math.exp(0.45 * Math.log(eTI) + 0.3 * Math.log(eVWS) + 0.25 * Math.log(eRi));

  // Convection matters most up to the tropopause and when storms are actually forecast.
  let convective = d.cape > 50 && d.liftedIndex < 2 ? logInterp(d.cape, CAPE) : EDR_FLOOR;
  if (d.thunderstorm === 2) convective = Math.max(convective, 0.42);
  else if (d.thunderstorm === 1) convective = Math.max(convective, 0.32);
  else if (d.showers) convective = Math.max(convective, 0.11);
  if (altitudeFt > 41000) convective *= 0.6;

  const mountainWave = d.mountainWave > 0 ? 0.03 + 0.37 * d.mountainWave : EDR_FLOOR;
  const edr = Math.max(EDR_FLOOR, cat, convective, mountainWave);

  const drivers: string[] = [];
  if (cat >= 0.08) {
    if (d.windKt >= 100 && eVWS >= 0.08) drivers.push(`Jet-stream wind shear (${Math.round(d.shearKtPer1000ft)} kt per 1,000 ft, ${Math.round(d.windKt)} kt winds)`);
    else if (eVWS >= 0.08 || eTI >= 0.08) drivers.push(`Clear-air wind shear (${d.shearKtPer1000ft.toFixed(1)} kt per 1,000 ft)`);
    if (d.richardson != null && d.richardson < 1) drivers.push(`Unstable shear layer (Richardson ${d.richardson.toFixed(2)})`);
  }
  if (convective >= 0.08) {
    drivers.push(
      d.thunderstorm ? `Thunderstorms nearby${d.thunderstorm === 2 ? ' with hail' : ''} (CAPE ${Math.round(d.cape)} J/kg)`
      : d.showers ? 'Showery, convective cloud'
      : `Unstable air, convection possible (CAPE ${Math.round(d.cape)} J/kg)`,
    );
  }
  if (mountainWave >= 0.08) drivers.push(`Mountain waves over high terrain (${Math.round(d.maxElevationM)} m)`);
  return { cat, convective, mountainWave, edr, drivers };
}

export function severityOf(edr: number): Severity {
  if (edr > EDR_SEVERE) return 'severe';
  if (edr > EDR_MODERATE) return 'moderate';
  if (edr >= EDR_LIGHT) return 'light';
  return 'none';
}

/** Standard normal CDF (Abramowitz & Stegun 7.1.26). */
export function phi(z: number): number {
  const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(z * z) / 2);
  return z >= 0 ? (1 + y) / 2 : (1 - y) / 2;
}

/**
 * P(EDR ≥ threshold) when the true EDR is log-normal about the forecast. The spread grows with lead
 * time, so a forecast six hours out is less certain than one for the next twenty minutes.
 */
export function exceedance(edr: number, threshold: number, leadHours: number): number {
  const sigma = Math.min(0.85, 0.45 + 0.035 * Math.max(0, leadHours));
  return 1 - phi(Math.log(threshold / Math.max(EDR_FLOOR, edr)) / sigma);
}

/** Felt intensity differs by airframe: light regionals bounce more than heavy widebodies. */
export const CLASS_RESPONSE = { light: 1.25, medium: 1, heavy: 0.8 } as const;

/**
 * Whole-route probability. Turbulence comes in patches, so neighbouring samples are not independent:
 * each sample counts as stepKm / 300 independent patches (P = 1 − ∏(1 − pᵢ)^wᵢ).
 */
export function combine(ps: { p: number; stepKm: number }[], correlationKm = 300): number {
  let logNone = 0;
  for (const { p, stepKm } of ps) logNone += Math.min(1, stepKm / correlationKm) * Math.log(Math.max(1e-9, 1 - Math.min(0.999, p)));
  return 1 - Math.exp(logNone);
}
