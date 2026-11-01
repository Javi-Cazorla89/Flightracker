// Formatting for times, durations, units and numbers. Airport-local times use the airport's zone.
import type { FlightEndpoint } from '@shared/types';

export type Units = { altitude: 'ft' | 'm'; speed: 'kt' | 'kmh' | 'mph'; distance: 'km' | 'nm' | 'mi' };
export const DEFAULT_UNITS: Units = { altitude: 'ft', speed: 'kt', distance: 'km' };

const nf0 = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });
export const fmtInt = (n: number) => nf0.format(n);

export function fmtAltitude(ft: number | null | undefined, u: Units): string {
  if (ft == null) return '—';
  return u.altitude === 'ft' ? `${fmtInt(Math.round(ft / 25) * 25)} ft` : `${fmtInt(Math.round((ft * 0.3048) / 10) * 10)} m`;
}

export function fmtSpeed(kt: number | null | undefined, u: Units): string {
  if (kt == null) return '—';
  if (u.speed === 'kmh') return `${fmtInt(kt * 1.852)} km/h`;
  if (u.speed === 'mph') return `${fmtInt(kt * 1.15078)} mph`;
  return `${fmtInt(kt)} kt`;
}

export function fmtDistance(km: number, u: Units): string {
  if (u.distance === 'nm') return `${fmtInt(km / 1.852)} NM`;
  if (u.distance === 'mi') return `${fmtInt(km / 1.609344)} mi`;
  return `${fmtInt(km)} km`;
}

export function fmtVerticalRate(fpm: number | null | undefined, u: Units): string {
  if (fpm == null) return '—';
  const v = u.altitude === 'ft' ? `${fmtInt(Math.abs(Math.round(fpm / 50) * 50))} ft/min` : `${(Math.abs(fpm) * 0.00508).toFixed(1)} m/s`;
  return v;
}

/** "1 h 12 min", "45 min", "now". */
export function fmtDuration(ms: number): string {
  const m = Math.round(Math.abs(ms) / 60_000);
  if (m < 1) return 'now';
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return `${h} h ${String(m % 60).padStart(2, '0')} min`;
}

export function fmtClock(iso: string | undefined, timeZone?: string): string {
  if (!iso) return '—';
  return new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', timeZone }).format(new Date(iso));
}

export function fmtDay(iso: string | undefined, timeZone?: string): string {
  if (!iso) return '';
  return new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', timeZone }).format(new Date(iso));
}

/** Best known gate time: actual, then revised, then scheduled. */
export const bestTime = (e: FlightEndpoint) => e.times.actual ?? e.times.revised ?? e.times.scheduled;

/** When the flight left (gate, else wheels-off), or undefined if it hasn't. */
export const departedAt = (dep: FlightEndpoint) => dep.times.actual ?? dep.times.runway;

/**
 * Departure delay in minutes, late positive: the actual departure once it has left, the
 * revised/predicted departure until then, against the schedule.
 */
export function departureDelay(dep: FlightEndpoint): number | null {
  const s = Date.parse(dep.times.scheduled ?? '');
  const b = Date.parse(departedAt(dep) ?? dep.times.revised ?? '');
  return Number.isFinite(s) && Number.isFinite(b) ? Math.round((b - s) / 60_000) : null;
}

export const pct = (p: number) => (p > 0 && p < 0.01 ? '<1%' : `${Math.round(p * 100)}%`);

export const compass = (deg: number | null | undefined) => {
  if (deg == null) return '—';
  const pts = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  return pts[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16];
};
