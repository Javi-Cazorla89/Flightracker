// The hero map: a MapLibre globe with the planned route, the flown trail, the remaining route coloured
// by turbulence, airport labels and the live aircraft (smoothed between polls).
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import maplibregl, { type GeoJSONSource, type LngLatBoundsLike } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { FlightSummary, LiveResponse, TurbulenceForecast } from '@shared/types';
import { greatCircle } from '@shared/geo';
import { isDarkTheme, useReducedMotion, useTheme } from '../hooks/ui';
import { useAnimatedPosition, type AnimatedPosition } from '../hooks/useAnimatedPosition';
import * as L from './layers';
import { AircraftLayer } from './aircraftLayer';

const STYLE = {
  dark: 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json',
  light: 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json',
};

export interface FlightMapHandle {
  fitRoute(): void;
}

interface Props {
  flight: FlightSummary;
  live?: LiveResponse;
  turbulence?: TurbulenceForecast;
  follow: boolean;
  show3d: boolean;
  /** Full-screen map: the scroll wheel zooms. Embedded, it scrolls the page and ⌘/Ctrl+scroll zooms. */
  expanded: boolean;
  onPosition?: (p: AnimatedPosition | null) => void;
  /** The person dragged, zoomed or turned the map themselves. */
  onUserMove?: () => void;
}

function routeBounds(f: FlightSummary): LngLatBoundsLike {
  const line = greatCircle(f.departure.airport, f.arrival.airport, 100);
  const lons = line.map((c) => c[0]);
  const lats = line.map((c) => c[1]);
  return [[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]];
}

