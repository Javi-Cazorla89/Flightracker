// fetch with a timeout, typed errors and per-host call counters (shown on /api/health).
import { env } from './env.ts';

export class UpstreamError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export const callCounts: Record<string, { total: number; lastMinute: number[] }> = {};

function count(host: string) {
  const c = (callCounts[host] ??= { total: 0, lastMinute: [] });
  const now = Date.now();
  c.total++;
  c.lastMinute = c.lastMinute.filter((t) => now - t < 60_000).concat(now);
}

export async function getJson<T>(url: string, init: RequestInit = {}, timeoutMs = 12_000): Promise<T> {
  const host = new URL(url).host;
  count(host);
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) }).catch((err: Error) => {
    // No answer at all (offline, DNS, timeout) is the provider's failure too, not ours.
    throw new UpstreamError(502, `${host}: ${err.message}`);
  });
  if (res.status === 204) return null as T;
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new UpstreamError(res.status, `${host} ${res.status}: ${body.slice(0, 200)}`);
  }
  return (await res.json()) as T;
}

export function rapidApi<T>(host: string, path: string): Promise<T> {
  return getJson<T>(`https://${host}${path}`, {
    headers: { 'x-rapidapi-key': env.rapidApiKey, 'x-rapidapi-host': host },
  });
}
