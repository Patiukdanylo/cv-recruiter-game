import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { CLOTH_COLORS, HAIR_COLORS, SKINS, type Avatar } from '@cv/shared';

/**
 * Minimal, slightly funny characters: big round head, dot eyes, chunky body.
 * Each character is 3 meshes (head, standing body, seated body; one body visible) built from merged
 * primitives with vertex colours, so 40+ characters stay cheap to draw. Forward is +z, feet at y = 0.
 */
export type Character = {
  root: THREE.Group;
  head: THREE.Mesh;
  setPose: (pose: 'stand' | 'sit') => void;
  dispose: () => void;
};

/** One material for every character: colours live in the vertices. */
let sharedMat: THREE.MeshStandardMaterial | null = null;
export const characterMaterial = () =>
  (sharedMat ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0, envMapIntensity: 0.6 }));

type Part = { geo: THREE.BufferGeometry; color: string; m: THREE.Matrix4 };

const M = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
  new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(sx, sy, sz),
  );

/** Geometry cache: the same primitives are reused by every character. */
const cache = new Map<string, THREE.BufferGeometry>();
const G = (key: string, make: () => THREE.BufferGeometry) => {
  let g = cache.get(key);
  if (!g) {
    g = make();
    cache.set(key, g);
  }
  return g;
};
const sphere = (r: number, w = 18, h = 12, ts = 0, tl = Math.PI) =>
  G(`s${r}-${w}-${h}-${ts}-${tl}`, () => new THREE.SphereGeometry(r, w, h, 0, Math.PI * 2, ts, tl));
const cyl = (rt: number, rb: number, h: number, seg = 12, open = false, ts = 0, tl = Math.PI * 2) =>
  G(`c${rt}-${rb}-${h}-${seg}-${open}-${ts}-${tl}`, () => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open, ts, tl));
const rbox = (w: number, h: number, d: number, r = 0.04) =>
  G(`b${w}-${h}-${d}-${r}`, () => new RoundedBoxGeometry(w, h, d, 2, r));
const torus = (r: number, t: number, arc = Math.PI * 2) =>
  G(`t${r}-${t}-${arc}`, () => new THREE.TorusGeometry(r, t, 6, 16, arc));

function merge(parts: Part[]): THREE.BufferGeometry {
  const geos = parts.map(({ geo, color, m }) => {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.deleteAttribute('uv');
    g = g.applyMatrix4(m);
    const c = new THREE.Color(color);
    const n = g.getAttribute('position').count;
    const cols = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) cols.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    return g;
  });
  const merged = mergeGeometries(geos, false)!;
  geos.forEach((g) => g.dispose());
  merged.computeBoundingSphere();
  return merged;
}

const LONG_SLEEVES = new Set(['hoodie', 'shirt', 'blazer']);
const HEAD_Y = 1.08;

