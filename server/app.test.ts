import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { FlightSummary, LiveResponse } from '../shared/types.ts';

// The whole API in demo mode, without opening a port or touching the network.
let app: typeof import('./app.ts').app;

beforeAll(async () => {
  vi.stubEnv('MOCK', '1');
  vi.stubGlobal('fetch', () => Promise.reject(new Error('the tests must not use the network')));
  vi.spyOn(console, 'log').mockImplementation(() => {});
  ({ app } = await import('./app.ts'));
});

describe('API in demo mode', () => {
  it('lists the demo flights', async () => {
    const body = await (await app.request('/api/health')).json();
    expect(body.mock).toBe(true);
    expect(body.mockFlights).toContain('IB 3170');
  });

  it('finds a flight however the number is typed', async () => {
    for (const typed of ['IB3170', 'ib 3170', 'IB-3170']) {
      const res = await app.request(`/api/flight/${encodeURIComponent(typed)}`);
      expect(res.status).toBe(200);
      const flight = (await res.json()) as FlightSummary;
      expect(flight.number.replace(/\s/g, '')).toBe('IB3170');
    }
  });

  it('answers 404 for an unknown flight and for text that is not a flight number', async () => {
    for (const number of ['ZZ9999', 'hello']) {
      const res = await app.request(`/api/flight/${number}`);
      expect(res.status).toBe(404);
      expect((await res.json()).error).toBeTruthy();
    }
  });

  it('gives an airborne demo flight a position and the track behind it', async () => {
    const flight = (await (await app.request('/api/flight/IB3170')).json()) as FlightSummary;
    const live = (await (await app.request(`/api/live?hex=${flight.aircraft.hex}`)).json()) as LiveResponse;
    expect(live.coverage).toBe('live');
    expect(live.position?.onGround).toBe(false);
    expect(live.trail.length).toBeGreaterThan(10);
  });

  it('rejects a weather request without coordinates', async () => {
    expect((await app.request('/api/weather?lat=abc&lon=2')).status).toBe(400);
  });

  it('answers 502, not a crash, when a provider cannot be reached', async () => {
    const res = await app.request('/api/weather?lat=41.3&lon=2.1');
    expect(res.status).toBe(502);
    expect((await res.json()).error).toBe('A data provider failed');
  });
});
