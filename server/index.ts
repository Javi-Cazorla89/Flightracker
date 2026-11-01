// Flightracker API. Keeps the RapidAPI key server-side; the web app only talks to /api.
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { logger } from 'hono/logger';
import type { ApiError } from '../shared/types.ts';
import { cached, cacheStats } from './cache.ts';
import { env } from './env.ts';
import { getAircraft, getFlight, getLive, NotFound } from './flights.ts';
import { callCounts, UpstreamError } from './http.ts';
import { MOCK_SEEDS } from './fixtures/flights.ts';
import { fetchSurface } from './providers/openmeteo.ts';
import { forecastTurbulence } from './turbulence/index.ts';

const app = new Hono();
app.use('/api/*', logger());

app.onError((err, c) => {
  const body: ApiError = { error: err.message };
  if (err instanceof NotFound) return c.json(body, 404);
  if (err instanceof UpstreamError) {
    const status = err.status === 429 ? 429 : 502;
    return c.json({ error: err.status === 429 ? 'The flight data quota is used up for now' : 'A data provider failed', detail: err.message }, status);
  }
  console.error(err);
  return c.json(body, 500);
});

app.get('/api/health', (c) =>
  c.json({
    mock: env.mock,
    mockFlights: env.mock ? MOCK_SEEDS.map((s) => s.number) : [],
    cache: cacheStats,
    calls: Object.fromEntries(Object.entries(callCounts).map(([h, v]) => [h, { total: v.total, lastMinute: v.lastMinute.length }])),
  }),
);

app.get('/api/flight/:number', async (c) => c.json(await getFlight(c.req.param('number'), c.req.query('date') || undefined)));

app.get('/api/live', async (c) => {
  // With the flight number, AeroDataBox's position (from the flight lookup the client already polls, so
  // usually cached) backs up the ADS-B feeds where they have no coverage.
  const number = c.req.query('flight');
  const flight = number ? await getFlight(number, c.req.query('date') || undefined).catch(() => null) : null;
  return c.json(await getLive(c.req.query('hex') || undefined, c.req.query('callsign') || undefined, flight?.location));
});

app.get('/api/aircraft/:reg', async (c) => c.json(await getAircraft(c.req.param('reg'))));

app.get('/api/weather', async (c) => {
  const lat = Number(c.req.query('lat'));
  const lon = Number(c.req.query('lon'));
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return c.json({ error: 'lat and lon are required' }, 400);
  return c.json(await fetchSurface(lat, lon));
});

app.get('/api/turbulence/:number', async (c) => {
  const flight = await getFlight(c.req.param('number'), c.req.query('date') || undefined);
  const live = await getLive(flight.aircraft.hex, flight.callsign, flight.location);
  const position = live.coverage === 'none' ? null : live.position;
  // Recompute every 10 minutes per flight; the weather model only updates hourly.
  const bucket = Math.floor(Date.now() / 600_000);
  return c.json(await cached(`turb:${flight.id}:${bucket}`, 10 * 60_000, () => forecastTurbulence(flight, position)));
});

// Production: serve the built web app.
app.use('/*', serveStatic({ root: './dist' }));
app.get('*', serveStatic({ path: './dist/index.html' }));

serve({ fetch: app.fetch, port: env.port }, () => {
  console.log(`Flightracker API on http://localhost:${env.port} (${env.mock ? 'MOCK data' : 'live RapidAPI data'})`);
});
