// Smooth live position between polls: dead-reckons from the last fix with its ground speed and track,
// and blends toward each new fix instead of jumping. Also derives bank angle from the turn rate.
import { useEffect, useRef, useState } from 'react';
import { destination, distanceKm, KM_PER_NM } from '@shared/geo';
import type { LiveResponse } from '@shared/types';

export interface AnimatedPosition {
  lat: number;
  lon: number;
  track: number;
  altitudeFt: number | null;
  estimated: boolean; // true when the last fix is old (no receiver coverage)
  bankDeg: number;
  pitchDeg: number;
}

const STALE_MS = 60_000;
const TICK_MS = 100;

function projectFrom(live: LiveResponse, now: number) {
  const p = live.position!;
  const age = Math.max(0, now - Date.parse(p.timestamp));
  if (p.onGround || !p.groundSpeedKt || p.track == null) return { lat: p.lat, lon: p.lon, age };
  // Cap dead reckoning at 20 minutes: beyond that the estimate is not worth drawing as a position.
  const km = (p.groundSpeedKt * KM_PER_NM * Math.min(age, 20 * 60_000)) / 3_600_000;
  return { ...destination(p, p.track, km), age };
}

/** Bank from the trail's recent turn rate: tan(φ) = V·ω / g. */
function bankFromTrail(live: LiveResponse): number {
  const t = live.trail;
  if (t.length < 3) return 0;
  const a = t[t.length - 3];
  const b = t[t.length - 1];
  if (a.track == null || b.track == null || !b.gs) return 0;
  const dt = (b.t - a.t) / 1000;
  if (dt <= 0 || dt > 120) return 0;
  let dTrack = b.track - a.track;
  if (dTrack > 180) dTrack -= 360;
  if (dTrack < -180) dTrack += 360;
  const omega = (dTrack * Math.PI) / 180 / dt;
  const v = b.gs * 0.514444;
  return Math.max(-30, Math.min(30, (Math.atan((v * omega) / 9.80665) * 180) / Math.PI));
}

export function useAnimatedPosition(live: LiveResponse | undefined): AnimatedPosition | null {
  const [pos, setPos] = useState<AnimatedPosition | null>(null);
  const shown = useRef<{ lat: number; lon: number } | null>(null);

  useEffect(() => {
    if (!live?.position) {
      setPos(null);
      shown.current = null;
      return;
    }
    const p = live.position;
    const bank = bankFromTrail(live);
    const vs = p.verticalRateFpm ?? 0;
    const gs = p.groundSpeedKt ?? 0;
    // Flight-path angle from vertical and ground speed, plus a typical cruise body angle.
    const pitch = p.onGround ? 0 : (Math.atan2((vs * 60) / 6076.12, Math.max(gs, 120)) * 180) / Math.PI + 2.5;

    const tick = () => {
      const target = projectFrom(live, Date.now());
      const cur = shown.current;
      // Ease toward the projected point; snap if it's far (first fix, or a big correction).
      const next = !cur || distanceKm(cur, target) > 25 ? target : { lat: cur.lat + (target.lat - cur.lat) * 0.25, lon: cur.lon + (target.lon - cur.lon) * 0.25 };
      shown.current = next;
      setPos({
        lat: next.lat,
        lon: next.lon,
        track: p.track ?? 0,
        altitudeFt: p.altitudeFt,
        estimated: live.coverage !== 'live' || target.age > STALE_MS,
        bankDeg: bank,
        pitchDeg: pitch,
      });
    };
    tick();
    const id = window.setInterval(tick, TICK_MS);
    return () => window.clearInterval(id);
  }, [live]);

  return pos;
}
