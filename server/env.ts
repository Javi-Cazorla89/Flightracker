// Server configuration from the environment (.env is loaded by tsx --env-file-if-exists).

export const env = {
  port: Number(process.env.API_PORT ?? 8787),
  rapidApiKey: process.env.RAPIDAPI_KEY ?? '',
  aeroDataBoxHost: process.env.AERODATABOX_HOST ?? 'aerodatabox.p.rapidapi.com',
  adsbxHost: process.env.ADSBX_HOST ?? 'adsbexchange-com1.p.rapidapi.com',
  liveTtlMs: Number(process.env.LIVE_TTL_SECONDS ?? 8) * 1000,
  // With no key there is nothing to call, so fall back to fixtures.
  mock: process.env.MOCK === '1' || !process.env.RAPIDAPI_KEY,
};
