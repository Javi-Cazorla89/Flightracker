// Flight progress: the view's one hero figure (time to arrival), delay, progress bar, both ends.
import { distanceKm, progressAlong } from '@shared/geo';
import type { FlightEndpoint, FlightSummary, LivePosition } from '@shared/types';
import { useUnits } from '../hooks/ui';
import { bestTime, departedAt, departureDelay, fmtClock, fmtDay, fmtDistance, fmtDuration } from '../lib/format';
import { Delta, Icon } from '../ui';

const STATUS_LABEL: Record<FlightSummary['status'], string> = {
  scheduled: 'Scheduled', 'check-in': 'Check-in open', boarding: 'Boarding', departed: 'Departed', 'en-route': 'En route',
  approaching: 'Approaching', arrived: 'Landed', delayed: 'Delayed', canceled: 'Canceled', diverted: 'Diverted', unknown: 'Status unknown',
};

function Endpoint({ e, role }: { e: FlightEndpoint; role: 'dep' | 'arr' }) {
  const tz = e.airport.timeZone;
  const best = bestTime(e);
  const changed = best && e.times.scheduled && best !== e.times.scheduled;
  const kind = e.times.runway ? (role === 'dep' ? 'Took off' : 'Landed') : e.times.actual ? 'Actual' : 'Estimated';
  return (
    <div className={`ft-end ft-end--${role}`}>
      <div className="ft-end__code">{e.airport.iata ?? e.airport.icao}</div>
      <div className="ft-end__name">{e.airport.city ?? e.airport.name}</div>
      <div className="ft-end__times lc-num">
        <span className="lc-secondary">Scheduled</span> <span>{fmtClock(e.times.scheduled, tz)}</span>
        {(changed || e.times.runway) && (
          <>
            <span className="lc-secondary">{kind}</span>
            <strong>{fmtClock(e.times.runway ?? best, tz)}</strong>
          </>
        )}
      </div>
      <div className="ft-end__meta lc-secondary">
        {fmtDay(e.times.scheduled, tz)}
        {e.terminal && ` · Terminal ${e.terminal}`}
        {e.gate && ` · Gate ${e.gate}`}
      </div>
    </div>
  );
}

export function ProgressCard({ flight, position, now }: { flight: FlightSummary; position: LivePosition | null; now: number }) {
  const { units } = useUnits();
  const dep = flight.departure;
  const arr = flight.arrival;
  const airborne = !!position && !position.onGround && flight.status !== 'arrived';
  const total = flight.greatCircleKm || distanceKm(dep.airport, arr.airport);
  const progress = flight.status === 'arrived' ? 1 : airborne ? progressAlong(dep.airport, arr.airport, position) : 0;
  const arrMs = Date.parse(bestTime(arr) ?? '');
  const depMs = Date.parse(bestTime(dep) ?? '');

  let label = 'Time to arrival';
  let value = '—';
  if (flight.status === 'canceled') {
    label = 'Flight';
    value = 'Canceled';
  } else if (flight.status === 'arrived' || progress >= 0.999) {
    const landed = Date.parse(arr.times.runway ?? bestTime(arr) ?? '');
    label = 'Landed';
    value = Number.isFinite(landed) ? `${fmtDuration(now - landed)} ago` : 'Landed';
  } else if (airborne) {
    // Prefer the schedule's estimate; fall back to distance over ground speed.
    const byPace = position.groundSpeedKt ? ((total * (1 - progress)) / (position.groundSpeedKt * 1.852)) * 3_600_000 : NaN;
    const ms = Number.isFinite(arrMs) ? arrMs - now : byPace;
    value = Number.isFinite(ms) ? fmtDuration(Math.max(0, ms)) : '—';
  } else if (Number.isFinite(depMs)) {
    label = depMs > now ? 'Departs in' : 'Departure';
    value = depMs > now ? fmtDuration(depMs - now) : 'Taxiing';
  }

  const delay = departureDelay(dep);
  const left = departedAt(dep);
  const depCtx = `${left ? 'departed' : 'departing'} ${fmtClock(left ?? dep.times.revised, dep.airport.timeZone)} local`;
  return (
    <section className="lc-card ft-progress" aria-label="Flight progress">
      <div className="ft-progress__top">
        <div>
          <div className="lc-stat__label">{label}</div>
          <div className="lc-stat__value lc-stat__value--hero">{value}</div>
          {delay == null || Math.abs(delay) < 5 ? (
            <Delta dir="flat">On time</Delta>
          ) : delay > 0 ? (
            <Delta dir="down" ctx={depCtx}>{fmtDuration(delay * 60_000)} late</Delta>
          ) : (
            <Delta dir="up" ctx={depCtx}>{fmtDuration(-delay * 60_000)} early</Delta>
          )}
        </div>
        <span className={`ft-status ft-status--${flight.status}`}>{STATUS_LABEL[flight.status]}</span>
      </div>

      <div className="ft-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)} aria-label="Route flown">
        <div className="ft-track__fill" style={{ width: `${progress * 100}%` }} />
        <div className="ft-track__plane" style={{ left: `${progress * 100}%` }}>
          <Icon name="plane" />
        </div>
      </div>
      <div className="ft-track__legend lc-num lc-secondary">
        <span>{fmtDistance(total * progress, units)} flown</span>
        <span>{fmtDistance(total * (1 - progress), units)} to go</span>
      </div>

      <div className="ft-ends">
        <Endpoint e={dep} role="dep" />
        <Endpoint e={arr} role="arr" />
      </div>
    </section>
  );
}