/** Head, hair, face and head-worn extras, centred on the neck so it can turn. */
function headParts(a: Avatar, opts: { mustache?: boolean }): Part[] {
  const skin = SKINS[a.skin] ?? SKINS[0];
  const hair = HAIR_COLORS[a.hairColor] ?? HAIR_COLORS[0];
  const cloth = CLOTH_COLORS[a.topColor] ?? CLOTH_COLORS[0];
  const p: Part[] = [];
  const y = 0.17; // head centre above the neck pivot
  p.push({ geo: sphere(0.17, 22, 16), color: skin, m: M(0, y, 0, 0, 0, 0, 1, 1.04, 1) });
  // Ears, nose, cheeks
  p.push({ geo: sphere(0.035, 8, 6), color: skin, m: M(-0.168, y, 0, 0, 0, 0, 0.6, 1, 1) });
  p.push({ geo: sphere(0.035, 8, 6), color: skin, m: M(0.168, y, 0, 0, 0, 0, 0.6, 1, 1) });
  p.push({ geo: sphere(0.026, 8, 6), color: skin, m: M(0, y - 0.01, 0.168) });
  p.push({ geo: sphere(0.03, 8, 6), color: '#F29B9B', m: M(-0.095, y - 0.035, 0.14, 0, 0, 0, 1, 0.6, 0.4) });
  p.push({ geo: sphere(0.03, 8, 6), color: '#F29B9B', m: M(0.095, y - 0.035, 0.14, 0, 0, 0, 1, 0.6, 0.4) });

  // Eyes (dots), brows
  const eyeY = y + 0.025;
  const eyeScaleY = a.face === 'surprised' ? 1.35 : a.face === 'focused' ? 0.55 : 1;
  for (const x of [-0.06, 0.06]) {
    p.push({ geo: sphere(0.022, 10, 8), color: '#1B1C1F', m: M(x, eyeY, 0.155, 0, 0, 0, 1, eyeScaleY, 0.6) });
    p.push({ geo: sphere(0.007, 6, 4), color: '#FFFFFF', m: M(x + 0.008, eyeY + 0.008, 0.168) });
    const tilt = a.face === 'focused' ? (x < 0 ? -0.35 : 0.35) : a.face === 'surprised' ? (x < 0 ? 0.25 : -0.25) : 0;
    p.push({ geo: rbox(0.05, 0.012, 0.012, 0.005), color: hair, m: M(x, eyeY + 0.05 + (a.face === 'surprised' ? 0.012 : 0), 0.15, 0, 0, tilt) });
  }
  // Mouth
  const my = y - 0.07;
  if (a.face === 'smile') p.push({ geo: torus(0.04, 0.008, Math.PI), color: '#7A2E2E', m: M(0, my + 0.015, 0.152, 0, 0, Math.PI) });
  if (a.face === 'grin') {
    p.push({ geo: sphere(0.05, 14, 8, Math.PI / 2, Math.PI / 2), color: '#7A2E2E', m: M(0, my + 0.012, 0.135, 0, 0, 0, 1, 0.7, 0.5) });
    p.push({ geo: rbox(0.07, 0.012, 0.01, 0.004), color: '#FFFFFF', m: M(0, my + 0.004, 0.158) });
  }
  if (a.face === 'focused') p.push({ geo: rbox(0.05, 0.01, 0.01, 0.004), color: '#7A2E2E', m: M(0, my, 0.158) });
  if (a.face === 'surprised') p.push({ geo: torus(0.018, 0.007), color: '#7A2E2E', m: M(0, my - 0.005, 0.155) });
  if (opts.mustache) {
    p.push({ geo: sphere(0.04, 10, 6), color: '#3A2A1E', m: M(-0.03, y - 0.04, 0.162, 0, 0, 0.3, 1.1, 0.45, 0.5) });
    p.push({ geo: sphere(0.04, 10, 6), color: '#3A2A1E', m: M(0.03, y - 0.04, 0.162, 0, 0, -0.3, 1.1, 0.45, 0.5) });
  }

  // Hair
  const cap = (tl: number, r = 0.178) => p.push({ geo: sphere(r, 22, 10, 0, tl), color: hair, m: M(0, y + 0.004, -0.004) });
  const shell = (h: number, drop: number) =>
    p.push({ geo: cyl(0.182, 0.19, h, 18, true, Math.PI * 0.62, Math.PI * 0.76), color: hair, m: M(0, y - drop, -0.006) });
  switch (a.hair) {
    case 'buzz':
      cap(0.95, 0.174);
      break;
    case 'short':
      cap(1.2);
      break;
    case 'quiff':
      cap(1.15);
      p.push({ geo: sphere(0.08, 12, 8), color: hair, m: M(0, y + 0.17, 0.08, -0.5, 0, 0, 1.4, 0.7, 1) });
      break;
    case 'bob':
      cap(1.3, 0.185);
      shell(0.2, 0.05);
      break;
    case 'bun':
      cap(1.25);
      p.push({ geo: sphere(0.075, 12, 8), color: hair, m: M(0, y + 0.15, -0.12) });
      break;
    case 'long':
      cap(1.3, 0.185);
      shell(0.36, 0.13);
      break;
    case 'curly':
      for (let i = 0; i < 11; i++) {
        const ang = (i / 11) * Math.PI * 2;
        const ring = i % 2 ? 0.13 : 0.1;
        p.push({ geo: sphere(0.065, 10, 8), color: hair, m: M(Math.cos(ang) * ring, y + 0.12 + (i % 3) * 0.015, Math.sin(ang) * ring - 0.02) });
      }
      p.push({ geo: sphere(0.08, 10, 8), color: hair, m: M(0, y + 0.16, -0.02) });
      break;
    default:
      break;
  }

  // Head-worn extras
  if (a.extra === 'glasses') {
    for (const x of [-0.06, 0.06]) p.push({ geo: torus(0.034, 0.006), color: '#1B1C1F', m: M(x, eyeY, 0.162) });
    p.push({ geo: rbox(0.05, 0.008, 0.008, 0.003), color: '#1B1C1F', m: M(0, eyeY + 0.005, 0.166) });
  }
  if (a.extra === 'sunglasses') {
    for (const x of [-0.062, 0.062]) p.push({ geo: rbox(0.08, 0.05, 0.012, 0.012), color: '#0B0C0F', m: M(x, eyeY, 0.165) });
    p.push({ geo: rbox(0.06, 0.01, 0.01, 0.003), color: '#0B0C0F', m: M(0, eyeY + 0.012, 0.168) });
  }
  if (a.extra === 'cap') {
    p.push({ geo: sphere(0.182, 20, 8, 0, 1.15), color: cloth, m: M(0, y + 0.01, 0) });
    p.push({ geo: rbox(0.2, 0.015, 0.14, 0.006), color: cloth, m: M(0, y + 0.085, 0.17, 0.12, 0, 0) });
  }
  if (a.extra === 'headphones') {
    p.push({ geo: torus(0.19, 0.016, Math.PI), color: '#1B1C1F', m: M(0, y + 0.005, 0) });
    for (const x of [-0.18, 0.18]) p.push({ geo: cyl(0.05, 0.05, 0.05, 14), color: '#2D5BFF', m: M(x, y, 0, 0, 0, Math.PI / 2) });
  }
  return p;
}

