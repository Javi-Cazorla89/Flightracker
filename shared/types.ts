// Types shared by the server (which normalizes provider data into them) and the web app.
// Times are ISO-8601 UTC strings; distances in km; altitudes in feet; speeds in knots.

export interface Airport {
  icao: string;
  iata?: string;
  name: string;
  city?: string;
  countryCode?: string;
  lat: number;
  lon: number;
  timeZone?: string;
}

export interface FlightTimes {
  scheduled?: string;
  revised?: string; // estimated / revised gate time
  runway?: string; // wheels off / on
  actual?: string;
}

export interface FlightEndpoint {
  airport: Airport;
  times: FlightTimes;
  terminal?: string;
  gate?: string;
  checkInDesk?: string;
  baggageBelt?: string;
  runway?: string;
}

export type FlightStatus =
  | 'scheduled'
  | 'check-in'
  | 'boarding'
  | 'departed'
  | 'en-route'
  | 'approaching'
  | 'arrived'
  | 'delayed'
  | 'canceled'
  | 'diverted'
  | 'unknown';

export interface AircraftRef {
  registration?: string;
  hex?: string; // ICAO 24-bit address, lowercase
  model?: string; // provider text, e.g. "Airbus A321 NEO"
  typeCode?: string; // ICAO type designator, e.g. "A21N"
}

export interface FlightSummary {
  id: string; // "IB3170-2026-11-01"
  number: string; // "IB 3170"
  callsign?: string; // "IBE3170"
  airline: { name: string; iata?: string; icao?: string };
  status: FlightStatus;
  departure: FlightEndpoint;
  arrival: FlightEndpoint;
  aircraft: AircraftRef;
  greatCircleKm: number;
  lastUpdated: string;
  source: 'aerodatabox' | 'mock';
  /** AeroDataBox's own last position, used when no ADS-B feed can see the aircraft (e.g. over oceans). */
  location?: LivePosition;
}

export interface LivePosition {
  hex: string;
  callsign?: string;
  registration?: string;
  typeCode?: string;
  lat: number;
  lon: number;
  altitudeFt: number | null; // barometric; null when on the ground
  groundSpeedKt: number | null;
  track: number | null; // degrees true
  verticalRateFpm: number | null;
  selectedAltitudeFt: number | null; // MCP/FCU selected altitude when broadcast
  squawk?: string;
  onGround: boolean;
  timestamp: string; // time of the position fix
  source: 'adsb.lol' | 'adsb.fi' | 'adsbx' | 'aerodatabox' | 'mock';
}

export interface TrailPoint {
  t: number; // epoch ms
  lat: number;
  lon: number;
  alt: number | null;
  gs: number | null;
  vr: number | null;
  track: number | null;
}

export interface LiveResponse {
  position: LivePosition | null;
  trail: TrailPoint[];
  coverage: 'live' | 'stale' | 'none';
}

export interface AircraftInfo {
  registration: string;
  hex?: string;
  typeCode?: string;
  model?: string;
  modelCode?: string;
  typeName?: string;
  airline?: string;
  serial?: string;
  ageYears?: number;
  firstFlight?: string;
  deliveryDate?: string;
  seats?: number;
  engineCount?: number;
  engineType?: string;
}

export type Severity = 'none' | 'light' | 'moderate' | 'severe';
export type FlightPhase = 'climb' | 'cruise' | 'descent';

export interface TurbulenceDiagnostics {
  windKt: number; // wind speed at flight level
  shear: number; // vertical wind shear, 1/s
  ellrodTI1: number; // 1e-7 s^-2
  richardson: number | null;
  cape: number; // J/kg
  convective: boolean;
  mountainWave: number; // 0..1 likelihood factor
}

export interface TurbulenceSegment {
  index: number;
  fromKm: number;
  toKm: number;
  lat: number;
  lon: number;
  eta: string;
  minutesFromNow: number;
  flightLevel: number; // hundreds of feet
  phase: FlightPhase;
  edr: number; // eddy dissipation rate, m^(2/3) s^-1, adjusted for aircraft class
  severity: Severity;
  pLight: number; // P(≥ light), 0..1
  pModerate: number; // P(≥ moderate)
  pSevere: number; // P(≥ severe)
  drivers: string[];
  diagnostics: TurbulenceDiagnostics;
}

export interface TurbulenceObservation {
  kind: 'pirep' | 'sigmet' | 'isigmet' | 'gairmet';
  severity: Severity;
  hazard: 'turbulence' | 'convection';
  text: string;
  ageMinutes?: number;
  validFrom?: string;
  validTo?: string;
  baseFt?: number;
  topFt?: number;
  lat?: number;
  lon?: number;
  polygon?: [number, number][]; // [lon, lat]
}

export interface TurbulenceForecast {
  flightId: string;
  generatedAt: string;
  modelRun?: string;
  aircraftClass: 'light' | 'medium' | 'heavy';
  segments: TurbulenceSegment[];
  observations: TurbulenceObservation[];
  overall: {
    pLight: number;
    pModerate: number;
    pSevere: number;
    worst: Severity;
    worstSegment: number | null;
    minutesLight: number;
    minutesModerate: number;
    summary: string;
  };
  sources: string[];
  disclaimer: string;
}

export interface SurfaceWeather {
  temperatureC: number;
  apparentC: number;
  windKt: number;
  windDir: number;
  gustKt: number;
  visibilityKm: number | null;
  cloudCover: number; // %
  weatherCode: number;
  description: string;
  isDay: boolean;
  time: string;
}

export interface ApiError {
  error: string;
  detail?: string;
}
