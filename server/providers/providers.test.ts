import { describe, expect, it } from 'vitest';
import { MOCK_SEEDS, mockRawFlight, mockTimes } from '../fixtures/flights.ts';
import { mockLive } from '../mock.ts';
import { normalizeAc } from './adsbx.ts';
import { adbTime, normalizeAircraft, normalizeFlight, pickRelevant } from './aerodatabox.ts';

describe('AeroDataBox normalizer', () => {
  it("parses AeroDataBox's space-separated UTC times", () => {
    expect(adbTime({ utc: '2026-11-01 09:15Z' })).toBe('2026-11-01T09:15:00.000Z');
    expect(adbTime({})).toBeUndefined();
  });

  it('normalizes a flight, resolving the aircraft type from the model text', () => {
    const seed = MOCK_SEEDS[0];
    const f = normalizeFlight(mockRawFlight(seed), '2026-11-01', 'mock');
    expect(f.id).toBe('IB3170-2026-11-01');
    expect(f.aircraft).toMatchObject({ registration: 'EC-NIA', hex: '3466c5', typeCode: 'A21N' });
    expect(f.departure.airport.iata).toBe('MAD');
    expect(f.greatCircleKm).toBeGreaterThan(1200);
    expect(f.greatCircleKm).toBeLessThan(1300);
    expect(f.status).toBe('en-route');
  });

  it('picks the airborne leg, else the next departure', () => {
    const [a, b] = MOCK_SEEDS.map((s) => normalizeFlight(mockRawFlight(s), '2026-11-01', 'mock'));
    expect(pickRelevant([{ ...a, status: 'scheduled' }, b])?.number).toBe(b.number);
    expect(pickRelevant([])).toBeNull();
  });

  it('normalizes aircraft details', () => {
    const a = normalizeAircraft(MOCK_SEEDS[2].registry);
    expect(a).toMatchObject({ registration: 'G-STBL', typeCode: 'B77W', seats: 299 });
  });
});

describe('ADS-B Exchange normalizer', () => {
  it('handles airborne and on-ground reports', () => {
    const now = Date.parse('2026-11-01T12:00:00Z');
    const air = normalizeAc({ hex: '3466C5', flight: 'IBE3170 ', lat: 45, lon: -2, alt_baro: 37000, gs: 450, track: 12, baro_rate: -64, seen_pos: 2 }, now);
    expect(air).toMatchObject({ hex: '3466c5', callsign: 'IBE3170', altitudeFt: 37000, onGround: false });
    expect(air?.timestamp).toBe('2026-11-01T11:59:58.000Z');
    const ground = normalizeAc({ hex: 'abc', lat: 1, lon: 2, alt_baro: 'ground' }, now);
    expect(ground).toMatchObject({ onGround: true, altitudeFt: null });
    expect(normalizeAc({ hex: 'abc' })).toBeNull();
  });
});

describe('mock track', () => {
  it('climbs, cruises and arrives on time along the great circle', () => {
    const seed = MOCK_SEEDS[0];
    const t = mockTimes(seed);
    const mid = mockLive(seed, (t.wheelsOff + t.wheelsOn) / 2).position!;
    expect(mid.altitudeFt).toBeGreaterThan(seed.cruiseFt - 500);
    expect(mid.onGround).toBe(false);
    const end = mockLive(seed, t.wheelsOn - 1000).position!;
    expect(end.lat).toBeCloseTo(51.47, 0);
    expect(mockLive(seed, t.offBlock - 60_000).position).toBeNull();
  });
});
