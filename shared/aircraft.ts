// Aircraft types the app knows: real dimensions drive the procedural 3D model, the weight class
// scales the turbulence response, and cruiseFL seeds the vertical profile.

export type Winglet = 'none' | 'fence' | 'sharklet' | 'blended' | 'scimitar' | 'raked';
export type AircraftClass = 'light' | 'medium' | 'heavy';

export interface AircraftType {
  code: string; // ICAO type designator
  name: string;
  manufacturer: 'Airbus' | 'Boeing' | 'Embraer' | 'Bombardier' | 'ATR' | 'De Havilland';
  lengthM: number;
  spanM: number;
  heightM: number;
  fuselageM: number; // fuselage diameter
  engines: { count: 2 | 4; mount: 'wing' | 'tail'; kind: 'turbofan' | 'turboprop'; nacelleM: number };
  wing: 'low' | 'high';
  tail: 'conventional' | 't-tail';
  winglet: Winglet;
  sweepDeg: number;
  class: AircraftClass;
  cruiseFL: number;
  /** Real model in public/models, when one has been added (see public/models/README.md). */
  glb?: GlbModel;
}

export interface GlbModel {
  file: string;
  scale?: number;
  rotationY?: number;
}

const t = (x: AircraftType) => x;

/** The bundled models (public/models/CREDITS.md) all point their nose along +Z; turn them to +X. */
const nose = (file: string): GlbModel => ({ file, rotationY: Math.PI / 2 });

