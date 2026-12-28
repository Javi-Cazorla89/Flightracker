# Flightracker

[![CI](https://github.com/Javi-Cazorla89/Flightracker/actions/workflows/ci.yml/badge.svg)](https://github.com/Javi-Cazorla89/Flightracker/actions/workflows/ci.yml)

Follow one flight in detail: where it is on a globe, the aircraft in 3D, how late it is running, and a
**forecast of the turbulence on the rest of the route**, with how likely it is, how strong, when, and why.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/flight-tracker-dark.jpg">
  <img src="docs/flight-tracker-light.jpg" alt="A demo flight from Denver to San Francisco: the route on a map with a stretch of light turbulence in yellow, the time to arrival, and the Boeing 787-9 in 3D.">
</picture>

*A demo flight. The yellow stretch of the route is light turbulence. Map © OpenStreetMap contributors © CARTO.*

- **Turbulence from public weather data.** Wind shear, Ellrod index, Richardson number, convection and mountain
  waves along the route, turned into probabilities and raised by pilot reports. [How it works](#turbulence-forecast)
- **Free live positions with fallbacks.** Two community ADS-B networks, then the last known position over oceans.
- **Works without an account.** Demo mode has five simulated flights over real weather.

**Built with** TypeScript, React, Three.js, MapLibre and Hono, with Vitest for the tests.

I built this with help from [Claude Code](https://claude.com/claude-code).

## Run it

You need Node 22.9 or newer.

```bash
npm install
cp .env.example .env   # then add your RapidAPI key (or leave MOCK=1)
npm run dev            # API on :8787, web on http://localhost:5173
```

With `MOCK=1` (the default, and automatic when no key is set) the app serves five demo flights whose
times follow the clock, so they're always mid-air: `IB3170` (A321neo), `FR8364` (737 MAX 8), `BA117`
(777-300ER), `UA512` (787-9) and `VY1002` (A320neo, not departed yet). Turbulence for demo flights
still uses **real** weather.

### Real flights

You need one RapidAPI subscription, **AeroDataBox**, which provides flight status by number, airports and
aircraft details by registration. Put your key in `.env` as `RAPIDAPI_KEY` and set `MOCK=0`.

Live positions come from free community ADS-B networks, with no key and no cost:

1. **[adsb.lol](https://adsb.lol)**, the main feed. Its data is ODbL, so the app credits it.
2. **[adsb.fi](https://adsb.fi)**, the backup, used when adsb.lol errors, rate-limits or can't see the
   aircraft.
3. **AeroDataBox's own last position for the flight**, which covers stretches the community receivers
   can't see, such as oceans. The app shows it as "Estimated position" and dead-reckons from it.

The order is set by `LIVE_FEEDS`. If you ever buy ADS-B Exchange on RapidAPI, add `adsbx` to the list:
it uses the same format.

The server keeps the key private and caches aggressively to protect quotas:

| Data | Cached for |
|---|---|
| Live position (shared by every open tab) | 8 s (`LIVE_TTL_SECONDS`), about 7 feed requests a minute per flight |
| Flight status | 5 min |
| Aircraft details | 7 days, on disk in `.cache/` |
| Weather columns | 45 min |
| Turbulence forecast | 10 min per flight |

`GET /api/health` shows upstream calls per host in the last minute.

## Turbulence forecast

`server/turbulence/` estimates turbulence along the remaining route from public data. The method:

1. **Route.** Sample the great circle every ~150 km. Each point gets an ETA and an altitude: climb, the
   cruise level for the type or the ADS-B selected altitude, and descent by the 3:1 rule.
2. **Weather.** One batched Open-Meteo (GFS) request fetches winds, temperatures and heights at
   850–200 hPa, plus CAPE and weather codes. It covers each point and points 50 km either side, so
   horizontal gradients can be computed.
3. **Diagnostics** at the flight level:
   - vertical wind shear
   - Ellrod TI1 (shear × deformation)
   - Richardson number
   - convection (CAPE, thunderstorms)
   - mountain-wave potential
4. **EDR.** Each diagnostic maps to eddy dissipation rate, then they are combined in the GTG style. Pilot
   reports and SIGMETs / G-AIRMETs from aviationweather.gov raise the estimate where they apply. The
   result is scaled for the aircraft class, since regionals feel more than widebodies.
5. **Probabilities.** Chance of light, moderate and severe (ICAO EDR bands 0.10 / 0.20 / 0.45) per
   stretch, with uncertainty that grows with lead time. Stretches are combined for the whole flight
   assuming ~300 km turbulence patches.

It is an estimate, not an operational forecast, and the UI says so.

## 3D aircraft

Every type in `shared/aircraft.ts` gets a procedural model built from its real length, span, height,
fuselage diameter, sweep, engines and winglet style. It is painted in the airline's livery
(`shared/liveries.ts`) with titles and the registration. To use a detailed model for a type instead, see
[public/models/README.md](public/models/README.md).

In the flight view, the **cube** button puts the aircraft on the map at its live position, with a chase
camera.

## Lucent

`src/lucent/bundle.css` and `bundle.js` are vendored from the Lucent design system. `tokens.css` is
generated from `vendor/lucent/tokens.json` by `npm run lucent:tokens`, which runs before `dev` and `build`.
That script fails if the stylesheet uses a variable no token defines.

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | API (tsx watch) and Vite together |
| `npm test` | Turbulence maths, geometry, provider normalizers and fallbacks, caching, the API in demo mode |
| `npm run build` then `npm start` | Production: the API also serves `dist/` |
| `npm run serve` | Both of the above in one go |

## Credits and licences

- The aircraft models are by other people and keep their own Creative Commons licences, most of them
  **non-commercial**. See [public/models/CREDITS.md](public/models/CREDITS.md).
- Live positions © [adsb.lol](https://adsb.lol) contributors (ODbL). Weather from [Open-Meteo](https://open-meteo.com)
  and [aviationweather.gov](https://aviationweather.gov). Map © OpenStreetMap contributors © CARTO.
