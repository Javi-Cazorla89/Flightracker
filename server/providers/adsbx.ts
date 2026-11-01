// ADS-B Exchange (RapidAPI): live position by ICAO hex, falling back to callsign.
import type { LivePosition } from '../../shared/types.ts';
import { env } from '../env.ts';
import { rapidApi } from '../http.ts';

export interface RawAc {
  hex?: string;
  flight?: string;
  r?: string;
  t?: string;
  lat?: number;
  lon?: number;
  alt_baro?: number | 'ground';
  alt_geom?: number;
  gs?: number;
  track?: number;
  true_heading?: number;
  baro_rate?: number;
  geom_rate?: number;
  nav_altitude_mcp?: number;
  nav_altitude_fms?: number;
  squawk?: string;
  seen_pos?: number;
  seen?: number;
}
interface RawResponse {
  ac?: RawAc[] | null;
  now?: number;
}

export function normalizeAc(ac: RawAc, nowMs = Date.now()): LivePosition | null {
  if (typeof ac.lat !== 'number' || typeof ac.lon !== 'number') return null;
  const onGround = ac.alt_baro === 'ground';
  return {
    hex: (ac.hex ?? '').toLowerCase(),
    callsign: ac.flight?.trim() || undefined,
    registration: ac.r,
    typeCode: ac.t,
    lat: ac.lat,
    lon: ac.lon,
    altitudeFt: onGround ? null : typeof ac.alt_baro === 'number' ? ac.alt_baro : (ac.alt_geom ?? null),
    groundSpeedKt: ac.gs ?? null,
    track: ac.track ?? ac.true_heading ?? null,
    verticalRateFpm: ac.baro_rate ?? ac.geom_rate ?? null,
    selectedAltitudeFt: ac.nav_altitude_fms ?? ac.nav_altitude_mcp ?? null,
    squawk: ac.squawk,
    onGround,
    timestamp: new Date(nowMs - (ac.seen_pos ?? ac.seen ?? 0) * 1000).toISOString(),
    source: 'adsbx',
  };
}

export async function fetchByHex(hex: string): Promise<LivePosition | null> {
  const res = await rapidApi<RawResponse>(env.adsbxHost, `/v2/hex/${encodeURIComponent(hex)}/`);
  const ac = res?.ac?.[0];
  return ac ? normalizeAc(ac, res.now) : null;
}

export async function fetchByCallsign(callsign: string): Promise<LivePosition | null> {
  const res = await rapidApi<RawResponse>(env.adsbxHost, `/v2/callsign/${encodeURIComponent(callsign)}/`);
  const ac = res?.ac?.[0];
  return ac ? normalizeAc(ac, res.now) : null;
}
