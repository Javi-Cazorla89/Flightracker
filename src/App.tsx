import { useState } from 'react';
import { UnitsContext } from './hooks/ui';
import { DEFAULT_UNITS, type Units } from './lib/format';
import { useRoute } from './lib/router';
import { load } from './lib/storage';
import { FlightScreen } from './screens/FlightScreen';
import { SearchScreen } from './screens/SearchScreen';

export function App() {
  const route = useRoute();
  const [units, setUnits] = useState<Units>(() => load('ft.units', DEFAULT_UNITS));
  return (
    <UnitsContext.Provider value={{ units, setUnits }}>
      {route.name === 'flight' ? <FlightScreen key={`${route.number}-${route.date ?? ''}`} number={route.number} date={route.date} /> : <SearchScreen />}
    </UnitsContext.Provider>
  );
}
