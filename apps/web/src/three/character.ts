import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CLOTH_COLORS, HAIR_COLORS, SKINS, type Avatar } from '@cv/shared';

/**
 * Low-poly, flat-shaded people with real proportions (about 1.78 m, long legs, slim limbs) and a plain face:
 * no eyes or mouth, only a nose and ears, like faceted clay figures.
 * Each person is a few merged meshes with vertex colours (head + one body per pose: stand, sit, two walk
 * frames), so 40+ people stay cheap. Forward is +z, feet at y = 0.
 */
export type Pose = 'stand' | 'sit' | 'walk';
export type Character = {
  root: THREE.Group;
  head: THREE.Mesh;
  setPose: (pose: Pose) => void;
  /** Walking: which stride frame to show (call with a running phase in radians). */
  stride: (phase: number) => void;
  dispose: () => void;
};

/** Neck pivot height per pose (the head turns around it). */
export const NECK_Y = { stand: 1.5, sit: 1.1 } as const;
/** Eye height of a seated person, for the first-person camera. */
export const SEATED_EYE_Y = NECK_Y.sit + 0.15;

let sharedMat: THREE.MeshStandardMaterial | null = null;
/** One material for every person: colours live in the vertices, flat shading gives the faceted look. */
export const characterMaterial = () =>
  (sharedMat ??= new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: 0.86,
    metalness: 0,
    envMapIntensity: 0.55,
  }));

type Part = { geo: THREE.BufferGeometry; color: string; m: THREE.Matrix4 };
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

const M = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
  new THREE.Matrix4().compose(
    V(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    V(sx, sy, sz),
  );

const cache = new Map<string, THREE.BufferGeometry>();
const G = (key: string, make: () => THREE.BufferGeometry) => {
  let g = cache.get(key);
  if (!g) {
    g = make();
    cache.set(key, g);
  }
  return g;
};
const ico = (r: number, detail = 0) => G(`i${r}-${detail}`, () => new THREE.IcosahedronGeometry(r, detail));
const box = (w: number, h: number, d: number) => G(`b${w}-${h}-${d}`, () => new THREE.BoxGeometry(w, h, d));
/** Unit-height tapered cylinder (scaled along y to the limb length). */
const tube = (rBottom: number, rTop: number, seg = 7) =>
  G(`t${rBottom}-${rTop}-${seg}`, () => new THREE.CylinderGeometry(rTop, rBottom, 1, seg, 1));
const cap = (r: number, theta: number, w = 9, h = 5) =>
  G(`c${r}-${theta}-${w}-${h}`, () => new THREE.SphereGeometry(r, w, h, 0, Math.PI * 2, 0, theta));
const shell = (r: number, h: number, arc: number) =>
  G(`s${r}-${h}-${arc}`, () => new THREE.CylinderGeometry(r, r * 1.04, h, 9, 1, true, Math.PI - arc / 2, arc));
const ring = (r: number, t: number, arc: number) => G(`r${r}-${t}-${arc}`, () => new THREE.TorusGeometry(r, t, 4, 8, arc));

const UP = V(0, 1, 0);
/** A limb from a to b: radius ra at a, rb at b. */
function limb(a: THREE.Vector3, b: THREE.Vector3, ra: number, rb: number, color: string, seg = 7): Part {
  const d = b.clone().sub(a);
  const len = d.length();
  const q = new THREE.Quaternion().setFromUnitVectors(UP, d.normalize());
  return { geo: tube(ra, rb, seg), color, m: new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, V(1, len, 1)) };
}
/** A point part way from a to b. */
const along = (a: THREE.Vector3, b: THREE.Vector3, k: number) => a.clone().lerp(b, k);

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
  merged.computeVertexNormals();
  merged.computeBoundingSphere();
  return merged;
}

const shade = (hex: string, k: number) => `#${new THREE.Color(hex).multiplyScalar(k).getHexString()}`;

export type Look = {
  skin: string;
  hair: string;
  top: string;
  bottom: string;
  /** The boss: grey temples, a red tie, a slightly bigger build. */
  boss?: boolean;
};

