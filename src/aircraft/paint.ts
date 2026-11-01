// Livery textures, painted on canvases in metres. The fuselage UV runs u = 0 nose → 1 tail and
// v = θ/2π around the body (θ = 0 on top, 90° starboard, 180° belly, 270° port); flipY is off so
// canvas rows follow v directly.
import * as THREE from 'three';
import type { AircraftType } from '@shared/aircraft';
import type { Livery } from '@shared/liveries';
import type { FuselageShape } from './procedural';

const W = 4096;
const H = 1024;

function luminance(hex: string): number {
  const n = parseInt(hex.replace('#', ''), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((x) => {
    const v = x / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

export function paintFuselage(l: Livery, f: FuselageShape, t: AircraftType, airline?: string, reg?: string): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const kx = W / f.L; // px per metre along the body
  const ky = H / (2 * Math.PI * f.R); // px per metre around it
  const X = (s: number) => s * W;
  const V = (deg: number) => (deg / 360) * H;

  g.fillStyle = l.fuselage;
  g.fillRect(0, 0, W, H);

  // Belly, with a soft edge.
  const belly = g.createLinearGradient(0, V(110), 0, V(250));
  belly.addColorStop(0, l.fuselage);
  belly.addColorStop(0.06, l.belly);
  belly.addColorStop(0.94, l.belly);
  belly.addColorStop(1, l.fuselage);
  g.fillStyle = belly;
  g.fillRect(0, V(110), W, V(140));

  if (l.cheatline) {
    g.fillStyle = l.cheatline;
    g.fillRect(X(0.08), V(84), W, V(9));
    g.fillRect(X(0.08), V(267), W, V(9));
  }

  // Passenger windows above the mid-line on both sides.
  const pitch = t.class === 'heavy' ? 0.51 : 0.53;
  const ww = (t.code.startsWith('B78') ? 0.28 : 0.23) * kx;
  const wh = (t.code.startsWith('B78') ? 0.47 : 0.33) * ky;
  g.fillStyle = '#10151d';
  const doorS = [0.115, 0.8];
  const rr = (x: number, y: number, w: number, h: number, r: number) => {
    g.beginPath();
    g.roundRect(x - w / 2, y - h / 2, w, h, r);
    g.fill();
  };
  for (let x = 0.135 * f.L; x < 0.79 * f.L; x += pitch) {
    const s = x / f.L;
    if (doorS.some((d) => Math.abs(s - d) < 0.02)) continue;
    for (const deg of [68, 292]) rr(X(s), V(deg), ww, wh, Math.min(ww, wh) * 0.45);
  }

  // Door outlines.
  g.strokeStyle = 'rgba(20,24,32,.28)';
  g.lineWidth = 3;
  for (const s of [0.115, 0.8]) {
    for (const deg of [76, 284]) {
      g.beginPath();
      g.roundRect(X(s) - 0.45 * kx, V(deg) - 0.95 * ky, 0.9 * kx, 1.9 * ky, 10);
      g.stroke();
    }
  }

  // Cockpit: windscreen across the top seam, side windows on each side.
  g.fillStyle = '#0b0f15';
  const ws = (s0: number, s1: number, d0: number, d1: number, slant: number) => {
    g.beginPath();
    g.moveTo(X(s0), V(d0));
    g.lineTo(X(s1), V(d0 + slant));
    g.lineTo(X(s1), V(d1 - slant));
    g.lineTo(X(s0), V(d1));
    g.closePath();
    g.fill();
  };
  ws(0.03, 0.05, 330, 360, 0);
  ws(0.03, 0.05, 0, 30, 0);
  ws(0.05, 0.066, 34, 62, 4);
  ws(0.05, 0.066, 298, 326, 4);

  // Airline name above the windows, and the registration near the tail. Text is drawn in metres,
  // mirrored per side so it reads correctly from outside.
  const textColor = luminance(l.tail) > 0.8 ? l.tailAccent : l.tail;
  const label = (text: string, s: number, deg: number, heightM: number, weight: number, color: string) => {
    for (const side of [1, -1]) {
      g.save();
      g.translate(X(s), V(side === 1 ? deg : 360 - deg));
      // Rasterise at real pixel size (crisp), stretching x so letters keep their proportions on the body.
      g.scale((side === 1 ? -1 : 1) * (kx / ky), side === 1 ? 1 : -1);
      g.font = `${weight} ${Math.round(heightM * ky)}px "SF Pro Display", "Inter", "Helvetica Neue", Arial, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = color;
      g.fillText(text, 0, 0);
      g.restore();
    }
  };
  if (airline) label(airline.toUpperCase(), 0.34, 44, Math.min(1.7, f.R * 0.68), 800, textColor);
  if (reg) label(reg.toUpperCase(), 0.86, 72, 0.4, 600, '#2a2f38');

  const tex = new THREE.CanvasTexture(c);
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Fin: the tail colour with an accent swoosh. UV u runs around the airfoil (LE at 0.5), v root → tip. */
export function paintFin(l: Livery): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext('2d')!;
  g.fillStyle = l.tail;
  g.fillRect(0, 0, 512, 512);
  // Draw in (chord from LE 0…1, height 0…1) on both faces, mirrored about u = 0.5.
  for (const side of [1, -1]) {
    const P = (cc: number, h: number): [number, number] => [256 + side * cc * 256, h * 512];
    g.fillStyle = l.tailAccent;
    g.beginPath();
    g.moveTo(...P(0, 0.08));
    g.bezierCurveTo(...P(0.45, 0.2), ...P(0.75, 0.5), ...P(1, 0.92));
    g.lineTo(...P(1, 0.6));
    g.bezierCurveTo(...P(0.7, 0.3), ...P(0.35, 0.1), ...P(0, 0));
    g.closePath();
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
