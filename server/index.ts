// Starts the API. The routes are in app.ts, so the tests can call them without opening a port.
import { serve } from '@hono/node-server';
import { app } from './app.ts';
import { env } from './env.ts';

serve({ fetch: app.fetch, port: env.port }, () => {
  console.log(`Flightracker API on http://localhost:${env.port} (${env.mock ? 'MOCK data' : 'live RapidAPI data'})`);
});