/** Head, hair and head-worn extras, around the neck pivot (y = 0), so it can turn and nod. */
function headParts(a: Avatar, c: Look): Part[] {
  const p: Part[] = [];
  const hc = V(0, 0.135, 0.005); // head centre
  p.push({ geo: ico(0.115, 1), color: c.skin, m: M(hc.x, hc.y, hc.z, 0, 0, 0, 0.9, 1.1, 0.98) });
  // Jaw: a slightly narrower block under the skull so the head isn't a ball.
  p.push({ geo: ico(0.085, 0), color: c.skin, m: M(0, hc.y - 0.06, 0.025, 0, 0, 0, 1, 0.8, 1) });
  // Nose (a small wedge) and ears.
  p.push({ geo: G('nose', () => new THREE.ConeGeometry(0.018, 0.045, 4)), color: c.skin, m: M(0, hc.y - 0.005, 0.112, -1.25, Math.PI / 4, 0) });
  for (const x of [-1, 1]) p.push({ geo: box(0.02, 0.05, 0.035), color: shade(c.skin, 0.94), m: M(x * 0.103, hc.y - 0.005, -0.005) });

  const hairCap = (theta: number, r = 0.124, tilt = -0.32) =>
    p.push({ geo: cap(r, theta), color: c.hair, m: M(0, hc.y + 0.012, hc.z - 0.008, tilt, 0, 0, 0.94, 1.06, 1) });
  const back = (h: number, drop: number, r = 0.118) =>
    p.push({ geo: shell(r, h, Math.PI * 1.25), color: c.hair, m: M(0, hc.y - drop, hc.z - 0.012, 0, 0, 0, 0.96, 1, 1) });
  switch (a.hair) {
    case 'buzz':
      hairCap(1.15, 0.119);
      break;
    case 'short':
      hairCap(1.35);
      break;
    case 'quiff':
      hairCap(1.3);
      p.push({ geo: ico(0.06, 0), color: c.hair, m: M(0, hc.y + 0.11, hc.z + 0.06, -0.4, 0, 0, 1.35, 0.7, 1.1) });
      break;
    case 'bob':
      hairCap(1.55, 0.128, -0.2);
      back(0.17, 0.04, 0.124);
      break;
    case 'bun':
      hairCap(1.4, 0.126, -0.25);
      p.push({ geo: ico(0.055, 0), color: c.hair, m: M(0, hc.y + 0.1, hc.z - 0.1) });
      break;
    case 'long':
      hairCap(1.55, 0.128, -0.2);
      back(0.34, 0.12, 0.122);
      break;
    case 'curly':
      hairCap(1.3, 0.122);
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2;
        const rr = i % 2 ? 0.085 : 0.06;
        p.push({ geo: ico(0.048, 0), color: c.hair, m: M(Math.cos(ang) * rr, hc.y + 0.085 + (i % 3) * 0.012, hc.z + Math.sin(ang) * rr - 0.02, i, i * 0.7, 0) });
      }
      break;
    default:
      break;
  }
  if (c.boss) for (const x of [-1, 1]) p.push({ geo: box(0.012, 0.05, 0.05), color: '#B9BCC2', m: M(x * 0.106, hc.y + 0.03, -0.02) });

  const ey = hc.y + 0.02;
  if (a.extra === 'glasses') {
    for (const x of [-0.042, 0.042]) p.push({ geo: ring(0.024, 0.004, Math.PI * 2), color: '#1B1C1F', m: M(x, ey, 0.112, 0, 0, Math.PI / 8) });
    p.push({ geo: box(0.03, 0.006, 0.006), color: '#1B1C1F', m: M(0, ey + 0.004, 0.114) });
    for (const x of [-1, 1]) p.push({ geo: box(0.005, 0.006, 0.1), color: '#1B1C1F', m: M(x * 0.1, ey, 0.065) });
  }
  if (a.extra === 'sunglasses') {
    p.push({ geo: box(0.17, 0.042, 0.012), color: '#0B0C0F', m: M(0, ey, 0.11) });
    for (const x of [-1, 1]) p.push({ geo: box(0.005, 0.008, 0.1), color: '#0B0C0F', m: M(x * 0.1, ey + 0.01, 0.065) });
  }
  if (a.extra === 'cap') {
    p.push({ geo: cap(0.128, 1.25), color: c.top, m: M(0, hc.y + 0.018, hc.z - 0.004, -0.15, 0, 0, 0.95, 1, 1) });
    p.push({ geo: box(0.17, 0.012, 0.11), color: shade(c.top, 0.8), m: M(0, hc.y + 0.065, hc.z + 0.135, 0.18, 0, 0) });
  }
  if (a.extra === 'headphones') {
    p.push({ geo: ring(0.128, 0.011, Math.PI), color: '#1B1C1F', m: M(0, hc.y + 0.005, 0) });
    for (const x of [-1, 1]) p.push({ geo: box(0.035, 0.07, 0.06), color: '#2D5BFF', m: M(x * 0.118, hc.y - 0.005, 0) });
  }
  return p;
}

