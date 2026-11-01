// AeroDataBox (RapidAPI): flight status by number, and aircraft details by registration.
// Raw shapes are typed loosely (every field optional) because the API omits whatever it doesn't know.
import type { AircraftInfo, Airport, FlightEndpoint, FlightStatus, FlightSummary, LivePosition } from '../../shared/types.ts';
import { resolveAircraftType } from '../../shared/aircraft.ts';
import { distanceKm } from '../../shared/geo.ts';
import { env } from '../env.ts';
import { rapidApi } from '../http.ts';

interface RawTime {
  utc?: string;
  local?: string;
}
interface RawAirport {
  icao?: string;
  iata?: string;
  name?: string;
  shortName?: string;
  municipalityName?: string;
  countryCode?: string;
  timeZone?: string;
  location?: { lat: number; lon: number };
}
interface RawEndpoint {
  airport?: RawAirport;
  scheduledTime?: RawTime;
  revisedTime?: RawTime;
  predictedTime?: RawTime;
  runwayTime?: RawTime;
  terminal?: string;
  gate?: string;
  checkInDesk?: string;
  baggageBelt?: string;
  runway?: string;
}
export interface RawFlight {
  number?: string;
  callSign?: string;
  status?: string;
  codeshareStatus?: string;
  lastUpdatedUtc?: string;
  greatCircleDistance?: { km?: number };
  departure?: RawEndpoint;
  arrival?: RawEndpoint;
  aircraft?: { reg?: string; modeS?: string; model?: string };
  airline?: { name?: string; iata?: string; icao?: string };
  location?: {
    lat?: number;
    lon?: number;
    altitude?: { feet?: number };
    pressureAltitude?: { feet?: number };
    groundSpeed?: { kt?: number };
    trueTrack?: { deg?: number };
    reportedAtUtc?: string;
  };
}
export interface RawAircraft {
  reg?: string;
  hexIcao?: string;
  icaoCode?: string;
  model?: string;
  modelCode?: string;
  typeName?: string;
  airlineName?: string;
  serial?: string;
  ageYears?: number;
  firstFlightDate?: string;
  deliveryDate?: string;
  numSeats?: number;
  numEngines?: number;
  engineType?: string;
}

/** "2026-11-01 09:15Z" → ISO. AeroDataBox puts a space where ISO wants a T. */
export function adbTime(t?: RawTime): string | undefined {
  if (!t?.utc) return undefined;
  const d = new Date(t.utc.replace(' ', 'T'));
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
}

const STATUS: Record<string, FlightStatus> = {
  unknown: 'unknown',
  expected: 'scheduled',
  checkin: 'check-in',
  boarding: 'boarding',
  gateclosed: 'boarding',
  departed: 'departed',
  enroute: 'en-route',
  approaching: 'approaching',
  arrived: 'arrived',
  delayed: 'delayed',
  canceled: 'canceled',
  canceleduncertain: 'canceled',
  diverted: 'diverted',
};

function airport(a: RawAirport = {}): Airport {
  return {
    icao: a.icao ?? a.iata ?? '????',
    iata: a.iata,
    name: a.shortName ?? a.name ?? a.icao ?? 'Unknown airport',
    city: a.municipalityName,
    countryCode: a.countryCode,
    lat: a.location?.lat ?? 0,
    lon: a.location?.lon ?? 0,
    timeZone: a.timeZone,
  };
}

function endpoint(e: RawEndpoint = {}): FlightEndpoint {
  return {
    airport: airport(e.airport),
    times: {
      scheduled: adbTime(e.scheduledTime),
      revised: adbTime(e.revisedTime) ?? adbTime(e.predictedTime),
      runway: adbTime(e.runwayTime),
    },
    terminal: e.terminal,
    gate: e.gate,
    checkInDesk: e.checkInDesk,
    baggageBelt: e.baggageBelt,
    runway: e.runway,
  };
}