/** Torso, arms and legs for one pose. Shorts show skin below the knee; t-shirts show forearms. */
function bodyParts(a: Avatar, pose: 'stand' | 'sit'): Part[] {
  const skin = SKINS[a.skin] ?? SKINS[0];
  const top = CLOTH_COLORS[a.topColor] ?? CLOTH_COLORS[0];
  const bottom = CLOTH_COLORS[a.bottomColor] ?? CLOTH_COLORS[0];
  const shoe = '#2A2B2E';
  const p: Part[] = [];
  // Torso + neck
  p.push({ geo: rbox(0.36, 0.42, 0.24, 0.09), color: top, m: M(0, 0.72, 0) });
  p.push({ geo: cyl(0.055, 0.06, 0.08, 10), color: skin, m: M(0, 0.95, 0) });
  // Clothing details on the torso front
  if (a.top === 'shirt' || a.top === 'polo') {
    p.push({ geo: rbox(0.07, 0.05, 0.02, 0.01), color: a.top === 'shirt' ? '#FFFFFF' : top, m: M(-0.045, 0.9, 0.12, 0, 0, -0.5) });
    p.push({ geo: rbox(0.07, 0.05, 0.02, 0.01), color: a.top === 'shirt' ? '#FFFFFF' : top, m: M(0.045, 0.9, 0.12, 0, 0, 0.5) });
    if (a.top === 'shirt') for (let k = 0; k < 3; k++) p.push({ geo: sphere(0.008, 6, 4), color: '#D8D8D8', m: M(0, 0.84 - k * 0.09, 0.122) });
  }
  if (a.top === 'blazer') {
    p.push({ geo: rbox(0.1, 0.36, 0.02, 0.01), color: '#FFFFFF', m: M(0, 0.75, 0.115) });
    p.push({ geo: rbox(0.05, 0.22, 0.02, 0.01), color: top, m: M(-0.07, 0.82, 0.125, 0, 0, -0.25) });
    p.push({ geo: rbox(0.05, 0.22, 0.02, 0.01), color: top, m: M(0.07, 0.82, 0.125, 0, 0, 0.25) });
    p.push({ geo: sphere(0.012, 6, 4), color: '#1B1C1F', m: M(0.03, 0.62, 0.124) });
  }
  if (a.top === 'hoodie') {
    p.push({ geo: torus(0.09, 0.04, Math.PI * 1.3), color: top, m: M(0, 0.93, -0.06, Math.PI / 2 - 0.2, 0, Math.PI * 0.85) });
    p.push({ geo: rbox(0.22, 0.09, 0.02, 0.02), color: top, m: M(0, 0.6, 0.12) });
    for (const x of [-0.04, 0.04]) p.push({ geo: cyl(0.005, 0.005, 0.12, 4), color: '#FFFFFF', m: M(x, 0.84, 0.125) });
  }
  if (a.extra === 'tie') {
    p.push({ geo: rbox(0.05, 0.05, 0.02, 0.01), color: '#C2442D', m: M(0, 0.9, 0.125) });
    p.push({ geo: rbox(0.06, 0.26, 0.015, 0.01), color: '#C2442D', m: M(0, 0.75, 0.125) });
  }

  // Arms: shoulder at (±0.22, 0.88). Standing: hanging; seated: forward onto the table.
  const long = LONG_SLEEVES.has(a.top);
  for (const side of [-1, 1]) {
    const x = side * 0.215;
    if (pose === 'stand') {
      const rz = side * 0.12;
      p.push({ geo: sphere(0.065, 10, 8), color: top, m: M(x, 0.87, 0) });
      p.push({ geo: cyl(0.055, 0.05, 0.36, 10), color: long ? top : skin, m: M(x + side * 0.02, 0.7, 0, 0, 0, rz) });
      if (!long) p.push({ geo: cyl(0.064, 0.062, 0.12, 10), color: top, m: M(x + side * 0.004, 0.8, 0, 0, 0, rz) });
      p.push({ geo: sphere(0.05, 10, 8), color: skin, m: M(x + side * 0.04, 0.5, 0) });
    } else {
      // Upper arm down-forward, forearm forward onto the table (hands at z ≈ 0.42, y ≈ 0.78).
      p.push({ geo: sphere(0.065, 10, 8), color: top, m: M(x, 0.87, 0) });
      p.push({ geo: cyl(0.055, 0.052, 0.26, 10), color: long ? top : skin, m: M(x, 0.77, 0.07, 0.55, 0, 0) });
      if (!long) p.push({ geo: cyl(0.064, 0.062, 0.12, 10), color: top, m: M(x, 0.83, 0.025, 0.55, 0, 0) });
      p.push({ geo: cyl(0.05, 0.048, 0.28, 10), color: long ? top : skin, m: M(x * 0.82, 0.73, 0.27, Math.PI / 2 - 0.25, 0, -side * 0.15) });
      p.push({ geo: sphere(0.05, 10, 8), color: skin, m: M(x * 0.72, 0.77, 0.42) });
    }
  }

  // Legs. Shorts: cloth above the knee only.
  const shorts = a.bottom === 'shorts';
  p.push({ geo: rbox(0.34, 0.12, 0.22, 0.05), color: bottom, m: M(0, 0.52, 0) });
  for (const side of [-1, 1]) {
    const x = side * 0.09;
    if (pose === 'stand') {
      p.push({ geo: cyl(0.075, 0.07, 0.22, 10), color: bottom, m: M(x, 0.4, 0) });
      p.push({ geo: cyl(0.068, 0.062, 0.26, 10), color: shorts ? skin : bottom, m: M(x, 0.17, 0) });
      p.push({ geo: rbox(0.11, 0.07, 0.18, 0.03), color: shoe, m: M(x, 0.035, 0.03) });
    } else {
      // Thighs forward on the seat, shins down.
      p.push({ geo: cyl(0.075, 0.07, 0.36, 10), color: bottom, m: M(x, 0.5, 0.17, Math.PI / 2, 0, 0) });
      if (shorts) p.push({ geo: cyl(0.069, 0.069, 0.12, 10), color: skin, m: M(x, 0.5, 0.31, Math.PI / 2, 0, 0) });
      p.push({ geo: cyl(0.068, 0.062, 0.44, 10), color: shorts ? skin : bottom, m: M(x, 0.26, 0.36) });
      p.push({ geo: rbox(0.11, 0.07, 0.18, 0.03), color: shoe, m: M(x, 0.035, 0.4) });
    }
  }
  return p;
}

export function buildCharacter(a: Avatar, opts: { mustache?: boolean; shadows?: boolean } = {}): Character {
  const mat = characterMaterial();
  const root = new THREE.Group();
  const head = new THREE.Mesh(merge(headParts(a, opts)), mat);
  head.position.y = HEAD_Y - 0.17 + 0.0;
  const stand = new THREE.Mesh(merge(bodyParts(a, 'stand')), mat);
  const sit = new THREE.Mesh(merge(bodyParts(a, 'sit')), mat);
  sit.visible = false;
  for (const m of [head, stand, sit]) m.castShadow = !!opts.shadows;
  root.add(stand, sit, head);
  return {
    root,
    head,
    setPose: (pose) => {
      stand.visible = pose === 'stand';
      sit.visible = pose === 'sit';
    },
    dispose: () => {
      head.geometry.dispose();
      stand.geometry.dispose();
      sit.geometry.dispose();
    },
  };
}

/** A stable key for an avatar, to rebuild a character only when it really changed. */
export const avatarKey = (a: Avatar) =>
  [a.skin, a.hair, a.hairColor, a.top, a.topColor, a.bottom, a.bottomColor, a.extra, a.face].join('.');
