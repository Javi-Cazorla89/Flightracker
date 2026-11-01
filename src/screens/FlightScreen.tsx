// One flight: a full-bleed map hero with a floating glass toolbar, and the opaque content layer below.
import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AircraftCard } from '../cards/AircraftCard';
import { DetailsCard, WeatherCard } from '../cards/InfoCards';
import { LiveTiles } from '../cards/LiveTiles';
import { ProgressCard } from '../cards/ProgressCard';
import { TurbulenceCard } from '../cards/TurbulenceCard';
import { useFlight, useLive, useTurbulence } from '../hooks/data';
import { isDarkTheme, useNow, useTheme, useUnits } from '../hooks/ui';
import type { AnimatedPosition } from '../hooks/useAnimatedPosition';
import { ApiError } from '../lib/api';
import type { Units } from '../lib/format';
import { navigate } from '../lib/router';
import { save } from '../lib/storage';
import { FlightMap, type FlightMapHandle } from '../map/FlightMap';
import { Lucent, type LucentTheme } from '../lucent';
import { MenuButton, MenuCheck, Spinner, Tool, ToolGroup } from '../ui';

export function FlightScreen({ number, date }: { number: string; date?: string }) {
  const flightQ = useFlight(number, date);
  const flight = flightQ.data;
  const liveQ = useLive(flight, date);
  const turbQ = useTurbulence(flight, date);
  const qc = useQueryClient();
  const now = useNow();
  const dark = isDarkTheme(useTheme());
  const { units, setUnits } = useUnits();
  const mapRef = useRef<FlightMapHandle>(null);
  const [follow, setFollow] = useState(false);
  const [show3d, setShow3d] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [pos, setPos] = useState<AnimatedPosition | null>(null);
  const [glass, setGlass] = useState(0);

  useEffect(() => {
    document.title = flight ? `${flight.number} · ${flight.departure.airport.iata ?? ''} → ${flight.arrival.airport.iata ?? ''} · Flightracker` : 'Flightracker';
  }, [flight]);

  useEffect(() => {
    Lucent().refreshTones();
  });

  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setExpanded(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [expanded]);

  const position = liveQ.data?.coverage === 'none' ? null : (liveQ.data?.position ?? null);
  const airborne = !!position && !position.onGround;

  if (flightQ.isLoading) {
    return (
      <div className="ft-state">
        <div className="lc-card ft-state__card">
          <Spinner /> Finding {number}…
        </div>
      </div>
    );
  }
  if (flightQ.error || !flight) {
    const e = flightQ.error;
    return (
      <div className="ft-state">
        <div className="lc-card ft-state__card">
          <h2 className="lc-card__title">{e instanceof ApiError && e.status === 404 ? 'Flight not found' : 'Something went wrong'}</h2>
          <p className="lc-card__summary">{e instanceof Error ? e.message : 'Unknown error'}</p>
          <button className="lc-btn lc-btn--filled" onClick={() => navigate({ name: 'search' })}>
            Search Again
          </button>
        </div>
      </div>
    );
  }

  const u = (patch: Partial<Units>) => {
    const next = { ...units, ...patch };
    setUnits(next);
    save('ft.units', next);
  };
  const setTheme = (t: LucentTheme) => {
    Lucent().setTheme(t);
    save('ft.theme', t);
  };
  const route = `${flight.departure.airport.city ?? flight.departure.airport.iata} → ${flight.arrival.airport.city ?? flight.arrival.airport.iata}`;

  return (
    <div className={`ft-flight${expanded ? ' ft-flight--map' : ''}`}>
      <header className="ft-hero" data-theme={dark ? 'dark' : 'light'}>
        <FlightMap
          ref={mapRef}
          flight={flight}
          live={liveQ.data}
          turbulence={turbQ.data}
          follow={follow}
          show3d={show3d}
          expanded={expanded}
          onPosition={setPos}
          onUserMove={() => setFollow(false)}
        />
        <div className="lc-scroll-edge" style={{ '--lc-edge-h': '84px' } as React.CSSProperties} />
        <div className="lc-toolbar ft-hero__toolbar" role="toolbar" aria-label={`${flight.number} ${route}`}>
          <ToolGroup label="Navigation">
            <Tool icon="back" label="Back to search" onClick={() => navigate({ name: 'search' })} />
          </ToolGroup>
          <div className="ft-title">
            <span className="lc-toolbar__title">{flight.number}</span>
            <span className="ft-title__route">{route}</span>
          </div>
          <span className="lc-toolbar__spacer" />
          {pos?.estimated && airborne && <span className="ft-pill">Estimated position</span>}
          <ToolGroup label="Map">
            <Tool icon="follow" label={follow ? 'Stop following the aircraft' : 'Follow the aircraft'} pressed={follow} onClick={() => setFollow((f) => !f)} />
            <Tool
              icon="cube"
              label={show3d ? 'Show the map in 2D' : 'Show the aircraft in 3D on the map'}
              pressed={show3d}
              onClick={() => {
                setShow3d((s) => !s);
                setFollow(true);
              }}
            />
            <Tool
              icon="route"
              label="Show the whole route"
              onClick={() => {
                setFollow(false);
                setShow3d(false);
                mapRef.current?.fitRoute();
              }}
            />
            <Tool
              icon={expanded ? 'collapse' : 'expand'}
              label={expanded ? 'Back to the flight details' : 'Expand the map'}
              pressed={expanded}
              onClick={() => {
                setExpanded((x) => !x);
                window.scrollTo({ top: 0 });
              }}
            />
          </ToolGroup>
          <ToolGroup label="View">
            <MenuButton icon="more" label="View options">
              {(close) => (
                <>
                  <div className="lc-menu-label">Altitude</div>
                  <MenuCheck checked={units.altitude === 'ft'} onSelect={() => (u({ altitude: 'ft' }), close())}>Feet</MenuCheck>
                  <MenuCheck checked={units.altitude === 'm'} onSelect={() => (u({ altitude: 'm' }), close())}>Metres</MenuCheck>
                  <div className="lc-menu-sep" role="separator" />
                  <div className="lc-menu-label">Speed and distance</div>
                  <MenuCheck checked={units.speed === 'kt'} onSelect={() => (u({ speed: 'kt', distance: 'nm' }), close())}>Knots · nautical miles</MenuCheck>
                  <MenuCheck checked={units.speed === 'kmh'} onSelect={() => (u({ speed: 'kmh', distance: 'km' }), close())}>km/h · kilometres</MenuCheck>
                  <MenuCheck checked={units.speed === 'mph'} onSelect={() => (u({ speed: 'mph', distance: 'mi' }), close())}>mph · miles</MenuCheck>
                  <div className="lc-menu-sep" role="separator" />
                  <div className="lc-menu-label">Appearance</div>
                  {(['auto', 'light', 'dark'] as const).map((t) => (
                    <MenuCheck key={t} checked={(localStorage.getItem('ft.theme') ?? '"auto"') === JSON.stringify(t)} onSelect={() => (setTheme(t), close())}>
                      {t === 'auto' ? 'Match System' : t === 'light' ? 'Light' : 'Dark'}
                    </MenuCheck>
                  ))}
                  <MenuCheck
                    checked={glass > 0}
                    onSelect={() => {
                      const g = glass > 0 ? 0 : 1;
                      setGlass(g);
                      Lucent().setGlassLevel(g);
                      close();
                    }}
                  >
                    Tinted Glass
                  </MenuCheck>
                </>
              )}
            </MenuButton>
            <Tool icon="refresh" label="Refresh" onClick={() => qc.invalidateQueries()} />
          </ToolGroup>
        </div>
      </header>

      <main className="ft-main" hidden={expanded}>
        <div className="ft-grid">
          <div className="ft-area-progress">
            <ProgressCard flight={flight} position={position} now={now} />
          </div>
          <div className="ft-area-aircraft">
            <AircraftCard flight={flight} position={position} attitude={pos && airborne ? { pitchDeg: pos.pitchDeg, bankDeg: pos.bankDeg } : null} />
          </div>
          <div className="ft-area-live">
            <LiveTiles live={liveQ.data} />
          </div>
          <div className="ft-area-turb">
            <TurbulenceCard
              t={turbQ.data}
              loading={turbQ.isLoading}
              error={flight.status === 'arrived' ? 'The flight has landed.' : turbQ.error instanceof Error ? turbQ.error.message : undefined}
            />
          </div>
          <div className="ft-area-details">
            <DetailsCard flight={flight} live={liveQ.data} />
          </div>
          <div className="ft-area-weather">
            <WeatherCard flight={flight} />
          </div>
        </div>
      </main>
    </div>
  );
}
