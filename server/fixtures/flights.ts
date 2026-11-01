// Mock flights for MOCK=1. Times are relative to server start-up, so a flight is always mid-air (or
// about to depart) whenever you open the app. They come out as raw AeroDataBox responses and go through
// the real normalizer, and positions come from a simulated ADS-B track along the great circle.
import type { RawAircraft, RawFlight } from '../providers/aerodatabox.ts';

interface AirportSeed {
  icao: string;
  iata: string;
  shortName: string;
  municipalityName: string;
  countryCode: string;
  timeZone: string;
  location: { lat: number; lon: number };
}

const AP: Record<string, AirportSeed> = {
  LEMD: { icao: 'LEMD', iata: 'MAD', shortName: 'Madrid Barajas', municipalityName: 'Madrid', countryCode: 'ES', timeZone: 'Europe/Madrid', location: { lat: 40.4719, lon: -3.5626 } },
  LEBL: { icao: 'LEBL', iata: 'BCN', shortName: 'Barcelona El Prat', municipalityName: 'Barcelona', countryCode: 'ES', timeZone: 'Europe/Madrid', location: { lat: 41.2971, lon: 2.0785 } },
  EGLL: { icao: 'EGLL', iata: 'LHR', shortName: 'London Heathrow', municipalityName: 'London', countryCode: 'GB', timeZone: 'Europe/London', location: { lat: 51.47, lon: -0.4543 } },
  EIDW: { icao: 'EIDW', iata: 'DUB', shortName: 'Dublin', municipalityName: 'Dublin', countryCode: 'IE', timeZone: 'Europe/Dublin', location: { lat: 53.4213, lon: -6.2701 } },
  KJFK: { icao: 'KJFK', iata: 'JFK', shortName: 'New York JFK', municipalityName: 'New York', countryCode: 'US', timeZone: 'America/New_York', location: { lat: 40.6413, lon: -73.7781 } },
  KDEN: { icao: 'KDEN', iata: 'DEN', shortName: 'Denver', municipalityName: 'Denver', countryCode: 'US', timeZone: 'America/Denver', location: { lat: 39.8561, lon: -104.6737 } },
  KSFO: { icao: 'KSFO', iata: 'SFO', shortName: 'San Francisco', municipalityName: 'San Francisco', countryCode: 'US', timeZone: 'America/Los_Angeles', location: { lat: 37.6213, lon: -122.379 } },
};

export interface MockSeed {
  number: string;
  callSign: string;
  airline: { name: string; iata: string; icao: string };
  from: string;
  to: string;
  /** Minutes from server start to scheduled departure (negative = already departed). */
  departIn: number;
  blockMinutes: number;
  aircraft: { reg: string; modeS: string; model: string };
  cruiseFt: number;
  details: Partial<Record<'depTerminal' | 'depGate' | 'checkIn' | 'arrTerminal' | 'arrGate' | 'belt', string>>;
  delayMinutes?: number;
  registry: RawAircraft;
}

export const MOCK_SEEDS: MockSeed[] = [
  {
    number: 'IB 3170', callSign: 'IBE3170', airline: { name: 'Iberia', iata: 'IB', icao: 'IBE' },
    from: 'LEMD', to: 'EGLL', departIn: -62, blockMinutes: 128, cruiseFt: 37000, delayMinutes: 8,
    aircraft: { reg: 'EC-NIA', modeS: '3466C5', model: 'Airbus A321 NEO' },
    details: { depTerminal: '4S', depGate: 'S27', checkIn: '840-860', arrTerminal: '5', arrGate: 'B42', belt: '7' },
    registry: { reg: 'EC-NIA', hexIcao: '3466C5', icaoCode: 'A21N', model: 'Airbus A321neo', modelCode: 'A321-251NX', typeName: 'Airbus A321neo', airlineName: 'Iberia', serial: '10345', ageYears: 3.1, firstFlightDate: '2023-09-14', deliveryDate: '2023-10-06', numSeats: 196, numEngines: 2, engineType: 'Jet' },
  },
  {
    number: 'FR 8364', callSign: 'RYR8364', airline: { name: 'Ryanair', iata: 'FR', icao: 'RYR' },
    from: 'LEBL', to: 'EIDW', departIn: -35, blockMinutes: 150, cruiseFt: 39000,
    aircraft: { reg: 'EI-HEA', modeS: '4CAEA1', model: 'Boeing 737 MAX 8-200' },
    details: { depTerminal: '2', depGate: 'W60', arrTerminal: '1', arrGate: '107', belt: '3' },
    registry: { reg: 'EI-HEA', hexIcao: '4CAEA1', icaoCode: 'B38M', model: 'Boeing 737 MAX 8-200', modelCode: '737-8200', typeName: 'Boeing 737 MAX 8', airlineName: 'Ryanair', serial: '62298', ageYears: 4.6, firstFlightDate: '2022-04-03', numSeats: 197, numEngines: 2, engineType: 'Jet' },
  },
  {
    number: 'BA 117', callSign: 'BAW117', airline: { name: 'British Airways', iata: 'BA', icao: 'BAW' },
    from: 'EGLL', to: 'KJFK', departIn: -200, blockMinutes: 470, cruiseFt: 36000, delayMinutes: 15,
    aircraft: { reg: 'G-STBL', modeS: '406C3B', model: 'Boeing 777-300ER' },
    details: { depTerminal: '5', depGate: 'A10', arrTerminal: '8', arrGate: '12', belt: '4' },
    registry: { reg: 'G-STBL', hexIcao: '406C3B', icaoCode: 'B77W', model: 'Boeing 777-336(ER)', modelCode: '777-336ER', typeName: 'Boeing 777-300ER', airlineName: 'British Airways', serial: '62327', ageYears: 9.2, firstFlightDate: '2017-08-21', numSeats: 299, numEngines: 2, engineType: 'Jet' },
  },
  {
    number: 'UA 512', callSign: 'UAL512', airline: { name: 'United Airlines', iata: 'UA', icao: 'UAL' },
    from: 'KDEN', to: 'KSFO', departIn: -40, blockMinutes: 150, cruiseFt: 38000,
    aircraft: { reg: 'N24976', modeS: 'A28C5D', model: 'Boeing 787-9' },
    details: { depTerminal: 'B', depGate: 'B44', arrTerminal: '3', arrGate: 'F12', belt: '5' },
    registry: { reg: 'N24976', hexIcao: 'A28C5D', icaoCode: 'B789', model: 'Boeing 787-9 Dreamliner', modelCode: '787-9', typeName: 'Boeing 787-9', airlineName: 'United Airlines', serial: '66135', ageYears: 6.4, numSeats: 257, numEngines: 2, engineType: 'Jet' },
  },
  {
    number: 'VY 1002', callSign: 'VLG1002', airline: { name: 'Vueling', iata: 'VY', icao: 'VLG' },
    from: 'LEBL', to: 'LEMD', departIn: 95, blockMinutes: 80, cruiseFt: 34000,
    aircraft: { reg: 'EC-NFJ', modeS: '346442', model: 'Airbus A320 NEO' },
    details: { depTerminal: '1', checkIn: '300-312', arrTerminal: '4', belt: '12' },
    registry: { reg: 'EC-NFJ', hexIcao: '346442', icaoCode: 'A20N', model: 'Airbus A320neo', modelCode: 'A320-271N', typeName: 'Airbus A320neo', airlineName: 'Vueling', serial: '9871', ageYears: 5.0, numSeats: 186, numEngines: 2, engineType: 'Jet' },
  },
];

