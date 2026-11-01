// Open-Meteo (free, no key): upper-air columns for the turbulence engine and surface weather.
import type { SurfaceWeather } from '../../shared/types.ts';
import type { LatLon } from '../../shared/geo.ts';
import { cached } from '../cache.ts';
import { getJson } from '../http.ts';

const BASE = 'https://api.open-meteo.com/v1/forecast';
export const LEVELS = [850, 700, 500, 400, 300, 250, 200] as const;
export type Level = (typeof LEVELS)[number];

export interface LevelSeries {
  u: number[]; // m/s, eastward
  v: number[]; // m/s, northward
  t: number[]; // K
  z: number[]; // geopotential height, m
}
export interface Column {
  lat: number;
  lon: number;
  elevation: number; // m
  times: number[]; // epoch seconds, hourly
  levels: Record<Level, LevelSeries>;
  cape: number[];
  liftedIndex: number[];
  weatherCode: number[];
}

interface RawLocation {
  latitude: number;
  longitude: number;
  elevation: number;
  hourly: Record<string, (number | null)[]>;
}

const hourlyVars = [
  ...LEVELS.flatMap((l) => [`wind_speed_${l}hPa`, `wind_direction_${l}hPa`, `temperature_${l}hPa`, `geopotential_height_${l}hPa`]),
  'cape',
  'lifted_index',
  'weather_code',
];

const num = (a: (number | null)[] | undefined, fallback = 0) => (a ?? []).map((x) => (x == null ? fallback : x));

function toColumn(r: RawLocation): Column {
  const levels = {} as Record<Level, LevelSeries>;
  for (const l of LEVELS) {
    const spd = num(r.hourly[`wind_speed_${l}hPa`]);
    const dir = num(r.hourly[`wind_direction_${l}hPa`]);
    // Meteorological direction is where the wind blows FROM.
    levels[l] = {
      u: spd.map((s, i) => -s * Math.sin((dir[i] * Math.PI) / 180)),
      v: spd.map((s, i) => -s * Math.cos((dir[i] * Math.PI) / 180)),
      t: num(r.hourly[`temperature_${l}hPa`]).map((c) => c + 273.15),
      z: num(r.hourly[`geopotential_height_${l}hPa`]),
    };
  }
  return {
    lat: r.latitude,
    lon: r.longitude,
    elevation: r.elevation ?? 0,
    times: num(r.hourly.time),
    levels,
    cape: num(r.hourly.cape),
    liftedIndex: num(r.hourly.lifted_index, 10),
    weatherCode: num(r.hourly.weather_code),
  };
}

/** Columns for many points, snapped to a 0.25° grid. Batches are cached for the current model hour. */
export async function fetchColumns(points: LatLon[], forecastHours: number): Promise<Column[]> {
  const hour = Math.floor(Date.now() / 3_600_000);
  const hours = Math.min(48, Math.max(2, Math.ceil(forecastHours) + 1));
  const snap = (x: number) => (Math.round(x * 4) / 4).toFixed(2);

  // Neighbouring samples often snap to the same grid cell: fetch each cell once.
  const cells: string[] = [];
  const cellOf = points.map((p) => {
    const k = `${snap(p.lat)},${snap(p.lon)}`;
    let i = cells.indexOf(k);
    if (i < 0) i = cells.push(k) - 1;
    return i;
  });

  const columns: Column[] = [];
  for (let s = 0; s < cells.length; s += 80) {
    const batch = cells.slice(s, s + 80);
    const lats = batch.map((c) => c.split(',')[0]).join(',');
    const lons = batch.map((c) => c.split(',')[1]).join(',');
    const cols = await cached(`om:${lats}:${lons}:${hour}:${hours}`, 45 * 60_000, async () => {
      const url =
        `${BASE}?latitude=${lats}&longitude=${lons}&hourly=${hourlyVars.join(',')}` +
        `&wind_speed_unit=ms&forecast_hours=${hours}&past_hours=1&timeformat=unixtime&timezone=GMT&models=gfs_seamless`;
      const res = await getJson<RawLocation | RawLocation[]>(url, {}, 20_000);
      return (Array.isArray(res) ? res : [res]).map(toColumn);
    });
    columns.push(...cols);
  }
  return cellOf.map((i) => columns[i]);
}

const WMO: Record<number, string> = {
  0: 'Clear', 1: 'Mainly clear', 2: 'Partly cloudy', 3: 'Overcast', 45: 'Fog', 48: 'Freezing fog',
  51: 'Light drizzle', 53: 'Drizzle', 55: 'Heavy drizzle', 56: 'Freezing drizzle', 57: 'Freezing drizzle',
  61: 'Light rain', 63: 'Rain', 65: 'Heavy rain', 66: 'Freezing rain', 67: 'Freezing rain',
  71: 'Light snow', 73: 'Snow', 75: 'Heavy snow', 77: 'Snow grains', 80: 'Light showers', 81: 'Showers',
  82: 'Violent showers', 85: 'Snow showers', 86: 'Heavy snow showers', 95: 'Thunderstorm',
  96: 'Thunderstorm with hail', 99: 'Thunderstorm with heavy hail',
};
export const describeWeather = (code: number) => WMO[code] ?? 'Unknown';

export async function fetchSurface(lat: number, lon: number): Promise<SurfaceWeather> {
  const k = `surface:${lat.toFixed(2)},${lon.toFixed(2)}`;
  return cached(k, 15 * 60_000, async () => {
    const url =
      `${BASE}?latitude=${lat}&longitude=${lon}` +
      `&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,wind_direction_10m,wind_gusts_10m,cloud_cover,visibility,is_day` +
      `&wind_speed_unit=kn&timezone=GMT`;
    const r = await getJson<{ current: Record<string, number | string> }>(url);
    const c = r.current;
    return {
      temperatureC: Number(c.temperature_2m),
      apparentC: Number(c.apparent_temperature),
      windKt: Number(c.wind_speed_10m),
      windDir: Number(c.wind_direction_10m),
      gustKt: Number(c.wind_gusts_10m),
      visibilityKm: c.visibility == null ? null : Number(c.visibility) / 1000,
      cloudCover: Number(c.cloud_cover),
      weatherCode: Number(c.weather_code),
      description: describeWeather(Number(c.weather_code)),
      isDay: Number(c.is_day) === 1,
      time: new Date(String(c.time) + 'Z').toISOString(),
    };
  });
}
