// Minimal History-API router: "/" is search, "/flight/:number?date=YYYY-MM-DD" is the flight view.
import { useEffect, useState } from 'react';

export type Route = { name: 'search' } | { name: 'flight'; number: string; date?: string };

export function parse(loc: Location = window.location): Route {
  const m = loc.pathname.match(/^\/flight\/([^/]+)\/?$/);
  if (m) return { name: 'flight', number: decodeURIComponent(m[1]), date: new URLSearchParams(loc.search).get('date') ?? undefined };
  return { name: 'search' };
}

export function navigate(to: Route) {
  const url = to.name === 'flight' ? `/flight/${encodeURIComponent(to.number)}${to.date ? `?date=${to.date}` : ''}` : '/';
  if (url !== window.location.pathname + window.location.search) history.pushState(null, '', url);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

export function useRoute(): Route {
  const [route, setRoute] = useState(parse);
  useEffect(() => {
    const on = () => setRoute(parse());
    window.addEventListener('popstate', on);
    return () => window.removeEventListener('popstate', on);
  }, []);
  return route;
}
