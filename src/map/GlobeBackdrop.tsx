// Slowly turning night globe behind the search screen. Decorative: no interaction, hidden from AT.
import { useEffect, useRef } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useReducedMotion } from '../hooks/ui';

export function GlobeBackdrop() {
  const el = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  useEffect(() => {
    const m = new maplibregl.Map({
      container: el.current!,
      style: 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json',
      center: [-20, 34],
      zoom: 1.6,
      interactive: false,
      attributionControl: { compact: true },
    });
    m.on('style.load', () => {
      m.setProjection({ type: 'globe' });
      m.setSky({ 'sky-color': '#03050a', 'horizon-color': '#1d3a66', 'fog-color': '#0b1220', 'atmosphere-blend': 1 });
    });
    let raf = 0;
    let lon = -20;
    const spin = () => {
      lon += 0.02;
      m.jumpTo({ center: [((lon + 180) % 360) - 180, 34] });
      raf = requestAnimationFrame(spin);
    };
    if (!reduced) m.once('load', () => (raf = requestAnimationFrame(spin)));
    return () => {
      cancelAnimationFrame(raf);
      m.remove();
    };
  }, [reduced]);
  return <div ref={el} className="ft-globe" data-lc-tone="dark" aria-hidden="true" />;
}
