// Search: one large-glass panel over a turning globe. Everything inside the panel uses fills, not
// more glass (Lucent: no glass on glass).
import { useEffect, useRef, useState } from 'react';
import { useHealth } from '../hooks/data';
import { navigate } from '../lib/router';
import { load, save } from '../lib/storage';
import { GlobeBackdrop } from '../map/GlobeBackdrop';
import { Icon, Segmented } from '../ui';
import { Lucent } from '../lucent';

type Day = 'yesterday' | 'today' | 'tomorrow';
const RECENTS = 'ft.recent';
const FLIGHT_RE = /^([A-Z0-9]{2}|[A-Z]{3})\s?(\d{1,4}[A-Z]?)$/;

function dateFor(day: Day): string | undefined {
  if (day === 'today') return undefined;
  const d = new Date();
  d.setDate(d.getDate() + (day === 'yesterday' ? -1 : 1));
  return d.toISOString().slice(0, 10);
}

export function rememberFlight(number: string) {
  const list = load<string[]>(RECENTS, []).filter((n) => n !== number);
  save(RECENTS, [number, ...list].slice(0, 5));
}

export function SearchScreen() {
  const [value, setValue] = useState('');
  const [day, setDay] = useState<Day>('today');
  const [error, setError] = useState<string | null>(null);
  const recents = load<string[]>(RECENTS, []);
  const health = useHealth().data;
  const panel = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    input.current?.focus();
    if (panel.current) Lucent().enableRefraction({ scale: 40 });
    return () => Lucent().disableRefraction();
  }, []);

  const go = (raw: string) => {
    const n = raw.trim().toUpperCase().replace(/[^A-Z0-9 ]/g, '');
    if (!FLIGHT_RE.test(n)) {
      setError('Enter a flight number such as IB 3170 or BAW117.');
      return;
    }
    const number = n.replace(/\s+/g, '');
    rememberFlight(number);
    navigate({ name: 'flight', number, date: dateFor(day) });
  };

  return (
    <div className="ft-search-screen">
      <GlobeBackdrop />
      <div ref={panel} className="lc-glass lc-glass--large lc-glass--refract lc-materialize ft-search-panel" data-theme="dark">
        <div className="ft-brand">
          <span className="ft-brand__mark" aria-hidden="true">
            <Icon name="plane" />
          </span>
          Flightracker
        </div>
        <h1 className="t-mac-large-title ft-search-panel__title">Where's your flight?</h1>
        <p className="ft-search-panel__lead">Live position, the aircraft in 3D, and the turbulence ahead.</p>
        <form
          className="ft-search-form"
          onSubmit={(e) => {
            e.preventDefault();
            go(value);
          }}
        >
          <label className="lc-search ft-search" htmlFor="flight-number">
            <Icon name="search" />
            <input
              ref={input}
              id="flight-number"
              value={value}
              onChange={(e) => {
                setValue(e.target.value);
                setError(null);
              }}
              placeholder="Flight number, e.g. IB 3170"
              autoComplete="off"
              spellCheck={false}
              aria-invalid={!!error}
              aria-describedby={error ? 'flight-error' : undefined}
            />
          </label>
          <button className="lc-btn lc-btn--prominent lc-btn--lg" type="submit">
            Track
          </button>
        </form>
        {error && (
          <p id="flight-error" className="ft-search-error" role="alert">
            {error}
          </p>
        )}
        <div className="ft-search-row">
          <Segmented<Day>
            label="Departure day"
            value={day}
            onChange={setDay}
            options={[
              { value: 'yesterday', label: 'Yesterday' },
              { value: 'today', label: 'Today' },
              { value: 'tomorrow', label: 'Tomorrow' },
            ]}
          />
        </div>
        {(recents.length > 0 || health?.mock) && (
          <div className="ft-chips">
            <span className="ft-chips__label">{recents.length ? 'Recent' : 'Demo flights'}</span>
            {(recents.length ? recents : (health?.mockFlights ?? []).map((n) => n.replace(/\s+/g, ''))).map((n) => (
              <button key={n} className="lc-btn lc-btn--filled lc-btn--sm" onClick={() => go(n)}>
                {n.replace(/^([A-Z0-9]{2,3}?)(\d)/, '$1 $2')}
              </button>
            ))}
          </div>
        )}
        {health?.mock && (
          <p className="ft-search-panel__note">
            Demo mode: add your RapidAPI key to <code>.env</code> to track real flights. Demo flights: {health.mockFlights.join(', ')}.
          </p>
        )}
      </div>
    </div>
  );
}