export const AIRCRAFT: Record<string, AircraftType> = Object.fromEntries(
  [
    // Airbus A320 family (3.95 m fuselage, 25° sweep)
    t({ code: 'A319', name: 'Airbus A319', manufacturer: 'Airbus', lengthM: 33.84, spanM: 34.1, heightM: 11.76, fuselageM: 3.95, engines: { count: 2, mount: 'wing', kind: 'turbofan', nacelleM: 2.0 }, wing: 'low', tail: 'conventional', winglet: 'fence', sweepDeg: 25, class: 'medium', cruiseFL: 370, glb: nose('a319.glb') }),
    t({ code: 'A19N', name: 'Airbus A319neo', manufacturer: 'Airbus', lengthM: 33.84, spanM: 35.8, heightM: 11.76, fuselageM: 3.95, engines: { count: 2, mount: 'wing', kind: 'turbofan', nacelleM: 2.3 }, wing: 'low', tail: 'conventional', winglet: 'sharklet', sweepDeg: 25, class: 'medium', cruiseFL: 370, glb: nose('a319.glb') }),
    t({ code: 'A320', name: 'Airbus A320', manufacturer: 'Airbus', lengthM: 37.57, spanM: 35.8, heightM: 11.76, fuselageM: 3.95, engines: { count: 2, mount: 'wing', kind: 'turbofan', nacelleM: 2.0 }, wing: 'low', tail: 'conventional', winglet: 'sharklet', sweepDeg: 25, class: 'medium', cruiseFL: 370, glb: nose('a320.glb') }),
    t({ code: 'A20N', name: 'Airbus A320neo', manufacturer: 'Airbus', lengthM: 37.57, spanM: 35.8, heightM: 11.76, fuselageM: 3.95, engines: { count: 2, mount: 'wing', kind: 'turbofan', nacelleM: 2.3 }, wing: 'low', tail: 'conventional', winglet: 'sharklet', sweepDeg: 25, class: 'medium', cruiseFL: 370, glb: nose('a320.glb') }),
    t({ code: 'A321', name: 'Airbus A321', manufacturer: 'Airbus', lengthM: 44.51, spanM: 35.8, heightM: 11.76, fuselageM: 3.95, engines: { count: 2, mount: 'wing', kind: 'turbofan', nacelleM: 2.0 }, wing: 'low', tail: 'conventional', winglet: 'sharklet', sweepDeg: 25, class: 'medium', cruiseFL: 360, glb: nose('a321.glb') }),
    t({ code: 'A21N', name: 'Airbus A321neo', manufacturer: 'Airbus', lengthM: 44.51, spanM: 35.8, heightM: 11.76, fuselageM: 3.95, engines: { count: 2, mount: 'wing', kind: 'turbofan', nacelleM: 2.3 }, wing: 'low', tail: 'conventional', winglet: 'sharklet', sweepDeg: 25, class: 'medium', cruiseFL: 360, glb: nose('a321.glb') }),
    // Airbus A220
    t({ code: 'BCS1', name: 'Airbus A220-100', manufacturer: 'Airbus', lengthM: 35.0, spanM: 35.1, heightM: 11.5, fuselageM: 3.51, engines: { count: 2, mount: 'wing', kind: 'turbofan', nacelleM: 2.1 }, wing: 'low', tail: 'conventional', winglet: 'blended', sweepDeg: 27, class: 'medium', cruiseFL: 370 }),
    t({ code: 'BCS3', name: 'Airbus A220-300', manufacturer: 'Airbus', lengthM: 38.7, spanM: 35.1, heightM: 11.5, fuselageM: 3.51, engines: { count: 2, mount: 'wing', kind: 'turbofan', nacelleM: 2.1 }, wing: 'low', tail: 'conventional', winglet: 'blended', sweepDeg: 27, class: 'medium', cruiseFL: 370 }),
    // Boeing 737 (3.76 m fuselage)
    t({ code: 'B737', name: 'Boeing 737-700', manufacturer: 'Boeing', lengthM: 33.6, spanM: 35.8, heightM: 12.5, fuselageM: 3.76, engines: { count: 2, mount: 'wing', kind: 'turbofan', nacelleM: 1.9 }, wing: 'low', tail: 'conventional', winglet: 'blended', sweepDeg: 25, class: 'medium', cruiseFL: 370, glb: nose('b738.glb') }),
    t({ code: 'B738', name: 'Boeing 737-800', manufacturer: 'Boeing', lengthM: 39.5, spanM: 35.8, heightM: 12.5, fuselageM: 3.76, engines: { count: 2, mount: 'wing', kind: 'turbofan', nacelleM: 1.9 }, wing: 'low', tail: 'conventional', winglet: 'blended', sweepDeg: 25, class: 'medium', cruiseFL: 370, glb: nose('b738.glb') }),
    t({ code: 'B739', name: 'Boeing 737-900', manufacturer: 'Boeing', lengthM: 42.1, spanM: 35.8, heightM: 12.5, fuselageM: 3.76, engines: { count: 2, mount: 'wing', kind: 'turbofan', nacelleM: 1.9 }, wing: 'low', tail: 'conventional', winglet: 'blended', sweepDeg: 25, class: 'medium', cruiseFL: 360, glb: nose('b738.glb') }),
    t({ code: 'B38M', name: 'Boeing 737 MAX 8', manufacturer: 'Boeing', lengthM: 39.52, spanM: 35.9, heightM: 12.3, fuselageM: 3.76, engines: { count: 2, mount: 'wing', kind: 'turbofan', nacelleM: 2.1 }, wing: 'low', tail: 'conventional', winglet: 'scimitar', sweepDeg: 25, class: 'medium', cruiseFL: 370, glb: nose('b738.glb') }),
    t({ code: 'B39M', name: 'Boeing 737 MAX 9', manufacturer: 'Boeing', lengthM: 42.16, spanM: 35.9, heightM: 12.3, fuselageM: 3.76, engines: { count: 2, mount: 'wing', kind: 'turbofan', nacelleM: 2.1 }, wing: 'low', tail: 'conventional', winglet: 'scimitar', sweepDeg: 25, class: 'medium', cruiseFL: 360, glb: nose('b738.glb') }),
    // Boeing 757 / 767 / 777 / 787 / 747
    t({ code: 'B752', name: 'Boeing 757-200', manufacturer: 'Boeing', lengthM: 47.3, spanM: 38.05, heightM: 13.6, fuselageM: 3.76, engines: { count: 2, mount: 'wing', kind: 'turbofan', nacelleM: 2.4 }, wing: 'low', tail: 'conventional', winglet: 'blended', sweepDeg: 25, class: 'medium', cruiseFL: 370 }),
    t({ code: 'B763', name: 'Boeing 767-300ER', manufacturer: 'Boeing', lengthM: 54.9, spanM: 47.6, heightM: 15.85, fuselageM: 5.03, engines: { count: 2, mount: 'wing', kind: 'turbofan', nacelleM: 2.8 }, wing: 'low', tail: 'conventional', winglet: 'none', sweepDeg: 31.5, class: 'heavy', cruiseFL: 370 }),
    t({ code: 'B772', name: 'Boeing 777-200ER', manufacturer: 'Boeing', lengthM: 63.7, spanM: 60.9, heightM: 18.5, fuselageM: 6.19, engines: { count: 2, mount: 'wing', kind: 'turbofan', nacelleM: 3.6 }, wing: 'low', tail: 'conventional', winglet: 'none', sweepDeg: 31.6, class: 'heavy', cruiseFL: 360, glb: nose('b77w.glb') }),
    t({ code: 'B77W', name: 'Boeing 777-300ER', manufacturer: 'Boeing', lengthM: 73.9, spanM: 64.8, heightM: 18.5, fuselageM: 6.19, engines: { count: 2, mount: 'wing', kind: 'turbofan', nacelleM: 3.9 }, wing: 'low', tail: 'conventional', winglet: 'raked', sweepDeg: 31.6, class: 'heavy', cruiseFL: 350, glb: nose('b77w.glb') }),
    t({ code: 'B788', name: 'Boeing 787-8', manufacturer: 'Boeing', lengthM: 56.7, spanM: 60.1, heightM: 16.9, fuselageM: 5.77, engines: { count: 2, mount: 'wing', kind: 'turbofan', nacelleM: 3.3 }, wing: 'low', tail: 'conventional', winglet: 'raked', sweepDeg: 32.2, class: 'heavy', cruiseFL: 390, glb: nose('b789.glb') }),
    t({ code: 'B789', name: 'Boeing 787-9', manufacturer: 'Boeing', lengthM: 62.8, spanM: 60.1, heightM: 17.0, fuselageM: 5.77, engines: { count: 2, mount: 'wing', kind: 'turbofan', nacelleM: 3.3 }, wing: 'low', tail: 'conventional', winglet: 'raked', sweepDeg: 32.2, class: 'heavy', cruiseFL: 390, glb: nose('b789.glb') }),
    t({ code: 'B78X', name: 'Boeing 787-10', manufacturer: 'Boeing', lengthM: 68.3, spanM: 60.1, heightM: 17.0, fuselageM: 5.77, engines: { count: 2, mount: 'wing', kind: 'turbofan', nacelleM: 3.3 }, wing: 'low', tail: 'conventional', winglet: 'raked', sweepDeg: 32.2, class: 'heavy', cruiseFL: 380, glb: nose('b789.glb') }),
    t({ code: 'B744', name: 'Boeing 747-400', manufacturer: 'Boeing', lengthM: 70.6, spanM: 64.4, heightM: 19.4, fuselageM: 6.5, engines: { count: 4, mount: 'wing', kind: 'turbofan', nacelleM: 2.8 }, wing: 'low', tail: 'conventional', winglet: 'blended', sweepDeg: 37.5, class: 'heavy', cruiseFL: 350, glb: nose('b744.glb') }),
    t({ code: 'B748', name: 'Boeing 747-8', manufacturer: 'Boeing', lengthM: 76.3, spanM: 68.4, heightM: 19.4, fuselageM: 6.5, engines: { count: 4, mount: 'wing', kind: 'turbofan', nacelleM: 3.2 }, wing: 'low', tail: 'conventional', winglet: 'raked', sweepDeg: 37.5, class: 'heavy', cruiseFL: 350, glb: nose('b744.glb') }),
    // Airbus widebodies
    t({ code: 'A332', name: 'Airbus A330-200', manufacturer: 'Airbus', lengthM: 58.82, spanM: 60.3, heightM: 17.4, fuselageM: 5.64, engines: { count: 2, mount: 'wing', kind: 'turbofan', nacelleM: 3.0 }, wing: 'low', tail: 'conventional', winglet: 'blended', sweepDeg: 30, class: 'heavy', cruiseFL: 370 }),
    t({ code: 'A333', name: 'Airbus A330-300', manufacturer: 'Airbus', lengthM: 63.67, spanM: 60.3, heightM: 16.85, fuselageM: 5.64, engines: { count: 2, mount: 'wing', kind: 'turbofan', nacelleM: 3.0 }, wing: 'low', tail: 'conventional', winglet: 'blended', sweepDeg: 30, class: 'heavy', cruiseFL: 370 }),
    t({ code: 'A339', name: 'Airbus A330-900neo', manufacturer: 'Airbus', lengthM: 63.66, spanM: 64.0, heightM: 16.79, fuselageM: 5.64, engines: { count: 2, mount: 'wing', kind: 'turbofan', nacelleM: 3.3 }, wing: 'low', tail: 'conventional', winglet: 'sharklet', sweepDeg: 30, class: 'heavy', cruiseFL: 380 }),
    t({ code: 'A359', name: 'Airbus A350-900', manufacturer: 'Airbus', lengthM: 66.8, spanM: 64.75, heightM: 17.05, fuselageM: 5.96, engines: { count: 2, mount: 'wing', kind: 'turbofan', nacelleM: 3.5 }, wing: 'low', tail: 'conventional', winglet: 'sharklet', sweepDeg: 31.9, class: 'heavy', cruiseFL: 390, glb: nose('a359.glb') }),
    t({ code: 'A35K', name: 'Airbus A350-1000', manufacturer: 'Airbus', lengthM: 73.79, spanM: 64.75, heightM: 17.08, fuselageM: 5.96, engines: { count: 2, mount: 'wing', kind: 'turbofan', nacelleM: 3.5 }, wing: 'low', tail: 'conventional', winglet: 'sharklet', sweepDeg: 31.9, class: 'heavy', cruiseFL: 380, glb: nose('a359.glb') }),
    t({ code: 'A388', name: 'Airbus A380-800', manufacturer: 'Airbus', lengthM: 72.72, spanM: 79.75, heightM: 24.09, fuselageM: 7.14, engines: { count: 4, mount: 'wing', kind: 'turbofan', nacelleM: 3.4 }, wing: 'low', tail: 'conventional', winglet: 'fence', sweepDeg: 33.5, class: 'heavy', cruiseFL: 370, glb: nose('a388.glb') }),
    // Regional
    t({ code: 'E75L', name: 'Embraer E175', manufacturer: 'Embraer', lengthM: 31.68, spanM: 26.0, heightM: 9.86, fuselageM: 3.01, engines: { count: 2, mount: 'wing', kind: 'turbofan', nacelleM: 1.6 }, wing: 'low', tail: 'conventional', winglet: 'blended', sweepDeg: 23.5, class: 'light', cruiseFL: 350 }),
    t({ code: 'E190', name: 'Embraer E190', manufacturer: 'Embraer', lengthM: 36.24, spanM: 28.72, heightM: 10.57, fuselageM: 3.35, engines: { count: 2, mount: 'wing', kind: 'turbofan', nacelleM: 1.8 }, wing: 'low', tail: 'conventional', winglet: 'blended', sweepDeg: 23.5, class: 'light', cruiseFL: 350 }),
    t({ code: 'E195', name: 'Embraer E195', manufacturer: 'Embraer', lengthM: 38.65, spanM: 28.72, heightM: 10.57, fuselageM: 3.35, engines: { count: 2, mount: 'wing', kind: 'turbofan', nacelleM: 1.8 }, wing: 'low', tail: 'conventional', winglet: 'blended', sweepDeg: 23.5, class: 'light', cruiseFL: 350 }),
    t({ code: 'CRJ9', name: 'Bombardier CRJ900', manufacturer: 'Bombardier', lengthM: 36.2, spanM: 24.9, heightM: 7.5, fuselageM: 2.69, engines: { count: 2, mount: 'tail', kind: 'turbofan', nacelleM: 1.4 }, wing: 'low', tail: 't-tail', winglet: 'blended', sweepDeg: 26.9, class: 'light', cruiseFL: 350 }),
    t({ code: 'AT76', name: 'ATR 72-600', manufacturer: 'ATR', lengthM: 27.17, spanM: 27.05, heightM: 7.65, fuselageM: 2.57, engines: { count: 2, mount: 'wing', kind: 'turboprop', nacelleM: 1.1 }, wing: 'high', tail: 't-tail', winglet: 'none', sweepDeg: 3, class: 'light', cruiseFL: 230 }),
    t({ code: 'DH8D', name: 'De Havilland Dash 8-400', manufacturer: 'De Havilland', lengthM: 32.83, spanM: 28.4, heightM: 8.3, fuselageM: 2.69, engines: { count: 2, mount: 'wing', kind: 'turboprop', nacelleM: 1.3 }, wing: 'high', tail: 't-tail', winglet: 'none', sweepDeg: 2, class: 'light', cruiseFL: 250 }),
  ].map((a) => [a.code, a]),
);

