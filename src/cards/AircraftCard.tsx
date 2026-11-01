// The aircraft: interactive 3D model in the airline's colours, plus its registration and history.
import { GENERIC_NARROWBODY, resolveAircraftType } from '@shared/aircraft';
import { liveryFor } from '@shared/liveries';
import type { FlightSummary, LivePosition } from '@shared/types';
import { AircraftViewer } from '../aircraft/AircraftViewer';
import { useHasGlb } from '../aircraft/AircraftModel';
import { useAircraft } from '../hooks/data';
import { isDarkTheme, useTheme } from '../hooks/ui';

export function AircraftCard({ flight, position, attitude }: {
  flight: FlightSummary;
  position: LivePosition | null;
  attitude: { pitchDeg: number; bankDeg: number } | null;
}) {
  const info = useAircraft(flight.aircraft.registration).data;
  const type = resolveAircraftType(info?.typeCode, flight.aircraft.typeCode, position?.typeCode, flight.aircraft.model) ?? GENERIC_NARROWBODY;
  const livery = liveryFor(flight.airline.icao, flight.airline.iata);
  const dark = isDarkTheme(useTheme());
  const hasGlb = useHasGlb(type);
  const gearDown = !position || position.onGround || (position.altitudeFt ?? 0) < 2500;

  const facts: [string, string | undefined][] = [
    ['Registration', flight.aircraft.registration],
    ['Age', info?.ageYears != null ? `${info.ageYears.toFixed(1)} years` : undefined],
    ['Seats', info?.seats ? String(info.seats) : undefined],
    ['Engines', `${type.engines.count} × ${type.engines.kind}`],
    ['Length · span', `${type.lengthM.toFixed(1)} m · ${type.spanM.toFixed(1)} m`],
    ['Serial', info?.serial],
  ];

  return (
    <section className="lc-card ft-aircraft" aria-label="Aircraft">
      <div className="ft-aircraft__head">
        <div>
          <div className="lc-stat__label">Aircraft</div>
          <h3 className="ft-aircraft__name">{info?.typeName ?? type.name}</h3>
          <p className="lc-card__summary">
            {info?.modelCode ? `${info.modelCode} · ` : ''}
            {flight.airline.name}
          </p>
        </div>
        {flight.aircraft.registration && <span className="ft-reg">{flight.aircraft.registration}</span>}
      </div>
      <AircraftViewer
        type={type}
        livery={livery}
        airlineName={flight.airline.name}
        registration={flight.aircraft.registration}
        attitude={attitude ?? undefined}
        gearDown={gearDown}
        dark={dark}
      />
      <dl className="ft-facts">
        {facts.filter(([, v]) => v).map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd className="lc-num">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="ft-footnote">
        {hasGlb ? 'Model credit in public/models/CREDITS.md. ' : `Generated from the ${type.name}'s real dimensions in ${flight.airline.name} colours. `}
        Drag to rotate, double-click to reset.
      </p>
    </section>
  );
}
