// Procedural airliner built from real dimensions (shared/aircraft.ts). Units are metres.
// Axes: +x nose, +y up, +z starboard; the origin is mid-fuselage on its axis.
import * as THREE from 'three';
import type { AircraftType } from '@shared/aircraft';
import type { Livery } from '@shared/liveries';
import { paintFin, paintFuselage } from './paint';

export interface BuildOptions {
  livery: Livery;
  airlineName?: string;
  registration?: string;
  gearDown?: boolean;
}

export interface AircraftRig {
  group: THREE.Group;
  lights: { mesh: THREE.Mesh; glow: THREE.Sprite; kind: 'nav' | 'strobe' | 'beacon'; phase: number }[];
  props: THREE.Object3D[];
  gear: THREE.Object3D;
  lengthM: number;
  dispose(): void;
}

const X = new THREE.Vector3(1, 0, 0);
const rad = THREE.MathUtils.degToRad;
const smooth = (t: number) => t * t * (3 - 2 * t);

// ── Fuselage ────────────────────────────────────────────────────────────────────────────────

export interface FuselageShape {
  L: number;
  R: number;
  nose: number; // fraction of length
  tail: number; // where the tail cone starts
}

/** Radius and centre-line height at fraction s (0 nose … 1 tail). */
export function fuselageAt(f: FuselageShape, s: number): { r: number; cy: number } {
  const { R } = f;
  if (s < f.nose) {
    const t = s / f.nose;
    return { r: R * Math.sqrt(1 - Math.pow(1 - t, 2.4)), cy: -0.16 * R * (1 - t) * (1 - t) };
  }
  if (s > f.tail) {
    const t = (s - f.tail) / (1 - f.tail);
    const e = smooth(t);
    let r = R * (1 - 0.9 * e);
    if (s > 0.985) r *= (1 - s) / 0.015;
    return { r, cy: 0.78 * R * Math.pow(e, 1.2) };
  }
  return { r: R, cy: 0 };
}

