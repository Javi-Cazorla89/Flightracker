// Simulated ADS-B track for mock flights: climb, cruise and descent along the great circle, with the
// speed and altitude texture of a real track (gentle oscillations, a shallow step near top of climb).
import type { LivePosition, TrailPoint } from '../shared/types.ts';
import { bearing, distanceKm, interpolate, KM_PER_NM } from '../shared/geo.ts';
import { mockAirports, mockTimes, type MockSeed } from './fixtures/flights.ts';

interface Sample {
  lat: number;
  lon: number;
  alt: number;
  gs: number;
  vr: number;
  track: number;
}

function profile(seed: MockSeed) {
  const t = mockTimes(seed);
  const dep = mockAirports[seed.from].location;
  const arr = mockAirports[seed.to].location;
  const D = distanceKm(dep, arr);
  const A = (t.wheelsOn - t.wheelsOff) / 60_000; // airborne minutes
  const tc = Math.min(22, A * 0.25);
  const td = Math.min(28, A * 0.3);

  // Unscaled ground speed by minute airborne; integrated, then scaled so the track lands on time.
  const rawSpeed = (m: number) => {
    if (m < tc) return 170 + (440 - 170) * (m / tc);
    if (m > A - td) return 440 - (440 - 150) * ((m - (A - td)) / td);
    return 470 + 12 * Math.sin(m / 9);
  };
  const step = 1 / 6; // 10 s
  const cum: number[] = [0];
  for (let m = step; m <= A + 1e-9; m += step) cum.push(cum[cum.length - 1] + (rawSpeed(m) * step) / 60);
  const scale = (D / KM_PER_NM) / cum[cum.length - 1];

  const altitude = (m: number) => {
    const cruise = seed.cruiseFt;
    if (m <= 0 || m >= A) return 0;
    if (m < tc) {
      const x = m / tc;
      // Level off briefly at FL100-ish, like a real departure.
      const eased = 1 - Math.pow(1 - x, 1.7);
      return Math.round(cruise * eased + (x > 0.3 && x < 0.4 ? -400 : 0));
    }
    if (m > A - td) return Math.round(cruise * Math.pow(1 - (m - (A - td)) / td, 1.25));
    return Math.round(cruise + 25 * Math.sin(m * 1.7));
  };

  const at = (ms: number): Sample => {
    const m = Math.max(0, Math.min(A, (ms - t.wheelsOff) / 60_000));
    const i = Math.min(cum.length - 1, Math.floor(m / step));
    const nm = cum[i] * scale;
    const f = Math.min(1, (nm * KM_PER_NM) / D);
    const p = interpolate(dep, arr, f);
    const ahead = interpolate(dep, arr, Math.min(1, f + 0.002));
    const alt = altitude(m);
    const vr = Math.round((altitude(m + 0.5) - altitude(m - 0.5)) / 1);
    return { lat: p.lat, lon: p.lon, alt, gs: Math.round(rawSpeed(m) * scale), vr, track: Math.round(bearing(p, f >= 1 ? arr : ahead)) };
  };
  return { t, at, dep, arr };
}

export function mockLive(seed: MockSeed, now = Date.now()): { position: LivePosition | null; trail: TrailPoint[] } {
  const { t, at, dep, arr } = profile(seed);
  const base = {
    hex: seed.aircraft.modeS.toLowerCase(),
    callsign: seed.callSign,
    registration: seed.aircraft.reg,
    typeCode: seed.registry.icaoCode,
    squawk: '4521',
    selectedAltitudeFt: seed.cruiseFt,
    timestamp: new Date(now).toISOString(),
    source: 'mock' as const,
  };
  if (now < t.offBlock) return { position: null, trail: [] };
  if (now < t.wheelsOff || now > t.wheelsOn) {
    const p = now < t.wheelsOff ? dep : arr;
    return {
      position: { ...base, lat: p.lat, lon: p.lon, altitudeFt: null, groundSpeedKt: now > t.inBlock ? 0 : 14, track: null, verticalRateFpm: 0, onGround: true },
      trail: [],
    };
  }
  const trail: TrailPoint[] = [];
  const stride = Math.max(20_000, (now - t.wheelsOff) / 1200);
  for (let ms = t.wheelsOff; ms <= now; ms += stride) {
    const s = at(ms);
    trail.push({ t: ms, lat: s.lat, lon: s.lon, alt: s.alt, gs: s.gs, vr: s.vr, track: s.track });
  }
  const s = at(now);
  trail.push({ t: now, lat: s.lat, lon: s.lon, alt: s.alt, gs: s.gs, vr: s.vr, track: s.track });
  return {
    position: { ...base, lat: s.lat, lon: s.lon, altitudeFt: s.alt, groundSpeedKt: s.gs, track: s.track, verticalRateFpm: s.vr, onGround: false },
    trail,
  };
}