// Model-text patterns, most specific first. Matched against an upper-cased, punctuation-free string.
const RULES: [RegExp, string][] = [
  [/A ?321 ?(NEO|N\b)|A21N/, 'A21N'],
  [/A ?320 ?(NEO|N\b)|A20N/, 'A20N'],
  [/A ?319 ?(NEO|N\b)|A19N/, 'A19N'],
  [/A ?321/, 'A321'],
  [/A ?320/, 'A320'],
  [/A ?319/, 'A319'],
  [/A ?220 ?100|BCS1|CS ?100/, 'BCS1'],
  [/A ?220|BCS3|CS ?300/, 'BCS3'],
  [/737 ?MAX ?9|B39M/, 'B39M'],
  [/737 ?MAX|B38M|737 ?8 ?200/, 'B38M'],
  [/737 ?9|B739/, 'B739'],
  [/737 ?8|B738/, 'B738'],
  [/737 ?7|B737|\b737\b/, 'B737'],
  [/757|B752/, 'B752'],
  [/767|B763/, 'B763'],
  [/777 ?3|B77W/, 'B77W'],
  [/777|B772/, 'B772'],
  [/787 ?10|B78X/, 'B78X'],
  [/787 ?8|B788/, 'B788'],
  [/787|B789|DREAMLINER/, 'B789'],
  [/747 ?8|B748/, 'B748'],
  [/747|B744/, 'B744'],
  [/A ?330 ?9|A339|A ?330 ?NEO/, 'A339'],
  [/A ?330 ?2|A332/, 'A332'],
  [/A ?330|A333/, 'A333'],
  [/A ?350 ?1000|A35K/, 'A35K'],
  [/A ?350|A359/, 'A359'],
  [/A ?380|A388/, 'A388'],
  [/E ?175|E75L|E75S|ERJ ?175|EMBRAER 175/, 'E75L'],
  [/E ?195|E195|EMBRAER 195/, 'E195'],
  [/E ?190|E190|EMBRAER 190/, 'E190'],
  [/CRJ ?9|CRJ9|CRJ ?900/, 'CRJ9'],
  [/ATR ?72|AT76|AT75|AT72/, 'AT76'],
  [/DASH ?8|DH8D|Q400/, 'DH8D'],
];