export const T0 = Date.now();
const TAXI_OUT = 12;
const TAXI_IN = 6;

const adb = (ms: number, tz: string) => {
  const utc = new Date(ms).toISOString().slice(0, 16).replace('T', ' ') + 'Z';
  return { utc, local: new Intl.DateTimeFormat('sv-SE', { timeZone: tz, dateStyle: 'short', timeStyle: 'short' }).format(ms) };
};

/** Schedule of a seed, in epoch ms. */
export function mockTimes(seed: MockSeed) {
  const delay = (seed.delayMinutes ?? 0) * 60_000;
  const std = T0 + seed.departIn * 60_000;
  const sta = std + seed.blockMinutes * 60_000;
  const offBlock = std + delay;
  const wheelsOff = offBlock + TAXI_OUT * 60_000;
  const wheelsOn = sta + delay - TAXI_IN * 60_000;
  return { std, sta, offBlock, wheelsOff, wheelsOn, inBlock: sta + delay };
}

export function mockRawFlight(seed: MockSeed, now = Date.now()): RawFlight {
  const t = mockTimes(seed);
  const dep = AP[seed.from];
  const arr = AP[seed.to];
  const status =
    now < t.offBlock - 40 * 60_000 ? 'Expected'
    : now < t.offBlock - 15 * 60_000 ? 'CheckIn'
    : now < t.offBlock ? 'Boarding'
    : now < t.wheelsOff ? 'Departed'
    : now < t.wheelsOn - 20 * 60_000 ? 'EnRoute'
    : now < t.inBlock ? 'Approaching'
    : 'Arrived';
  return {
    number: seed.number,
    callSign: seed.callSign,
    status,
    codeshareStatus: 'IsOperator',
    lastUpdatedUtc: adb(now, 'UTC').utc,
    departure: {
      airport: dep,
      scheduledTime: adb(t.std, dep.timeZone),
      revisedTime: adb(t.offBlock, dep.timeZone),
      runwayTime: now > t.wheelsOff ? adb(t.wheelsOff, dep.timeZone) : undefined,
      terminal: seed.details.depTerminal,
      gate: seed.details.depGate,
      checkInDesk: seed.details.checkIn,
    },
    arrival: {
      airport: arr,
      scheduledTime: adb(t.sta, arr.timeZone),
      revisedTime: adb(t.inBlock, arr.timeZone),
      runwayTime: now > t.wheelsOn ? adb(t.wheelsOn, arr.timeZone) : undefined,
      terminal: seed.details.arrTerminal,
      gate: seed.details.arrGate,
      baggageBelt: seed.details.belt,
    },
    aircraft: seed.aircraft,
    airline: seed.airline,
  };
}

export function findSeed(number: string): MockSeed | undefined {
  const key = number.replace(/\s+/g, '').toUpperCase();
  return MOCK_SEEDS.find((s) => s.number.replace(/\s+/g, '') === key || s.callSign === key);
}

export function seedByHex(hex: string): MockSeed | undefined {
  return MOCK_SEEDS.find((s) => s.aircraft.modeS.toLowerCase() === hex.toLowerCase());
}

export const mockAirports = AP;
