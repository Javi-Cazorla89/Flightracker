// The remaining route as samples: where the aircraft will be, when, and at what altitude.
import type { AircraftType } from '../../shared/aircraft.ts';
import type { FlightPhase, FlightSummary, LivePosition } from '../../shared/types.ts';
import { bearing, distanceKm, interpolate, KM_PER_NM, type LatLon } from '../../shared/geo.ts';

export interface RouteSample extends LatLon {
  index: number;
  alongKm: number; // from the start of the remaining route
  stepKm: number; // length of route this sample stands for
  eta: number; // epoch ms
  altitudeFt: number;
  phase: FlightPhase;
  bearing: number;
}

const TAXI_OUT_MIN = 12;
const TAXI_IN_MIN = 6;

/** Typical cruise ground speed (kt) when there is no live speed yet. */
function typicalSpeed(type: AircraftType): number {
  if (type.engines.kind === 'turboprop') return 290;
  return type.class === 'heavy' ? 485 : type.class === 'light' ? 420 : 450;
}

/** Short sectors don't go as high: cap the cruise level by trip length. */
export function cruiseAltitudeFt(type: AircraftType, tripKm: number, live?: LivePosition | null): number {
  let alt = type.cruiseFL * 100;
  if (tripKm < 300) alt = Math.min(alt, 24000);
  else if (tripKm < 550) alt = Math.min(alt, 31000);
  else if (tripKm < 800) alt = Math.min(alt, 35000);
  if (live?.selectedAltitudeFt && live.selectedAltitudeFt > 10000) return live.selectedAltitudeFt;
  if (live?.altitudeFt && live.altitudeFt > 20000 && Math.abs(live.verticalRateFpm ?? 0) < 500) return live.altitudeFt;
  return alt;
}

export function buildRoute(
  flight: FlightSummary,
  live: LivePosition | null,
  type: AircraftType,
  now = Date.now(),
): RouteSample[] {
  const dest: LatLon = flight.arrival.airport;
  const airborne = !!live && !live.onGround;
  const start: LatLon = airborne ? live : flight.departure.airport;
  const remainingKm = distanceKm(start, dest);
  if (remainingKm < 20) return [];

  const tripKm = flight.greatCircleKm || remainingKm;
  const cruiseFt = cruiseAltitudeFt(type, tripKm, live);
  const startAlt = airborne ? (live.altitudeFt ?? cruiseFt) : 0;
  // Climb ≈ 4 NM per 1,000 ft; descent uses the 3-to-1 rule.
  const climbKm = (Math.max(0, cruiseFt - startAlt) / 1000) * 4 * KM_PER_NM;
  const descentKm = (cruiseFt / 1000) * 3 * KM_PER_NM;

  // Timing: departure (+taxi) or now, to the estimated landing when the schedule has one.
  const depMs = Date.parse(flight.departure.times.revised ?? flight.departure.times.scheduled ?? '') || now;
  const startMs = airborne ? now : Math.max(now, depMs + TAXI_OUT_MIN * 60_000);
  const arrMs = Date.parse(flight.arrival.times.revised ?? flight.arrival.times.scheduled ?? '');
  const speedKt = airborne && live.groundSpeedKt && live.groundSpeedKt > 200 ? live.groundSpeedKt : typicalSpeed(type);
  let durationMs = ((remainingKm / KM_PER_NM) / speedKt) * 3_600_000;
  const scheduledLanding = arrMs - TAXI_IN_MIN * 60_000;
  if (Number.isFinite(arrMs) && scheduledLanding > startMs) {
    // Trust the schedule within reason; it knows about winds and routing we don't.
    durationMs = Math.min(durationMs * 1.4, Math.max(durationMs * 0.7, scheduledLanding - startMs));
  }

  const n = Math.max(4, Math.min(40, Math.ceil(remainingKm / 150)));
  const stepKm = remainingKm / n;
  const samples: RouteSample[] = [];
  for (let i = 0; i <= n; i++) {
    const along = i * stepKm;
    const p = interpolate(start, dest, along / remainingKm);
    const toGo = remainingKm - along;
    let alt = cruiseFt;
    let phase: FlightPhase = 'cruise';
    if (along < climbKm) {
      alt = startAlt + (cruiseFt - startAlt) * (along / climbKm);
      phase = 'climb';
    }
    if (toGo < descentKm) {
      const d = cruiseFt * (toGo / descentKm);
      if (d < alt) {
        alt = d;
        phase = 'descent';
      }
    }
    samples.push({
      index: i,
      lat: p.lat,
      lon: p.lon,
      alongKm: along,
      stepKm: i === 0 || i === n ? stepKm / 2 : stepKm,
      eta: startMs + durationMs * (along / remainingKm),
      altitudeFt: Math.max(1500, Math.round(alt)),
      phase,
      bearing: bearing(p, i === n ? dest : interpolate(start, dest, Math.min(1, (along + 1) / remainingKm))),
    });
  }
  return samples;
}
