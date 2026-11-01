// Simplified airline liveries for the procedural models: fuselage, tail, a belly/cheatline accent
// and engine cowlings. Keyed by ICAO airline code, with IATA aliases.

export interface Livery {
  fuselage: string;
  belly: string;
  tail: string;
  tailAccent: string;
  engines: string;
  /** Windows-band cheatline, when the livery has one. */
  cheatline?: string;
}

const L = (tail: string, tailAccent: string, opts: Partial<Livery> = {}): Livery => ({
  fuselage: '#f4f5f7',
  belly: '#e3e5e9',
  tail,
  tailAccent,
  engines: opts.engines ?? '#d9dce1',
  ...opts,
});

export const LIVERIES: Record<string, Livery> = {
  IBE: L('#d7192d', '#ffcb05', { engines: '#d7192d' }),
  VLG: L('#ffcc00', '#4d4d4f', { engines: '#ffcc00', belly: '#4d4d4f' }),
  AEA: L('#0a2d7a', '#00a0df', { belly: '#0a2d7a' }),
  VOE: L('#e30613', '#2b2b2b'),
  RYR: L('#073590', '#f1c933', { belly: '#073590', engines: '#073590' }),
  EZY: L('#ff6600', '#ffffff', { engines: '#ff6600' }),
  BAW: L('#1b2c59', '#c8102e', { belly: '#1b2c59', engines: '#c0c4cc' }),
  VIR: L('#e10a0a', '#5a1a5e', { engines: '#e10a0a' }),
  AFR: L('#ffffff', '#e2001a', { cheatline: '#002157' }),
  KLM: L('#00a1de', '#ffffff', { fuselage: '#f4f5f7', cheatline: '#00a1de', belly: '#00a1de', engines: '#00a1de' }),
  DLH: L('#05164d', '#ffad00', { engines: '#05164d', belly: '#05164d' }),
  SWR: L('#e2001a', '#ffffff'),
  AUA: L('#e30613', '#ffffff', { belly: '#e30613' }),
  EWG: L('#a5027d', '#00bfb3', { engines: '#a5027d' }),
  TAP: L('#00a650', '#e2001a'),
  ITY: L('#0f3a7a', '#78be20'),
  SAS: L('#000a8c', '#d3d3d3', { engines: '#000a8c' }),
  FIN: L('#0b1560', '#ffffff', { engines: '#0b1560' }),
  EIN: L('#006272', '#7ac143', { belly: '#006272' }),
  LOT: L('#0f2d69', '#ffffff'),
  WZZ: L('#c6007e', '#2a2a72', { engines: '#c6007e', belly: '#2a2a72' }),
  NAX: L('#d81939', '#ffffff', { engines: '#d81939' }),
  TRA: L('#00d66c', '#0b2bd9'),
  THY: L('#c70a0c', '#ffffff'),
  UAE: L('#ffffff', '#d71921', { engines: '#c9ccd2' }),
  QTR: L('#5c0632', '#ffffff', { engines: '#5c0632' }),
  ETD: L('#bd8b13', '#5c4b2d'),
  SIA: L('#1d2c63', '#f7b500', { engines: '#1d2c63' }),
  CPA: L('#006564', '#ffffff', { cheatline: '#006564' }),
  ANA: L('#13448f', '#00a9e0', { cheatline: '#13448f' }),
  JAL: L('#ffffff', '#cc0000'),
  QFA: L('#e0001b', '#ffffff', { engines: '#e0001b' }),
  AAL: L('#0078d2', '#c30019', { fuselage: '#c7ced6', belly: '#a7b3be' }),
  DAL: L('#003366', '#c01933', { belly: '#003366' }),
  UAL: L('#002244', '#1a62c6', { belly: '#002244', engines: '#002244' }),
  SWA: L('#304cb2', '#ffbf27', { belly: '#304cb2' }),
  JBU: L('#003876', '#5a9be6', { engines: '#003876' }),
  ASA: L('#01426a', '#48a9c5'),
  ACA: L('#111111', '#f01428', { engines: '#111111' }),
};

const IATA_ALIASES: Record<string, string> = {
  IB: 'IBE', VY: 'VLG', UX: 'AEA', V7: 'VOE', FR: 'RYR', U2: 'EZY', BA: 'BAW', VS: 'VIR', AF: 'AFR', KL: 'KLM',
  LH: 'DLH', LX: 'SWR', OS: 'AUA', EW: 'EWG', TP: 'TAP', AZ: 'ITY', SK: 'SAS', AY: 'FIN', EI: 'EIN', LO: 'LOT',
  W6: 'WZZ', DY: 'NAX', HV: 'TRA', TK: 'THY', EK: 'UAE', QR: 'QTR', EY: 'ETD', SQ: 'SIA', CX: 'CPA', NH: 'ANA',
  JL: 'JAL', QF: 'QFA', AA: 'AAL', DL: 'DAL', UA: 'UAL', WN: 'SWA', B6: 'JBU', AS: 'ASA', AC: 'ACA',
};

const NEUTRAL = L('#3a4a5e', '#8fa3b8');

export function liveryFor(icao?: string, iata?: string): Livery {
  if (icao && LIVERIES[icao.toUpperCase()]) return LIVERIES[icao.toUpperCase()];
  const alias = iata && IATA_ALIASES[iata.toUpperCase()];
  if (alias && LIVERIES[alias]) return LIVERIES[alias];
  return NEUTRAL;
}