export const FlightMap = forwardRef<FlightMapHandle, Props>(function FlightMap({ flight, live, turbulence, follow, show3d, expanded, onPosition, onUserMove }, ref) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const ready = useRef(false);
  const aircraft3d = useRef<AircraftLayer | null>(null);
  const theme = useTheme();
  const dark = isDarkTheme(theme);
  const reduced = useReducedMotion();
  const pos = useAnimatedPosition(live);

  // Latest values for the style.load handler, which re-adds everything after a theme switch.
  const state = useRef({ flight, live, turbulence, pos, show3d, onUserMove });
  state.current = { flight, live, turbulence, pos, show3d, onUserMove };

  const pad = () => ({ top: 96, bottom: 120, left: 80, right: 80 });

  useImperativeHandle(ref, () => ({
    fitRoute: () => map.current?.fitBounds(routeBounds(state.current.flight), { padding: pad(), duration: reduced ? 0 : 1200 }),
  }));

  useEffect(() => {
    const m = new maplibregl.Map({
      container: container.current!,
      style: dark ? STYLE.dark : STYLE.light,
      bounds: routeBounds(flight),
      fitBoundsOptions: { padding: pad() },
      attributionControl: { compact: true },
      maxPitch: 70,
      cooperativeGestures: !expanded,
    });
    map.current = m;
    // Camera moves we make carry no originalEvent; one that does came from the person, so stop following.
    const userMove = (e: { originalEvent?: Event }) => e.originalEvent && state.current.onUserMove?.();
    for (const ev of ['dragstart', 'zoomstart', 'rotatestart', 'pitchstart'] as const) m.on(ev, userMove);
    // The hero changes height when the map is expanded; MapLibre only watches the window.
    const resize = new ResizeObserver(() => m.resize());
    resize.observe(container.current!);
    m.on('style.load', () => {
      m.setProjection({ type: 'globe' });
      const d = isDarkTheme(document.documentElement.getAttribute('data-theme') ?? '');
      m.setSky({
        'sky-color': d ? '#05070d' : '#cfe3ff',
        'horizon-color': d ? '#1b2a44' : '#ffffff',
        'fog-color': d ? '#0b1220' : '#eef4ff',
        'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 6, 0.6, 9, 0],
      });
      addLayers(m);
      ready.current = true;
      sync(m);
    });
    return () => {
      ready.current = false;
      resize.disconnect();
      m.remove();
      map.current = null;
    };
    // The map is created once per flight; theme changes swap the style below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flight.id]);

  useEffect(() => {
    const g = map.current?.cooperativeGestures;
    if (g) expanded ? g.disable() : g.enable();
  }, [expanded]);

  // Swap the basemap when the theme flips (not on mount: the map was just created with the right one).
  const styleDark = useRef(dark);
  useEffect(() => {
    const m = map.current;
    if (!m || styleDark.current === dark) return;
    styleDark.current = dark;
    ready.current = false;
    aircraft3d.current = null;
    m.setStyle(dark ? STYLE.dark : STYLE.light);
  }, [dark]);

  function addLayers(m: maplibregl.Map) {
    const accent = L.token('--accent');
    const label = '#ffffff';
    const halo = 'rgba(0,0,0,.7)';
    const sev = (s: keyof typeof L.SEVERITY_TOKEN) => L.token(L.SEVERITY_TOKEN[s]);
    const empty: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] };
    for (const id of ['planned', 'flown', 'ahead', 'turb-label', 'airports', 'aircraft']) m.addSource(id, { type: 'geojson', data: empty });
    if (!m.hasImage('aircraft')) m.addImage('aircraft', L.aircraftIcon(), { pixelRatio: 2 });

    m.addLayer({ id: 'planned', type: 'line', source: 'planned', paint: { 'line-color': dark ? '#ffffff' : '#1c1c1e', 'line-opacity': 0.35, 'line-width': 1.5, 'line-dasharray': [2, 3] } });
    m.addLayer({ id: 'ahead-casing', type: 'line', source: 'ahead', layout: { 'line-cap': 'round' }, paint: { 'line-color': halo, 'line-width': 7, 'line-opacity': 0.45, 'line-blur': 2 } });
    m.addLayer({
      id: 'ahead', type: 'line', source: 'ahead', layout: { 'line-cap': 'round' },
      paint: {
        'line-width': 4,
        'line-color': ['match', ['get', 'severity'], 'light', sev('light'), 'moderate', sev('moderate'), 'severe', sev('severe'), sev('none')],
      },
    });
    m.addLayer({ id: 'flown', type: 'line', source: 'flown', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': accent, 'line-width': 3 } });
    m.addLayer({ id: 'airport-dot', type: 'circle', source: 'airports', paint: { 'circle-radius': 5, 'circle-color': '#ffffff', 'circle-stroke-color': accent, 'circle-stroke-width': 2.5 } });
    m.addLayer({
      id: 'airport-label', type: 'symbol', source: 'airports',
      layout: { 'text-field': ['get', 'code'], 'text-font': ['Montserrat SemiBold', 'Open Sans Bold', 'Noto Sans Regular'], 'text-size': 14, 'text-offset': [0, 1.3], 'text-anchor': 'top', 'text-allow-overlap': true },
      paint: { 'text-color': label, 'text-halo-color': halo, 'text-halo-width': 1.6 },
    });
    m.addLayer({
      id: 'turb-label', type: 'symbol', source: 'turb-label',
      layout: { 'text-field': ['get', 'label'], 'text-font': ['Montserrat Medium', 'Open Sans Regular', 'Noto Sans Regular'], 'text-size': 12, 'text-offset': [0, -1.4], 'text-anchor': 'bottom', 'text-allow-overlap': true },
      paint: { 'text-color': label, 'text-halo-color': halo, 'text-halo-width': 1.6 },
    });
    m.addLayer({
      id: 'aircraft', type: 'symbol', source: 'aircraft',
      layout: { 'icon-image': 'aircraft', 'icon-size': 0.8, 'icon-rotate': ['get', 'track'], 'icon-rotation-alignment': 'map', 'icon-pitch-alignment': 'map', 'icon-allow-overlap': true, 'icon-ignore-placement': true },
      paint: { 'icon-opacity': ['case', ['get', 'estimated'], 0.6, 1] },
    });
  }

  function set(m: maplibregl.Map, id: string, data: GeoJSON.FeatureCollection) {
    (m.getSource(id) as GeoJSONSource | undefined)?.setData(data);
  }

  function sync(m: maplibregl.Map) {
    if (!ready.current) return;
    const { flight: f, live: lv, turbulence: t, pos: p, show3d: s3 } = state.current;
    const here = p ? { lat: p.lat, lon: p.lon } : null;
    set(m, 'planned', L.plannedRoute(f));
    set(m, 'flown', L.flownRoute(f, lv?.trail ?? [], here));
    set(m, 'ahead', L.turbulenceRoute(f, t, here));
    set(m, 'turb-label', L.turbulenceLabels(t));
    set(m, 'airports', L.airports(f));
    set(m, 'aircraft', s3 ? L.aircraftPoint(null) : L.aircraftPoint(p));
    if (s3 && p) {
      if (!aircraft3d.current) {
        aircraft3d.current = new AircraftLayer(f);
        m.addLayer(aircraft3d.current);
      }
      aircraft3d.current.update(p);
    } else if (!s3 && aircraft3d.current) {
      if (m.getLayer(aircraft3d.current.id)) m.removeLayer(aircraft3d.current.id);
      aircraft3d.current = null;
    }
  }

  useEffect(() => {
    if (map.current) sync(map.current);
    onPosition?.(pos);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flight, live, turbulence, pos, show3d]);

  // Follow mode: keep the aircraft centred; in 3D, fly a chase camera behind it.
  const lastFollow = useRef(0);
  useEffect(() => {
    const m = map.current;
    if (!m || !follow || !pos) return;
    const now = performance.now();
    if (now - lastFollow.current < 900) return;
    lastFollow.current = now;
    m.easeTo({
      center: [pos.lon, pos.lat],
      ...(show3d ? { zoom: 8.6, pitch: 64, bearing: pos.track } : {}),
      duration: reduced ? 0 : 900,
      easing: (x) => x,
    });
  }, [follow, pos, show3d, reduced]);

  // Leaving 3D flattens the camera. Not on follow changes: a drag turns follow off and must not be interrupted.
  const was3d = useRef(show3d);
  useEffect(() => {
    const m = map.current;
    if (m && was3d.current && !show3d) m.easeTo({ pitch: 0, bearing: 0, duration: reduced ? 0 : 800 });
    was3d.current = show3d;
  }, [show3d, reduced]);

  return <div ref={container} className="ft-map" data-lc-tone={dark ? 'dark' : 'light'} role="region" aria-label="Map of the flight route" />;
});
