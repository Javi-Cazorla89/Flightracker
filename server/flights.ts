// Flight, live-position and aircraft lookups, real or mock, with the caching that protects the quotas.
import type { AircraftInfo, FlightSummary, LivePosition, LiveResponse, TrailPoint } from '../shared/types.ts';
import { cached, diskCached } from './cache.ts';
import { env } from './env.ts';
import { findSeed, mockRawFlight, MOCK_SEEDS, seedByHex, T0 } from './fixtures/flights.ts';
import { mockLive } from './mock.ts';
import { fetchLive } from './providers/adsb.ts';
import { fetchAircraft, fetchFlights, normalizeAircraft, normalizeFlight, pickRelevant } from './providers/aerodatabox.ts';

export class NotFound extends Error {}

export const FLIGHT_RE = /^([A-Z0-9]{2}|[A-Z]{3})(\d{1,4}[A-Z]?)$/;

export function normalizeNumber(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

const isoDate = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export async function getFlight(input: string, date?: string): Promise<FlightSummary> {
  const number = normalizeNumber(input);
  if (!FLIGHT_RE.test(number)) throw new NotFound(`"${input}" doesn't look like a flight number`);

  if (env.mock) {
    const seed = findSeed(number);
    if (!seed) throw new NotFound(`No mock flight ${number}. Try ${MOCK_SEEDS.map((s) => s.number).join(', ')}.`);
    return normalizeFlight(mockRawFlight(seed), isoDate(T0), 'mock');
  }

  // Without a date, look at today and then yesterday (a late departure may still be airborne).
  const dates = date ? [date] : [isoDate(Date.now()), isoDate(Date.now() - 86_400_000)];
  for (const d of dates) {
    const flights = await cached(`adb:${number}:${d}`, 5 * 60_000, async () =>
      (await fetchFlights(number, d)).map((raw) => normalizeFlight(raw, d, 'aerodatabox')),
    );
    const pick = pickRelevant(flights);
    if (pick) return pick;
  }
  throw new NotFound(`No flight ${number} found${date ? ` on ${date}` : ' today or yesterday'}`);
}

// Real tracks are built up from the positions we poll, per aircraft.
const trails = new Map<string, TrailPoint[]>();
const lastSeen = new Map<string, LivePosition>();

function remember(p: LivePosition): TrailPoint[] {
  const key = p.hex || p.callsign || '?';
  const trail = trails.get(key) ?? [];
  const t = Date.parse(p.timestamp);
  if (!trail.length || trail[trail.length - 1].t !== t) {
    trail.push({ t, lat: p.lat, lon: p.lon, alt: p.altitudeFt, gs: p.groundSpeedKt, vr: p.verticalRateFpm, track: p.track });
    if (trail.length > 3000) trail.splice(0, trail.length - 3000);
  }
  trails.set(key, trail);
  lastSeen.set(key, p);
  return trail;
}

/**
 * Live position from the ADS-B feeds. `fallback` is AeroDataBox's last position for the flight, used when
 * no feed can see the aircraft (community receivers don't cover oceans).
 */
export async function getLive(hex?: string, callsign?: string, fallback?: LivePosition): Promise<LiveResponse> {
  if (env.mock) {
    const seed = hex ? seedByHex(hex) : callsign ? findSeed(callsign) : undefined;
    if (!seed) return { position: null, trail: [], coverage: 'none' };
    const live = mockLive(seed);
    return { ...live, coverage: live.position ? 'live' : 'none' };
  }
  const key = hex || callsign;
  if (!key) return { position: null, trail: [], coverage: 'none' };
  const position = await cached(`live:${key}`, env.liveTtlMs, () => fetchLive(hex, callsign));
  if (position) {
    const age = Date.now() - Date.parse(position.timestamp);
    return { position, trail: remember(position), coverage: age < 60_000 ? 'live' : 'stale' };
  }
  // Out of receiver range (oceans, remote areas): the newer of our last fix and AeroDataBox's position,
  // so the client can dead-reckon from it.
  const last = lastSeen.get(key);
  const best = [last, fallback].filter((p): p is LivePosition => !!p).sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp))[0];
  if (best === fallback && best) return { position: best, trail: remember(best), coverage: 'stale' };
  return { position: best ?? null, trail: trails.get(key) ?? [], coverage: best ? 'stale' : 'none' };
}

export async function getAircraft(reg: string): Promise<AircraftInfo> {
  const key = reg.toUpperCase();
  if (env.mock) {
    const seed = MOCK_SEEDS.find((s) => s.aircraft.reg === key);
    if (!seed) throw new NotFound(`No aircraft ${key}`);
    return normalizeAircraft(seed.registry);
  }
  return diskCached('aircraft', key, 7 * 86_400_000, async () => {
    const raw = await fetchAircraft(key);
    if (!raw) throw new NotFound(`No aircraft ${key}`);
    return normalizeAircraft(raw);
  });
}