type BodyPose = 'stand' | 'sit' | 'walkA' | 'walkB';
type Joints = {
  hip: number; // pelvis centre height
  shoulderY: number;
  neckY: number;
  lean: number; // torso tilt forward (rad)
  legs: [THREE.Vector3, THREE.Vector3, THREE.Vector3][]; // hip, knee, ankle per side
  arms: [THREE.Vector3, THREE.Vector3, THREE.Vector3][]; // shoulder, elbow, wrist per side
  feet: THREE.Vector3[];
};

const LONG_SLEEVES = new Set(['hoodie', 'shirt', 'blazer']);

function joints(pose: BodyPose): Joints {
  if (pose === 'sit') {
    // On a chair (seat top 0.47), hands on a laptop keyboard about half a metre in front.
    return {
      hip: 0.53,
      shoulderY: 1.0,
      neckY: NECK_Y.sit,
      lean: 0.1,
      legs: [-1, 1].map((s) => [V(s * 0.09, 0.53, 0.02), V(s * 0.1, 0.53, 0.45), V(s * 0.1, 0.1, 0.48)]) as Joints['legs'],
      arms: [-1, 1].map((s) => [V(s * 0.185, 0.99, 0.04), V(s * 0.22, 0.8, 0.2), V(s * 0.12, 0.79, 0.44)]) as Joints['arms'],
      feet: [-1, 1].map((s) => V(s * 0.1, 0.04, 0.53)),
    };
  }
  const swing = pose === 'walkA' ? 1 : pose === 'walkB' ? -1 : 0;
  return {
    hip: 0.95,
    shoulderY: 1.42,
    neckY: NECK_Y.stand,
    lean: swing ? 0.04 : 0,
    legs: [-1, 1].map((s) => {
      const k = swing * s * 0.22; // forward offset of the foot
      return [V(s * 0.09, 0.95, 0), V(s * 0.095, 0.52, k * 0.55 + Math.abs(k) * 0.12), V(s * 0.095, 0.09, k)];
    }) as Joints['legs'],
    arms: [-1, 1].map((s) => {
      const k = -swing * s * 0.16;
      return [V(s * 0.19, 1.41, 0), V(s * 0.225, 1.13, k * 0.5 - 0.01), V(s * 0.235, 0.86, k + 0.04)];
    }) as Joints['arms'],
    feet: [-1, 1].map((s) => V(s * 0.095, 0.04, swing * s * 0.22 + 0.04)),
  };
}

