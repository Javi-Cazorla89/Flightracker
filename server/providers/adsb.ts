// Live positions from community ADS-B networks. adsb.lol and adsb.fi are free and keyless and serve the
// readsb "v2" format (the same as ADS-B Exchange, which stays available as an option if you subscribe).
// Feeds are tried in order (LIVE_FEEDS); a feed that errors, rate-limits or has no fix hands over to the next.
import type { LivePosition } from '../../shared/types.ts';
import { env } from '../env.ts';
import { getJson, rapidApi } from '../http.ts';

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

export type FeedId = 'adsblol' | 'adsbfi' | 'adsbx';

interface Feed {
  source: LivePosition['source'];
  get(path: string): Promise<RawResponse>;
}

const FEEDS: Record<FeedId, Feed> = {
  adsblol: { source: 'adsb.lol', get: (p) => getJson<RawResponse>(`https://api.adsb.lol/v2${p}`, {}, 8_000) },
  adsbfi: { source: 'adsb.fi', get: (p) => getJson<RawResponse>(`https://opendata.adsb.fi/api/v2${p}`, {}, 8_000) },
  adsbx: { source: 'adsbx', get: (p) => rapidApi<RawResponse>(env.adsbxHost, `/v2${p}/`) },
};

export function normalizeAc(ac: RawAc, nowMs = Date.now(), source: LivePosition['source'] = 'adsb.lol'): LivePosition | null {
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
    source,
  };
}

async function fromFeed(feed: Feed, hex?: string, callsign?: string): Promise<LivePosition | null> {
  const paths = [hex && `/hex/${encodeURIComponent(hex)}`, callsign && `/callsign/${encodeURIComponent(callsign)}`].filter(Boolean) as string[];
  for (const path of paths) {
    const res = await feed.get(path);
    const ac = res?.ac?.find((a) => typeof a.lat === 'number');
    if (ac) return normalizeAc(ac, res.now, feed.source);
  }
  return null;
}

/** The first feed with a position for this aircraft, or null when none can see it. */
export async function fetchLive(hex?: string, callsign?: string, feeds: FeedId[] = env.liveFeeds): Promise<LivePosition | null> {
  for (const id of feeds) {
    const feed = FEEDS[id];
    if (!feed) continue;
    try {
      const p = await fromFeed(feed, hex, callsign);
      if (p) return p;
    } catch {
      // Rate-limited, down or slow: try the next feed.
    }
  }
  return null;
}