function fuselageGeometry(f: FuselageShape): THREE.BufferGeometry {
  const NR = 150;
  const NS = 64;
  const pos: number[] = [];
  const uv: number[] = [];
  for (let i = 0; i <= NR; i++) {
    const s = i / NR;
    const { r, cy } = fuselageAt(f, s);
    const x = f.L / 2 - s * f.L;
    for (let j = 0; j <= NS; j++) {
      const th = (j / NS) * Math.PI * 2;
      pos.push(x, cy + r * 1.03 * Math.cos(th), r * Math.sin(th));
      uv.push(s, j / NS);
    }
  }
  const idx: number[] = [];
  for (let i = 0; i < NR; i++) {
    for (let j = 0; j < NS; j++) {
      const a = i * (NS + 1) + j;
      const b = a + NS + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // Average normals across the UV seam so it doesn't show as a crease.
  const n = g.getAttribute('normal') as THREE.BufferAttribute;
  for (let i = 0; i <= NR; i++) {
    const a = i * (NS + 1);
    const b = a + NS;
    const v = new THREE.Vector3().fromBufferAttribute(n, a).add(new THREE.Vector3().fromBufferAttribute(n, b)).normalize();
    n.setXYZ(a, v.x, v.y, v.z);
    n.setXYZ(b, v.x, v.y, v.z);
  }
  return g;
}

// ── Lifting surfaces (wings, stabilisers, fin, winglets) ───────────────────────────────────

interface Station {
  le: THREE.Vector3; // leading-edge point
  chord: number;
  thick: number; // thickness / chord
  span: THREE.Vector3; // local span direction; the airfoil lies in the plane normal to it
}

/** NACA-style airfoil loop: upper surface TE→LE, then lower LE→TE. Returns [x/c, y/c]. */
function airfoil(n: number, t: number, m = 0.02, p = 0.4): [number, number][] {
  const xs = Array.from({ length: n + 1 }, (_, i) => (1 - Math.cos((Math.PI * i) / n)) / 2);
  const yt = (x: number) => 5 * t * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4);
  const yc = (x: number) => (x < p ? (m / (p * p)) * (2 * p * x - x * x) : (m / ((1 - p) * (1 - p))) * (1 - 2 * p + 2 * p * x - x * x));
  const upper = xs.slice().reverse().map((x) => [x, yc(x) + yt(x)] as [number, number]);
  const lower = xs.slice(1).map((x) => [x, yc(x) - yt(x)] as [number, number]);
  return [...upper, ...lower];
}

function surfaceGeometry(stations: Station[], camber = 0.02, nChord = 18, capTip = true): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  let ring = 0;
  stations.forEach((st, k) => {
    const loop = airfoil(nChord, st.thick, camber);
    ring = loop.length;
    const normal = new THREE.Vector3().crossVectors(st.span, X).normalize();
    loop.forEach(([xc, yc], i) => {
      const p = st.le.clone().addScaledVector(X, -xc * st.chord).addScaledVector(normal, yc * st.chord);
      pos.push(p.x, p.y, p.z);
      uv.push(i / (loop.length - 1), k / (stations.length - 1));
    });
  });
  const idx: number[] = [];
  for (let k = 0; k < stations.length - 1; k++) {
    for (let i = 0; i < ring - 1; i++) {
      const a = k * ring + i;
      const b = a + ring;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  if (capTip) {
    // Fan the tip closed around its centroid.
    const base = (stations.length - 1) * ring;
    const c = new THREE.Vector3();
    for (let i = 0; i < ring; i++) c.add(new THREE.Vector3(pos[(base + i) * 3], pos[(base + i) * 3 + 1], pos[(base + i) * 3 + 2]));
    c.divideScalar(ring);
    const ci = pos.length / 3;
    pos.push(c.x, c.y, c.z);
    uv.push(0.5, 1);
    for (let i = 0; i < ring - 1; i++) idx.push(base + i, ci, base + i + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Port-side copy: mirror z and flip the winding so normals still point outward. */
function mirrorZ(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const m = g.clone();
  m.scale(1, 1, -1);
  const index = m.getIndex()!;
  const arr = index.array as Uint16Array | Uint32Array;
  for (let i = 0; i < arr.length; i += 3) [arr[i + 1], arr[i + 2]] = [arr[i + 2], arr[i + 1]];
  index.needsUpdate = true;
  m.computeVertexNormals();
  return m;
}

// ── Planform ────────────────────────────────────────────────────────────────────────────────

interface Wing {
  stations: Station[];
  xLE(z: number): number;
  y(z: number): number;
  chord(z: number): number;
  semi: number;
  rootChord: number;
  tip: Station;
}

function buildWing(t: AircraftType, f: FuselageShape): Wing {
  const prop = t.engines.kind === 'turboprop';
  const semi = t.spanM / 2;
  const cRoot = t.spanM * (prop ? 0.1 : t.class === 'light' ? 0.16 : 0.17);
  const cTip = cRoot * (prop ? 0.55 : 0.24);
  const zRoot = f.R * 0.7;
  const sweepLE = rad(t.sweepDeg + (prop ? 0 : 4));
  const dihedral = rad(t.wing === 'high' ? 1.5 : 5.5);
  const xRootLE = f.L * (t.wing === 'high' ? 0.07 : 0.12);
  const yRoot = t.wing === 'high' ? 0.78 * f.R : -0.55 * f.R;
  const winglet = t.winglet;
  const tipZ = semi * (winglet === 'raked' ? 0.9 : winglet === 'none' || winglet === 'fence' ? 1 : 0.985);
  const zKink = prop ? zRoot : zRoot + 0.3 * (tipZ - zRoot);

  const xLE = (z: number) => xRootLE - (z - zRoot) * Math.tan(sweepLE);
  const y = (z: number) => yRoot + (z - zRoot) * Math.tan(dihedral);
  const teRoot = xRootLE - cRoot;
  const cKink = xLE(zKink) - teRoot;
  const chord = (z: number) => (z <= zKink ? xLE(z) - teRoot : cKink + (cTip - cKink) * ((z - zKink) / (tipZ - zKink)));
  const thick = (z: number) => (prop ? 0.18 : 0.15) - ((z - zRoot) / (tipZ - zRoot)) * (prop ? 0.05 : 0.05);
  const span = new THREE.Vector3(0, Math.sin(dihedral), Math.cos(dihedral));

  const zs = [zRoot, zKink, ...[0.2, 0.4, 0.6, 0.8, 1].map((e) => zKink + e * (tipZ - zKink))].filter((z, i, a) => i === 0 || z > a[i - 1] + 0.01);
  const stations: Station[] = zs.map((z) => ({ le: new THREE.Vector3(xLE(z), y(z), z), chord: chord(z), thick: thick(z), span }));

  if (winglet === 'raked') {
    // Raked tip: the last tenth of the span sweeps hard and tapers to a point.
    const tip = stations[stations.length - 1];
    const steps = [0.35, 0.7, 1];
    for (const e of steps) {
      const z = tipZ + e * (semi - tipZ);
      const le = new THREE.Vector3(tip.le.x - (z - tipZ) * Math.tan(rad(55)), y(z), z);
      stations.push({ le, chord: tip.chord * (1 - 0.72 * e), thick: 0.09, span });
    }
  }
  return { stations, xLE, y, chord, semi, rootChord: cRoot, tip: stations[stations.length - 1] };
}

/** Winglet stations rising from the wing tip: a short bend, then the fin. */
function wingletStations(tip: Station, t: AircraftType, up = true): Station[] {
  const spec = {
    sharklet: { h: 0.068, r: 0.018, cant: 12, sweep: 38, taper: 0.35 },
    blended: { h: 0.067, r: 0.045, cant: 18, sweep: 32, taper: 0.4 },
    scimitar: { h: 0.055, r: 0.03, cant: 14, sweep: 35, taper: 0.3 },
    fence: { h: 0.022, r: 0.002, cant: 0, sweep: 50, taper: 0.25 },
  }[t.winglet as 'sharklet' | 'blended' | 'scimitar' | 'fence'];
  if (!spec) return [];
  const H = spec.h * t.spanM * (up ? 1 : 0.45);
  const rb = spec.r * t.spanM;
  const dir = up ? 1 : -1;
  const out: Station[] = [];
  const endAngle = rad(90 - spec.cant);
  const arc = 4;
  for (let i = 1; i <= arc; i++) {
    const a = (endAngle * i) / arc;
    const le = tip.le.clone().add(new THREE.Vector3(-Math.sin(a) * rb * 0.4, dir * rb * (1 - Math.cos(a)), rb * Math.sin(a)));
    const span = new THREE.Vector3(0, dir * Math.sin(a), Math.cos(a)).normalize();
    out.push({ le, chord: tip.chord * (1 - 0.05 * (i / arc)), thick: tip.thick * 0.9, span });
  }
  const base = out[out.length - 1];
  const span = base.span.clone();
  for (const e of [0.35, 0.7, 1]) {
    const le = base.le.clone().addScaledVector(span, H * e).add(new THREE.Vector3(-H * e * Math.tan(rad(spec.sweep)), 0, 0));
    out.push({ le, chord: base.chord * (1 - (1 - spec.taper) * e), thick: 0.09, span });
  }
  return [tip, ...out];
}

// ── Engines ─────────────────────────────────────────────────────────────────────────────────

function nacelle(d: number, len: number, mats: Materials, prop: boolean): { group: THREE.Group; prop?: THREE.Object3D } {
  const g = new THREE.Group();
  const r = d / 2;
  // Back to front (increasing y), so the lathe's normals face outward.
  const profile = (prop
    ? [[0.55, 0.5], [0.85, 0.42], [1, 0.25], [1, -0.1], [0.8, -0.35], [0.35, -0.5]]
    : [[0.8, 0.5], [0.93, 0.485], [1, 0.44], [1, 0.18], [0.94, -0.2], [0.8, -0.42], [0.74, -0.5]]
  ).reverse();
  const lathe = new THREE.LatheGeometry(profile.map(([pr, py]) => new THREE.Vector2(pr * r, py * len)), 40);
  lathe.rotateZ(-Math.PI / 2); // lathe axis +y → +x (front of the nacelle faces the nose)
  g.add(new THREE.Mesh(lathe, mats.engine));

  if (!prop) {
    const lip = new THREE.Mesh(new THREE.TorusGeometry(r * 0.865, r * 0.07, 12, 40), mats.chrome);
    lip.rotation.y = Math.PI / 2;
    lip.position.x = len * 0.495;
    const fan = new THREE.Mesh(new THREE.CircleGeometry(r * 0.8, 40), mats.fan);
    fan.rotation.y = Math.PI / 2;
    fan.position.x = len * 0.42;
    const spinner = new THREE.Mesh(new THREE.ConeGeometry(r * 0.2, r * 0.45, 24), mats.spinner);
    spinner.rotation.z = -Math.PI / 2;
    spinner.position.x = len * 0.42 + r * 0.22;
    const core = new THREE.Mesh(new THREE.ConeGeometry(r * 0.55, len * 0.32, 32, 1, true), mats.metal);
    core.rotation.z = Math.PI / 2;
    core.position.x = -len * 0.6;
    g.add(lip, fan, spinner, core);
    return { group: g };
  }

  // Six-bladed propeller with a faint disc so it reads as spinning.
  const hub = new THREE.Group();
  const propD = d * 3.6;
  const spinner = new THREE.Mesh(new THREE.ConeGeometry(r * 0.55, r * 1.3, 24), mats.spinner);
  spinner.rotation.z = -Math.PI / 2;
  spinner.position.x = r * 0.65;
  hub.add(spinner);
  for (let i = 0; i < 6; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.06, propD / 2, 0.22), mats.prop);
    blade.geometry.translate(0, propD / 4, 0);
    blade.rotation.x = (i / 6) * Math.PI * 2;
    blade.rotateY(rad(25));
    hub.add(blade);
  }
  const disc = new THREE.Mesh(new THREE.CircleGeometry(propD / 2, 48), mats.disc);
  disc.rotation.y = Math.PI / 2;
  hub.add(disc);
  hub.position.x = len * 0.5;
  g.add(hub);
  return { group: g, prop: hub };
}

// ── Materials ───────────────────────────────────────────────────────────────────────────────

type Materials = ReturnType<typeof materials>;

function materials(o: BuildOptions, t: AircraftType, f: FuselageShape) {
  const fuselageTex = paintFuselage(o.livery, f, t, o.airlineName, o.registration);
  const finTex = paintFin(o.livery);
  const paint = (map: THREE.Texture) =>
    new THREE.MeshPhysicalMaterial({ map, roughness: 0.32, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.12 });
  return {
    fuselage: paint(fuselageTex),
    fin: paint(finTex),
    wing: new THREE.MeshPhysicalMaterial({ color: '#c6cbd2', roughness: 0.42, metalness: 0.32, clearcoat: 0.4, clearcoatRoughness: 0.3 }),
    engine: new THREE.MeshPhysicalMaterial({ color: o.livery.engines, roughness: 0.3, metalness: 0.08, clearcoat: 1, clearcoatRoughness: 0.12 }),
    chrome: new THREE.MeshStandardMaterial({ color: '#eceef2', roughness: 0.16, metalness: 1 }),
    metal: new THREE.MeshStandardMaterial({ color: '#8e939b', roughness: 0.45, metalness: 0.9, side: THREE.DoubleSide }),
    fan: new THREE.MeshStandardMaterial({ color: '#1a1d22', roughness: 0.5, metalness: 0.7 }),
    spinner: new THREE.MeshStandardMaterial({ color: '#d9dce1', roughness: 0.25, metalness: 0.8 }),
    prop: new THREE.MeshStandardMaterial({ color: '#20242b', roughness: 0.55, metalness: 0.2 }),
    disc: new THREE.MeshBasicMaterial({ color: '#0e1116', transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide }),
    tyre: new THREE.MeshStandardMaterial({ color: '#16181b', roughness: 0.85 }),
    strut: new THREE.MeshStandardMaterial({ color: '#d4d7dc', roughness: 0.35, metalness: 0.8 }),
    textures: [fuselageTex, finTex],
  };
}

let glowTexture: THREE.Texture | null = null;
function glow(): THREE.Texture {
  if (glowTexture) return glowTexture;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.25, 'rgba(255,255,255,.45)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  glowTexture = new THREE.CanvasTexture(c);
  return glowTexture;
}

// ── Assembly ────────────────────────────────────────────────────────────────────────────────

export function buildAircraft(t: AircraftType, o: BuildOptions): AircraftRig {
  const f: FuselageShape = {
    L: t.lengthM,
    R: t.fuselageM / 2,
    nose: t.class === 'heavy' ? 0.085 : t.engines.kind === 'turboprop' ? 0.07 : 0.095,
    tail: t.engines.kind === 'turboprop' ? 0.72 : 0.7,
  };
  const mats = materials(o, t, f);
  const group = new THREE.Group();
  group.name = t.code;
  const add = (g: THREE.BufferGeometry, m: THREE.Material, mirror = true) => {
    const a = new THREE.Mesh(g, m);
    a.castShadow = true;
    group.add(a);
    if (mirror) {
      const b = new THREE.Mesh(mirrorZ(g), m);
      b.castShadow = true;
      group.add(b);
    }
  };

  add(fuselageGeometry(f), mats.fuselage, false);

  // Wings and winglets.
  const wing = buildWing(t, f);
  add(surfaceGeometry(wing.stations, 0.025, 20, t.winglet === 'none' || t.winglet === 'raked'), mats.wing);
  const up = wingletStations(wing.tip, t, true);
  if (up.length) add(surfaceGeometry(up, 0, 14), mats.fin);
  if (t.winglet === 'scimitar' || t.winglet === 'fence') {
    const down = wingletStations(wing.tip, t, false);
    if (down.length) add(surfaceGeometry(down, 0, 14), mats.fin);
  }

  // Vertical fin.
  const sFin = 0.76;
  const finRoot = fuselageAt(f, sFin);
  const finH = t.heightM * (t.tail === 't-tail' ? 0.5 : 0.49);
  const finRootChord = f.L * (t.engines.kind === 'turboprop' ? 0.16 : 0.14);
  const finTipChord = finRootChord * (t.tail === 't-tail' ? 0.7 : 0.38);
  const finSweep = rad(t.engines.kind === 'turboprop' ? 32 : 40);
  const finRootLE = new THREE.Vector3(f.L / 2 - sFin * f.L, finRoot.cy + finRoot.r * 0.85, 0);
  const finStations: Station[] = [0, 0.33, 0.66, 1].map((e) => ({
    le: finRootLE.clone().add(new THREE.Vector3(-e * finH * Math.tan(finSweep), e * finH, 0)),
    chord: finRootChord + (finTipChord - finRootChord) * e,
    thick: 0.11,
    span: new THREE.Vector3(0, 1, 0),
  }));
  add(surfaceGeometry(finStations, 0, 16), mats.fin, false);

  // Horizontal stabiliser: on the tail cone, or on top of the fin for a T-tail.
  const hSemi = (t.spanM * (t.engines.kind === 'turboprop' ? 0.27 : t.class === 'heavy' ? 0.33 : 0.35)) / 2;
  const hRoot = f.L * (t.engines.kind === 'turboprop' ? 0.075 : 0.095);
  const hSweep = rad(t.engines.kind === 'turboprop' ? 10 : 31);
  const hDihedral = rad(t.tail === 't-tail' ? 0 : 6);
  let hRootLE: THREE.Vector3;
  if (t.tail === 't-tail') {
    const top = finStations[finStations.length - 1];
    hRootLE = top.le.clone().add(new THREE.Vector3(-0.05 * top.chord, 0, 0));
  } else {
    const sH = 0.865;
    const at = fuselageAt(f, sH);
    hRootLE = new THREE.Vector3(f.L / 2 - sH * f.L, at.cy + 0.05 * f.R, 0);
  }
  const hSpan = new THREE.Vector3(0, Math.sin(hDihedral), Math.cos(hDihedral));
  const hStations: Station[] = [0, 0.5, 1].map((e) => ({
    le: hRootLE.clone().add(new THREE.Vector3(-e * hSemi * Math.tan(hSweep), e * hSemi * Math.sin(hDihedral), e * hSemi)),
    chord: hRoot * (1 - 0.62 * e),
    thick: 0.1,
    span: hSpan,
  }));
  add(surfaceGeometry(hStations, 0, 14), mats.wing);

  // Engines.
  const props: THREE.Object3D[] = [];
  const d = t.engines.nacelleM;
  const isProp = t.engines.kind === 'turboprop';
  const len = d * (isProp ? 3.4 : 1.85);
  const placeEngine = (pos: THREE.Vector3, pylon: (side: number) => THREE.Mesh | null) => {
    for (const side of [1, -1]) {
      const n = nacelle(d, len, mats, isProp);
      n.group.position.set(pos.x, pos.y, pos.z * side);
      group.add(n.group);
      if (n.prop) {
        n.prop.userData.spin = side;
        props.push(n.prop);
      }
      const p = pylon(side);
      if (p) group.add(p);
    }
  };
  if (t.engines.mount === 'tail') {
    const x = f.L / 2 - 0.8 * f.L;
    const at = fuselageAt(f, 0.8);
    const z = at.r + d * 0.62;
    placeEngine(new THREE.Vector3(x, at.cy + at.r * 0.35, z), (side) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(len * 0.55, d * 0.16, d * 0.7), mats.engine);
      m.position.set(x, at.cy + at.r * 0.35, side * (at.r + d * 0.12));
      return m;
    });
  } else {
    const etas = t.engines.count === 4 ? [0.38, 0.68] : [isProp ? 0.3 : 0.33];
    for (const eta of etas) {
      const z = eta * wing.semi;
      const c = wing.chord(z);
      const x = isProp ? wing.xLE(z) + 0.1 * len : wing.xLE(z) + 0.2 * len;
      const y = isProp ? wing.y(z) - 0.15 * d : wing.y(z) - 0.62 * d - 0.03 * c;
      placeEngine(new THREE.Vector3(x, y, z), (side) => {
        if (isProp) return null;
        const h = 0.62 * d - 0.5 * d + 0.06 * c;
        const m = new THREE.Mesh(new THREE.BoxGeometry(len * 0.7, h + d * 0.2, d * 0.13), mats.engine);
        m.position.set(x - len * 0.12, y + d * 0.42 + h / 2, side * z);
        return m;
      });
    }
  }

  // Landing gear (shown on the ground and on short final).
  const gear = new THREE.Group();
  const wheelR = Math.max(0.35, f.R * 0.29);
  const ground = -(f.R * 1.03 + f.R * (isProp ? 0.55 : 0.95));
  const leg = (x: number, z: number, top: number, wheels: number) => {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.09 * f.R, 0.09 * f.R, top - ground, 12), mats.strut);
    strut.position.set(x, (top + ground) / 2 + wheelR * 0.6, z);
    gear.add(strut);
    for (let i = 0; i < wheels; i++) {
      for (const dz of [-1, 1]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(wheelR, wheelR, wheelR * 0.7, 20), mats.tyre);
        w.rotation.x = Math.PI / 2;
        w.position.set(x - (i - (wheels - 1) / 2) * wheelR * 2.2, ground + wheelR, z + dz * wheelR * 0.5);
        gear.add(w);
      }
    }
  };
  const noseAt = fuselageAt(f, 0.11);
  leg(f.L / 2 - 0.11 * f.L, 0, noseAt.cy - noseAt.r, 1);
  const mainX = wing.xLE(f.R) - wing.rootChord * 0.62;
  const mainZ = isProp ? f.R * 1.05 : t.spanM * (t.class === 'heavy' ? 0.17 : 0.105);
  for (const side of [1, -1]) leg(mainX, side * mainZ, isProp ? -f.R * 0.6 : wing.y(mainZ) - 0.1, t.class === 'heavy' ? 3 : 1);
  gear.visible = !!o.gearDown;
  group.add(gear);

  // Lights: red port, green starboard, white tail; white wingtip strobes; red beacons.
  const lights: AircraftRig['lights'] = [];
  const lamp = (pos: THREE.Vector3, color: string, kind: 'nav' | 'strobe' | 'beacon', size: number, phase = 0) => {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.12 * f.R, 10, 10), new THREE.MeshBasicMaterial({ color, toneMapped: false }));
    mesh.position.copy(pos);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow(), color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    sprite.position.copy(pos);
    sprite.scale.setScalar(size);
    group.add(mesh, sprite);
    lights.push({ mesh, glow: sprite, kind, phase });
  };
  const tipPos = wing.tip.le.clone().add(new THREE.Vector3(-wing.tip.chord * 0.3, 0, 0.05));
  lamp(tipPos, '#ff2d2d', 'nav', f.R * 1.2);
  lights[lights.length - 1].mesh.position.z *= -1;
  lights[lights.length - 1].glow.position.z *= -1;
  lamp(tipPos, '#2dff6a', 'nav', f.R * 1.2);
  lamp(new THREE.Vector3(-f.L / 2 + 0.1, fuselageAt(f, 0.995).cy, 0), '#ffffff', 'nav', f.R);
  const strobe = tipPos.clone().add(new THREE.Vector3(-wing.tip.chord * 0.4, 0, 0));
  lamp(strobe, '#ffffff', 'strobe', f.R * 1.5, 0);
  lamp(strobe.clone().setZ(-strobe.z), '#ffffff', 'strobe', f.R * 1.5, 0);
  const beaconAt = fuselageAt(f, 0.42);
  lamp(new THREE.Vector3(f.L / 2 - 0.42 * f.L, beaconAt.cy + beaconAt.r * 1.04, 0), '#ff3b30', 'beacon', f.R * 1.6, 0.5);
  lamp(new THREE.Vector3(f.L / 2 - 0.5 * f.L, -beaconAt.r * 1.03, 0), '#ff3b30', 'beacon', f.R * 1.6, 0);

  group.traverse((o3) => {
    if ((o3 as THREE.Mesh).isMesh) (o3 as THREE.Mesh).receiveShadow = true;
  });

  return {
    group,
    lights,
    props,
    gear,
    lengthM: f.L,
    dispose() {
      group.traverse((o3) => {
        const m = o3 as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
      });
      Object.values(mats).forEach((m) => (Array.isArray(m) ? m.forEach((x) => x.dispose()) : (m as THREE.Material).dispose?.()));
    },
  };
}

/** Animate lights and propellers. `t` is seconds. */
export function animateRig(rig: AircraftRig, t: number, dt: number) {
  for (const l of rig.lights) {
    let on = 1;
    if (l.kind === 'strobe') {
      const p = (t % 1.2) / 1.2;
      on = p < 0.04 || (p > 0.12 && p < 0.16) ? 1 : 0;
    } else if (l.kind === 'beacon') {
      const p = ((t + l.phase) % 1.0) / 1.0;
      on = p < 0.12 ? 1 : 0.08;
    }
    l.glow.material.opacity = on;
    l.glow.visible = on > 0.05;
    l.mesh.visible = l.kind === 'nav' || on > 0.5;
  }
  for (const p of rig.props) p.rotation.x += dt * 38 * (p.userData.spin ?? 1);
}
