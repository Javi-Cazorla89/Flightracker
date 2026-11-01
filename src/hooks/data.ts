// Data hooks. Polling pauses while the tab is hidden (TanStack Query's default), and the server
// shares one upstream call per interval across every open tab.
import { useQuery } from '@tanstack/react-query';
import type { FlightSummary } from '@shared/types';
import { api, ApiError } from '../lib/api';

const noRetryOn4xx = (count: number, err: unknown) => !(err instanceof ApiError && err.status < 500) && count < 2;

export function useFlight(number: string, date?: string) {
  return useQuery({
    queryKey: ['flight', number, date],
    queryFn: () => api.flight(number, date),
    refetchInterval: 60_000,
    retry: noRetryOn4xx,
  });
}

export function useLive(flight: FlightSummary | undefined, date?: string) {
  const hex = flight?.aircraft.hex;
  const callsign = flight?.callsign;
  const number = flight?.number.replace(/\s+/g, '');
  const done = flight?.status === 'arrived' || flight?.status === 'canceled';
  return useQuery({
    queryKey: ['live', hex, callsign],
    queryFn: () => api.live(hex, callsign, number, date),
    enabled: !!(hex || callsign),
    refetchInterval: done ? false : 10_000,
    retry: noRetryOn4xx,
  });
}

export function useTurbulence(flight: FlightSummary | undefined, date?: string) {
  return useQuery({
    queryKey: ['turbulence', flight?.id],
    queryFn: () => api.turbulence(flight!.number.replace(/\s+/g, ''), date),
    enabled: !!flight && flight.status !== 'arrived' && flight.status !== 'canceled',
    refetchInterval: 10 * 60_000,
    staleTime: 5 * 60_000,
    retry: noRetryOn4xx,
  });
}

export function useAircraft(reg: string | undefined) {
  return useQuery({
    queryKey: ['aircraft', reg],
    queryFn: () => api.aircraft(reg!),
    enabled: !!reg,
    staleTime: Infinity,
    retry: noRetryOn4xx,
  });
}

export function useWeather(lat: number | undefined, lon: number | undefined) {
  return useQuery({
    queryKey: ['weather', lat, lon],
    queryFn: () => api.weather(lat!, lon!),
    enabled: lat != null && lon != null,
    refetchInterval: 15 * 60_000,
  });
}

export function useHealth() {
  return useQuery({ queryKey: ['health'], queryFn: api.health, staleTime: Infinity });
}
