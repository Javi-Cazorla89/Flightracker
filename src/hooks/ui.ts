// Small UI hooks: the effective Lucent theme, motion preference, a coarse clock and unit settings.
import { createContext, useContext, useEffect, useState } from 'react';
import { DEFAULT_UNITS, type Units } from '../lib/format';

/** The data-theme Lucent set on <html> ("light", "dark", "light-hc", "dark-hc"). */
export function useTheme(): string {
  const read = () => document.documentElement.getAttribute('data-theme') ?? 'light';
  const [theme, setTheme] = useState(read);
  useEffect(() => {
    const mo = new MutationObserver(() => setTheme(read()));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => mo.disconnect();
  }, []);
  return theme;
}

export const isDarkTheme = (t: string) => t.startsWith('dark');

export function useMediaQuery(q: string): boolean {
  const [m, setM] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const on = () => setM(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [q]);
  return m;
}

export const useReducedMotion = () => useMediaQuery('(prefers-reduced-motion: reduce)');

/** Re-renders every `ms` so relative times ("in 12 min") stay current. */
export function useNow(ms = 15_000): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), ms);
    return () => window.clearInterval(id);
  }, [ms]);
  return now;
}

export const UnitsContext = createContext<{ units: Units; setUnits: (u: Units) => void }>({ units: DEFAULT_UNITS, setUnits: () => {} });
export const useUnits = () => useContext(UnitsContext);