function location(raw: RawFlight): LivePosition | undefined {
  const l = raw.location;
  if (typeof l?.lat !== 'number' || typeof l?.lon !== 'number') return undefined;
  const at = l.reportedAtUtc ? new Date(l.reportedAtUtc.replace(' ', 'T')) : new Date();
  return {
    hex: raw.aircraft?.modeS?.toLowerCase() ?? '',
    callsign: raw.callSign?.trim() || undefined,
    registration: raw.aircraft?.reg,
    lat: l.lat,
    lon: l.lon,
    altitudeFt: l.pressureAltitude?.feet ?? l.altitude?.feet ?? null,
    groundSpeedKt: l.groundSpeed?.kt ?? null,
    track: l.trueTrack?.deg ?? null,
    verticalRateFpm: null,
    selectedAltitudeFt: null,
    onGround: false,
    timestamp: Number.isNaN(at.getTime()) ? new Date().toISOString() : at.toISOString(),
    source: 'aerodatabox',
  };
}

export function normalizeFlight(raw: RawFlight, date: string, source: FlightSummary['source']): FlightSummary {
  const departure = endpoint(raw.departure);
  const arrival = endpoint(raw.arrival);
  const number = raw.number ?? 'Unknown';
  const type = resolveAircraftType(raw.aircraft?.model);
  return {
    id: `${number.replace(/\s+/g, '')}-${date}`,
    number,
    callsign: raw.callSign?.trim() || undefined,
    airline: { name: raw.airline?.name ?? 'Unknown airline', iata: raw.airline?.iata, icao: raw.airline?.icao },
    status: STATUS[(raw.status ?? 'unknown').toLowerCase()] ?? 'unknown',
    departure,
    arrival,
    aircraft: {
      registration: raw.aircraft?.reg,
      hex: raw.aircraft?.modeS?.toLowerCase(),
      model: raw.aircraft?.model,
      typeCode: type?.code,
    },
    greatCircleKm:
      raw.greatCircleDistance?.km ?? distanceKm(departure.airport, arrival.airport),
    lastUpdated: (raw.lastUpdatedUtc && new Date(raw.lastUpdatedUtc.replace(' ', 'T')).toISOString()) || new Date().toISOString(),
    source,
    location: location(raw),
  };
}

export function normalizeAircraft(raw: RawAircraft): AircraftInfo {
  const type = resolveAircraftType(raw.icaoCode, raw.modelCode, raw.model, raw.typeName);
  return {
    registration: raw.reg ?? '',
    hex: raw.hexIcao?.toLowerCase(),
    typeCode: type?.code ?? raw.icaoCode,
    model: raw.model,
    modelCode: raw.modelCode,
    typeName: raw.typeName,
    airline: raw.airlineName,
    serial: raw.serial,
    ageYears: raw.ageYears,
    firstFlight: raw.firstFlightDate,
    deliveryDate: raw.deliveryDate,
    seats: raw.numSeats,
    engineCount: raw.numEngines,
    engineType: raw.engineType,
  };
}

/** Of several legs or days with the same number, the one a person most likely means right now. */
export function pickRelevant(flights: FlightSummary[], now = Date.now()): FlightSummary | null {
  if (!flights.length) return null;
  const airborne = flights.find((f) => ['departed', 'en-route', 'approaching'].includes(f.status));
  if (airborne) return airborne;
  const dep = (f: FlightSummary) => Date.parse(f.departure.times.revised ?? f.departure.times.scheduled ?? '') || 0;
  const arr = (f: FlightSummary) => Date.parse(f.arrival.times.revised ?? f.arrival.times.scheduled ?? '') || 0;
  // In progress by the clock, then the next to depart, then the most recent.
  const inWindow = flights.find((f) => dep(f) <= now && now <= arr(f) && f.status !== 'canceled');
  if (inWindow) return inWindow;
  const upcoming = flights.filter((f) => dep(f) > now).sort((a, b) => dep(a) - dep(b));
  if (upcoming.length) return upcoming[0];
  return [...flights].sort((a, b) => dep(b) - dep(a))[0];
}

export async function fetchFlights(number: string, date: string): Promise<RawFlight[]> {
  const path = `/flights/number/${encodeURIComponent(number)}/${date}?withAircraftImage=false&withLocation=true`;
  const res = await rapidApi<RawFlight[] | null>(env.aeroDataBoxHost, path);
  return res ?? [];
}

export async function fetchAircraft(reg: string): Promise<RawAircraft | null> {
  return rapidApi<RawAircraft | null>(env.aeroDataBoxHost, `/aircrafts/reg/${encodeURIComponent(reg)}`);
}
