// Thin client for the Flightracker API. Errors carry the server's message for the UI.
import type { AircraftInfo, FlightSummary, LiveResponse, SurfaceWeather, TurbulenceForecast } from '@shared/types';

export class ApiError extends Error {
  constructor(public status: number, message: string, public detail?: string) {
    super(message);
  }
}

async function get<T>(path: string): Promise<T> {
  const res = await fetch(path);
  const body = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
  if (!res.ok) throw new ApiError(res.status, body.error ?? `HTTP ${res.status}`, body.detail);
  return body as T;
}

const q = (params: Record<string, string | undefined>) => {
  const s = new URLSearchParams(Object.entries(params).filter(([, v]) => v) as [string, string][]).toString();
  return s ? `?${s}` : '';
};

export const api = {
  health: () => get<{ mock: boolean; mockFlights: string[] }>('/api/health'),
  flight: (number: string, date?: string) => get<FlightSummary>(`/api/flight/${encodeURIComponent(number)}${q({ date })}`),
  live: (hex?: string, callsign?: string, flight?: string, date?: string) => get<LiveResponse>(`/api/live${q({ hex, callsign, flight, date })}`),
  aircraft: (reg: string) => get<AircraftInfo>(`/api/aircraft/${encodeURIComponent(reg)}`),
  weather: (lat: number, lon: number) => get<SurfaceWeather>(`/api/weather${q({ lat: String(lat), lon: String(lon) })}`),
  turbulence: (number: string, date?: string) => get<TurbulenceForecast>(`/api/turbulence/${encodeURIComponent(number)}${q({ date })}`),
};
