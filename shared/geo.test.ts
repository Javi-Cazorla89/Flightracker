import { describe, expect, it } from 'vitest';
import { bearing, destination, distanceKm, greatCircle, interpolate, normalizeLon, progressAlong } from './geo.ts';

const LHR = { lat: 51.47, lon: -0.4543 };
const JFK = { lat: 40.6413, lon: -73.7781 };
const HND = { lat: 35.5494, lon: 139.7798 };
const SFO = { lat: 37.6213, lon: -122.379 };

describe('great circles', () => {
  it('measures a quarter of the equator', () => {
    expect(distanceKm({ lat: 0, lon: 0 }, { lat: 0, lon: 90 })).toBeCloseTo((Math.PI / 2) * 6371.0088, 3);
  });

  it('points due east along the equator and due north along a meridian', () => {
    expect(bearing({ lat: 0, lon: 0 }, { lat: 0, lon: 10 })).toBeCloseTo(90);
    expect(bearing({ lat: 0, lon: 0 }, { lat: 10, lon: 0 })).toBeCloseTo(0);
  });

  it('splits a route into parts that add up', () => {
    const mid = interpolate(LHR, JFK, 0.3);
    const total = distanceKm(LHR, JFK);
    expect(distanceKm(LHR, mid)).toBeCloseTo(0.3 * total, 3);
    expect(distanceKm(mid, JFK)).toBeCloseTo(0.7 * total, 3);
  });

  it('comes back to where it started: destination undoes distance and bearing', () => {
    const p = destination(LHR, bearing(LHR, JFK), distanceKm(LHR, JFK));
    expect(p.lat).toBeCloseTo(JFK.lat, 6);
    expect(p.lon).toBeCloseTo(JFK.lon, 6);
  });

  it('draws Tokyo to San Francisco across the Pacific without a jump at the antimeridian', () => {
    const line = greatCircle(HND, SFO);
    for (let i = 1; i < line.length; i++) expect(Math.abs(line[i][0] - line[i - 1][0])).toBeLessThan(5);
    expect(normalizeLon(line[line.length - 1][0])).toBeCloseTo(SFO.lon, 6);
  });
});

describe('progressAlong', () => {
  it('recovers the fraction flown, even slightly off the route', () => {
    const on = interpolate(LHR, JFK, 0.6);
    expect(progressAlong(LHR, JFK, on)).toBeCloseTo(0.6, 4);
    const off = destination(on, bearing(on, JFK) + 90, 40);
    expect(progressAlong(LHR, JFK, off)).toBeCloseTo(0.6, 2);
  });

  it('stays between 0 and 1 behind the start and past the end', () => {
    expect(progressAlong(LHR, JFK, destination(LHR, bearing(LHR, JFK) + 180, 200))).toBe(0);
    expect(progressAlong(LHR, JFK, JFK)).toBeCloseTo(1, 4);
  });
});