/** Torso, arms, legs, shoes for one pose. Shorts show the knees, t-shirts and polos show the forearms. */
function bodyParts(a: Avatar, c: Look, pose: BodyPose): Part[] {
  const J = joints(pose);
  const p: Part[] = [];
  const long = LONG_SLEEVES.has(a.top);
  const darkTop = shade(c.top, 0.82);
  const w = c.boss ? 1.08 : 1;

  // Pelvis and torso (tapered: wider at the shoulders), tilted a little when seated.
  const waistY = J.hip + 0.07;
  p.push({ geo: tube(0.155 * w, 0.15 * w, 8), color: c.bottom, m: M(0, J.hip + 0.02, 0, 0, 0, 0, 1, 0.14, 0.7) });
  const torsoLen = J.shoulderY + 0.01 - waistY;
  const lz = Math.sin(J.lean) * torsoLen; // how far the chest moved forward
  p.push({ geo: tube(0.155 * w, 0.2 * w, 8), color: c.top, m: M(0, waistY + torsoLen / 2, lz / 2, J.lean, 0, 0, 1, torsoLen, 0.62) });
  // Shoulders (rounded) and neck
  for (const s of [-1, 1]) p.push({ geo: ico(0.062, 0), color: c.top, m: M(s * 0.17 * w, J.shoulderY - 0.01, lz) });
  p.push(limb(V(0, J.shoulderY, lz), V(0, J.neckY + 0.03, lz + 0.01), 0.048, 0.042, c.skin, 6));
  const front = lz + 0.115; // chest surface

  // Clothing details
  if (a.top === 'hoodie') {
    p.push({ geo: ring(0.085, 0.035, Math.PI * 1.2), color: c.top, m: M(0, J.shoulderY + 0.02, lz - 0.03, Math.PI / 2 - 0.25, 0, Math.PI * 0.9) });
    p.push({ geo: box(0.2, 0.09, 0.02), color: darkTop, m: M(0, waistY + 0.08, front - 0.01 - lz * 0.7, J.lean, 0, 0) });
    for (const s of [-1, 1]) p.push({ geo: box(0.008, 0.13, 0.008), color: '#F2F1EE', m: M(s * 0.035, J.shoulderY - 0.1, front + 0.005) });
  }
  if (a.top === 'shirt' || a.top === 'polo') {
    const collar = a.top === 'shirt' ? shade(c.top, 1.12) : c.top;
    for (const s of [-1, 1]) p.push({ geo: box(0.06, 0.035, 0.015), color: collar, m: M(s * 0.035, J.shoulderY + 0.005, front - 0.02, 0, 0, s * -0.5) });
    const len = a.top === 'shirt' ? 0.4 : 0.12;
    p.push({ geo: box(0.012, len, 0.006), color: shade(c.top, 0.88), m: M(0, J.shoulderY - len / 2 - 0.02, front - 0.002 - lz * 0.3, J.lean, 0, 0) });
  }
  if (a.top === 'blazer') {
    p.push({ geo: box(0.09, 0.2, 0.01), color: '#F4F3F0', m: M(0, J.shoulderY - 0.1, front + 0.002, J.lean, 0, 0) });
    for (const s of [-1, 1]) p.push({ geo: box(0.04, 0.24, 0.012), color: darkTop, m: M(s * 0.055, J.shoulderY - 0.12, front + 0.006, J.lean, 0, s * 0.22) });
    p.push({ geo: box(0.02, 0.02, 0.01), color: '#1B1C1F', m: M(0, waistY + 0.12, front + 0.004 - lz * 0.6) });
  }
  if (a.extra === 'tie' || c.boss) {
    const tie = c.boss ? '#8C1D18' : '#C2442D';
    p.push({ geo: box(0.035, 0.03, 0.012), color: tie, m: M(0, J.shoulderY - 0.02, front + 0.01) });
    p.push({ geo: box(0.04, 0.24, 0.01), color: tie, m: M(0, J.shoulderY - 0.15, front + 0.012 - lz * 0.15, J.lean, 0, 0) });
  }

  // Arms: shoulder → elbow → wrist, with joints so the faceted tubes meet.
  for (const [sh, el, wr] of J.arms) {
    p.push(limb(sh, el, 0.05 * w, 0.042 * w, long ? c.top : c.skin));
    if (!long) p.push(limb(sh, along(sh, el, 0.45), 0.058 * w, 0.054 * w, c.top));
    p.push({ geo: ico(0.044 * w, 0), color: long ? c.top : c.skin, m: M(el.x, el.y, el.z) });
    p.push(limb(el, wr, 0.042 * w, 0.034 * w, long ? c.top : c.skin));
    if (a.top === 'hoodie') p.push(limb(along(el, wr, 0.82), wr, 0.04, 0.038, darkTop));
    const hand = along(el, wr, 1.18);
    p.push({ geo: ico(0.042, 0), color: c.skin, m: M(hand.x, hand.y, hand.z, 0, 0, 0, 0.8, 1.15, 0.85) });
  }

  // Legs: hip → knee → ankle. Shorts stop just above the knee; joggers get cuffs.
  const shorts = a.bottom === 'shorts';
  const baggy = a.bottom === 'joggers' ? 1.08 : 1;
  for (const [hip, knee, ankle] of J.legs) {
    p.push(limb(hip, knee, 0.078 * baggy * w, 0.058 * baggy * w, c.bottom));
    p.push({ geo: ico(0.056, 0), color: shorts ? c.skin : c.bottom, m: M(knee.x, knee.y, knee.z) });
    if (shorts) {
      p.push(limb(along(hip, knee, 0.75), knee, 0.05, 0.05, c.skin));
      p.push(limb(knee, ankle, 0.05, 0.036, c.skin));
    } else {
      p.push(limb(knee, ankle, 0.056 * baggy, 0.045 * baggy, c.bottom));
      if (a.bottom === 'joggers') p.push(limb(along(knee, ankle, 0.88), ankle, 0.044, 0.042, shade(c.bottom, 0.8)));
    }
  }
  // Shoes: sneakers (white sole) with casual bottoms, dark leather with smart ones.
  const smart = a.bottom === 'trousers' || a.bottom === 'chinos' || !!c.boss;
  for (const f of J.feet) {
    p.push({ geo: box(0.095, 0.07, 0.24), color: smart ? '#24201D' : shade(c.top, 0.5), m: M(f.x, f.y + 0.012, f.z) });
    p.push({ geo: box(0.1, 0.022, 0.25), color: smart ? '#141210' : '#F4F3F0', m: M(f.x, 0.011, f.z) });
  }
  return p;
}