/** Resolve an ICAO type code or free-text model ("Airbus A321 NEO", "Boeing 737-800") to a known type. */
export function resolveAircraftType(...hints: (string | undefined | null)[]): AircraftType | null {
  for (const hint of hints) {
    if (!hint) continue;
    const code = hint.trim().toUpperCase();
    if (AIRCRAFT[code]) return AIRCRAFT[code];
  }
  for (const hint of hints) {
    if (!hint) continue;
    const s = hint.toUpperCase().replace(/[-_/().,]/g, ' ').replace(/\s+/g, ' ');
    for (const [re, code] of RULES) if (re.test(s)) return AIRCRAFT[code];
  }
  return null;
}

/** Stand-in models by class, used when a type has no model of its own (or its file is missing). */
export const GENERIC_GLB: Record<AircraftClass, GlbModel> = {
  light: { file: 'regional.glb' },
  medium: nose('a320.glb'),
  heavy: nose('b789.glb'),
};

/** Model files to try for a type, most specific first. */
export function glbCandidates(type: AircraftType): GlbModel[] {
  return type.glb ? [type.glb, GENERIC_GLB[type.class]] : [GENERIC_GLB[type.class]];
}

/** Generic fallback so the UI always has something to draw. */
export const GENERIC_NARROWBODY: AircraftType = { ...AIRCRAFT.A320, code: 'ZZZZ', name: 'Airliner', glb: undefined };
