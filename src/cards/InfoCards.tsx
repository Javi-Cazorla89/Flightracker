// Flight details and the weather waiting at the destination.
import type { FlightSummary, LivePosition, LiveResponse } from '@shared/types';
import { useWeather } from '../hooks/data';
import { useUnits } from '../hooks/ui';
import { compass, fmtClock, fmtDistance, fmtSpeed } from '../lib/format';

const SOURCE: Record<LivePosition['source'], string> = {
  'adsb.lol': 'adsb.lol',
  'adsb.fi': 'adsb.fi',
  adsbx: 'ADS-B Exchange',
  aerodatabox: 'AeroDataBox',
  mock: 'demo track',
};

export function DetailsCard({ flight, live }: { flight: FlightSummary; live?: LiveResponse }) {
  const { units } = useUnits();
  const p = live?.position;
  const rows: [string, string | undefined][] = [
    ['Airline', flight.airline.name],
    ['Callsign', flight.callsign],
    ['Distance', fmtDistance(flight.greatCircleKm, units)],
    ['Check-in', flight.departure.checkInDesk],
    ['Baggage belt', flight.arrival.baggageBelt],
    ['Squawk', p?.squawk],
    ['Transponder', flight.aircraft.hex?.toUpperCase()],
    ['Position', live ? (live.coverage === 'live' ? `Live ADS-B · ${SOURCE[p?.source ?? 'mock']}` : live.coverage === 'stale' ? `Estimated from ${SOURCE[p?.source ?? 'mock']} (out of receiver range)` : 'Not yet broadcasting') : undefined],
  ];
  return (
    <section className="lc-card" aria-label="Flight details">
      <h3 className="lc-card__title">Details</h3>
      <dl className="ft-facts ft-facts--rows">
        {rows.filter(([, v]) => v).map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd className="lc-num">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="ft-footnote">
        {flight.source === 'mock' ? 'Demo data (MOCK=1). ' : `Schedule from AeroDataBox. ${p?.source === 'adsb.lol' ? 'Positions © adsb.lol contributors, ODbL. ' : p?.source === 'adsb.fi' ? 'Positions from adsb.fi. ' : ''}`}Updated {fmtClock(flight.lastUpdated)}.
      </p>
    </section>
  );
}

export function WeatherCard({ flight }: { flight: FlightSummary }) {
  const { units } = useUnits();
  const a = flight.arrival.airport;
  const { data: w, isLoading } = useWeather(a.lat, a.lon);
  return (
    <section className="lc-card" aria-label={`Weather in ${a.city ?? a.name}`}>
      <h3 className="lc-card__title">Weather in {a.city ?? a.name}</h3>
      {!w ? (
        <p className="lc-card__summary">{isLoading ? 'Loading…' : 'Weather unavailable.'}</p>
      ) : (
        <>
          <div className="ft-weather">
            <div className="t-figure-md lc-num">{Math.round(w.temperatureC)}°C</div>
            <div>
              <div>{w.description}</div>
              <div className="lc-secondary">Feels like {Math.round(w.apparentC)}°C · local time {fmtClock(w.time, a.timeZone)}</div>
            </div>
          </div>
          <dl className="ft-facts ft-facts--rows">
            <div>
              <dt>Wind</dt>
              <dd className="lc-num">{compass(w.windDir)} {fmtSpeed(w.windKt, units)}{w.gustKt > w.windKt + 8 ? `, gusts ${fmtSpeed(w.gustKt, units)}` : ''}</dd>
            </div>
            <div>
              <dt>Cloud</dt>
              <dd className="lc-num">{w.cloudCover}%</dd>
            </div>
            {w.visibilityKm != null && (
              <div>
                <dt>Visibility</dt>
                <dd className="lc-num">{w.visibilityKm >= 10 ? '10 km or more' : `${w.visibilityKm.toFixed(1)} km`}</dd>
              </div>
            )}
          </dl>
        </>
      )}
    </section>
  );
}