export function lookOf(a: Avatar, boss = false): Look {
  return {
    skin: SKINS[a.skin] ?? SKINS[0],
    hair: HAIR_COLORS[a.hairColor] ?? HAIR_COLORS[0],
    top: CLOTH_COLORS[a.topColor] ?? CLOTH_COLORS[0],
    bottom: CLOTH_COLORS[a.bottomColor] ?? CLOTH_COLORS[0],
    boss,
  };
}

export function buildCharacter(a: Avatar, opts: { boss?: boolean; shadows?: boolean } = {}): Character {
  const mat = characterMaterial();
  const look = lookOf(a, opts.boss);
  const root = new THREE.Group();
  const head = new THREE.Mesh(merge(headParts(a, look)), mat);
  const bodies: Record<BodyPose, THREE.Mesh> = {
    stand: new THREE.Mesh(merge(bodyParts(a, look, 'stand')), mat),
    sit: new THREE.Mesh(merge(bodyParts(a, look, 'sit')), mat),
    walkA: new THREE.Mesh(merge(bodyParts(a, look, 'walkA')), mat),
    walkB: new THREE.Mesh(merge(bodyParts(a, look, 'walkB')), mat),
  };
  for (const m of [head, ...Object.values(bodies)]) {
    m.castShadow = !!opts.shadows;
    m.visible = false;
    root.add(m);
  }
  head.visible = true;
  let pose: Pose = 'stand';
  let frame: BodyPose = 'stand';
  const show = () => {
    const key: BodyPose = pose === 'sit' ? 'sit' : pose === 'walk' ? frame : 'stand';
    for (const [k, m] of Object.entries(bodies)) m.visible = k === key;
  };
  const setPose = (next: Pose) => {
    pose = next;
    // Seated, the torso leans forward a little, so the neck moves forward too.
    head.position.set(0, next === 'sit' ? NECK_Y.sit : NECK_Y.stand, next === 'sit' ? 0.06 : 0);
    if (next === 'walk' && frame === 'stand') frame = 'walkA';
    show();
  };
  setPose('stand');
  return {
    root,
    head,
    setPose,
    stride: (phase) => {
      if (pose !== 'walk') return;
      // Four beats per cycle: A, stand, B, stand.
      const k = ((Math.floor(phase / (Math.PI / 2)) % 4) + 4) % 4;
      const next: BodyPose = k === 0 ? 'walkA' : k === 2 ? 'walkB' : 'stand';
      if (next !== frame) {
        frame = next;
        show();
      }
    },
    dispose: () => {
      head.geometry.dispose();
      Object.values(bodies).forEach((m) => m.geometry.dispose());
    },
  };
}

/** A stable key for an avatar, to rebuild a person only when the look really changed. */
export const avatarKey = (a: Avatar) =>
  [a.skin, a.hair, a.hairColor, a.top, a.topColor, a.bottom, a.bottomColor, a.extra].join('.');
