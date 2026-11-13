import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Avatar, Seat, Table } from '@cv/shared';
import { avatarKey, buildCharacter, characterMaterial, SEATED_EYE_Y, type Character } from './character';
import type { Quality } from './quality';
import { ROOM, STAGE } from './room';

/** Desks per row, metres between desks, between rows, and where the front row stands. */
const COLS = 8;
const DX = 1.3;
const ROW_DZ = 2.05;
const FRONT_Z = -5.9;
const DESK_Y = 0.75;
const DESK_D = 0.8;
/** The chair sits this far behind the desk centre (towards +z, the back of the room). */
const CHAIR_DZ = 0.78;
const AISLE_X = COLS * DX * 0.5 + 1.2;
const WALK_SPEED = 1.8;
const MAX_WALK_S = 5;
const pathLength = (from: THREE.Vector3, path: THREE.Vector3[]) =>
  path.reduce((sum, pt, i) => sum + pt.distanceTo(i ? path[i - 1]! : from), 0);
/** Seats fill each row from the middle out, so a small class sits together in front. */
const COL_ORDER = [3, 4, 2, 5, 1, 6, 0, 7];

/** Laptop screen (16:10) and the phone player's tablet (portrait), in metres. */
export const LAPTOP = { w: 0.32, h: 0.2, tilt: -0.36 } as const;
export const TABLET = { w: 0.17, h: 0.27 } as const;

const BOSS_AVATAR: Avatar = {
  skin: 1,
  hair: 'short',
  hairColor: 5,
  top: 'blazer',
  topColor: 1,
  bottom: 'trousers',
  bottomColor: 1,
  extra: 'none',
  face: 'focused',
};

export function rowsLayout(maxSeat: number) {
  const rows = Math.max(5, Math.ceil((maxSeat + 1) / COLS));
  const place = (seat: number) => {
    const row = Math.floor(seat / COLS);
    const col = COL_ORDER[seat % COLS]!;
    return { row, col, x: (col - (COLS - 1) / 2) * DX, z: FRONT_Z + row * ROW_DZ };
  };
  return { rows, cap: rows * COLS, place };
}
type Layout = ReturnType<typeof rowsLayout>;

type Person = {
  seat: number;
  name: string;
  key: string;
  ch: Character;
  label: THREE.Sprite;
  seated: boolean;
  path: THREE.Vector3[];
  rest: { pos: THREE.Vector3; ry: number; pose: 'stand' | 'sit' };
  walkT: number;
  /** m/s for the current walk: long walks go faster so nobody is on the way for more than ~5 s. */
  speed: number;
};

export type Device = 'laptop' | 'tablet';
/** Where a seated player's quiz screen is: centre + orientation (+z faces the player) and size. */
export type ScreenSpot = { matrix: THREE.Matrix4; w: number; h: number };

/**
 * Everything that depends on who is in the room: rows of bench desks with chairs and laptops (each laptop
 * screen coloured by its player's state: idle / thinking / answered), the people and their name tags, the
 * neighbour screens you can peek at, your own tablet on a phone, the boss and the podium.
 */
export function createTable(scene: THREE.Scene, q: Quality, adopt: (o: THREE.Object3D) => void) {
  const root = new THREE.Group();
  scene.add(root);
  const fixed = new THREE.Group(); // rebuilt when the number of rows changes
  root.add(fixed);
  const people = new Map<number, Person>();
  const textures: THREE.Texture[] = [];
  let layout: Layout = rowsLayout(0);
  let seats: Seat[] = [];
  let mine: { seat: number | null; avatar?: Avatar; wardrobe: boolean } = { seat: null, wardrobe: false };
  let first = true;
  let device: Device = 'laptop';

  const M = (color: string, roughness = 0.6, metalness = 0) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, envMapIntensity: 0.7 });
  const shadow = <T extends THREE.Mesh>(m: T, cast = true) => {
    m.castShadow = q.shadows && cast;
    m.receiveShadow = q.shadows;
    return m;
  };
  const local = (x: number, y: number, z: number, rx = 0, ry = 0) =>
    new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, 0)), new THREE.Vector3(1, 1, 1));

  let screens: THREE.InstancedMesh | null = null;
  const screenColors = {
    idle: new THREE.Color('#2A3F7A'),
    thinking: new THREE.Color('#E9A23B'),
    answered: new THREE.Color('#3FD08C'),
    empty: new THREE.Color('#15171C'),
  };

  /** Laptop base on the desk of a seat (the screen faces +z, towards the chair). */
  const laptopBase = (seat: number) => {
    const p = layout.place(seat);
    return new THREE.Matrix4().makeTranslation(p.x, DESK_Y + 0.007, p.z + 0.12);
  };
  const lidMatrix = (seat: number) =>
    laptopBase(seat).multiply(local(0, 0.007, -0.12, LAPTOP.tilt)).multiply(local(0, LAPTOP.h / 2 + 0.012, 0));
  /** Centre of a laptop's screen, +z out of the screen. */
  const screenMatrix = (seat: number) => lidMatrix(seat).multiply(local(0, 0, 0.0056));

  const sharedMats: THREE.Material[] = [];
  const buildFixed = () => {
    fixed.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
    });
    sharedMats.forEach((m) => m.dispose());
    sharedMats.length = 0;
    fixed.clear();
    const { rows, cap } = layout;
    const rowW = COLS * DX + 0.3;

    const mat = (color: string, roughness = 0.6, metalness = 0) => {
      const m = M(color, roughness, metalness);
      sharedMats.push(m);
      return m;
    };
    const top = mat('#F4F3F0', 0.3);
    const metal = mat('#2A2B2E', 0.4, 0.5);
    const felt = mat('#4A5A73', 0.95);
    const fabric = mat('#3B414A', 0.92);
    const chrome = mat('#9EA3A9', 0.3, 0.85);
    const alu = mat('#C9CBCF', 0.3, 0.75);
    const keysMat = mat('#1F2125', 0.7);
    const mk = (geo: THREE.BufferGeometry, m: THREE.Material, n: number) => {
      const im = shadow(new THREE.InstancedMesh(geo, m, n));
      fixed.add(im);
      return im;
    };
    // Bench desks: one long top per row, legs, a felt modesty panel along the front edge.
    const tops = mk(new RoundedBoxGeometry(rowW, 0.04, DESK_D, 2, 0.015), top, rows);
    const panels = mk(new RoundedBoxGeometry(rowW, 0.36, 0.03, 2, 0.012), felt, rows);
    const legsPerRow = COLS / 2 + 1;
    const legs = mk(new THREE.BoxGeometry(0.05, DESK_Y - 0.02, DESK_D - 0.1), metal, rows * legsPerRow);
    for (let r = 0; r < rows; r++) {
      const z = FRONT_Z + r * ROW_DZ;
      tops.setMatrixAt(r, local(0, DESK_Y - 0.02, z));
      panels.setMatrixAt(r, local(0, DESK_Y - 0.24, z - DESK_D / 2 + 0.04));
      for (let k = 0; k < legsPerRow; k++)
        legs.setMatrixAt(r * legsPerRow + k, local(-rowW / 2 + 0.1 + (k * (rowW - 0.2)) / (legsPerRow - 1), (DESK_Y - 0.02) / 2, z));
    }

    // Chairs and laptops at every desk (empty ones too: the hall looks ready for more).
    const seatM = mk(new RoundedBoxGeometry(0.5, 0.08, 0.48, 3, 0.035), fabric, cap);
    const backM = mk(new RoundedBoxGeometry(0.48, 0.52, 0.07, 3, 0.03), fabric, cap);
    const poleM = mk(new THREE.CylinderGeometry(0.025, 0.025, 0.38, 10), chrome, cap);
    const legM = mk(new RoundedBoxGeometry(0.3, 0.025, 0.04, 2, 0.01), chrome, cap * 5);
    const baseM = mk(new RoundedBoxGeometry(0.35, 0.014, 0.245, 2, 0.006), alu, cap);
    const lidM = mk(new RoundedBoxGeometry(LAPTOP.w + 0.025, LAPTOP.h + 0.03, 0.01, 2, 0.004), alu, cap);
    const keysM = mk(new THREE.PlaneGeometry(0.29, 0.1), keysMat, cap);
    const screenMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF', toneMapped: false });
    sharedMats.push(screenMat);
    screens = new THREE.InstancedMesh(new THREE.PlaneGeometry(LAPTOP.w, LAPTOP.h), screenMat, cap);
    fixed.add(screens);
    for (let s = 0; s < cap; s++) {
      const p = layout.place(s);
      const chair = new THREE.Matrix4().makeTranslation(p.x, 0, p.z + CHAIR_DZ + 0.05);
      seatM.setMatrixAt(s, chair.clone().multiply(local(0, 0.47, 0)));
      backM.setMatrixAt(s, chair.clone().multiply(local(0, 0.8, 0.25, 0.12)));
      poleM.setMatrixAt(s, chair.clone().multiply(local(0, 0.24, 0)));
      for (let k = 0; k < 5; k++) {
        const la = (k / 5) * Math.PI * 2;
        legM.setMatrixAt(s * 5 + k, chair.clone().multiply(local(Math.cos(la) * 0.14, 0.04, Math.sin(la) * 0.14, 0, -la)));
      }
      const base = laptopBase(s);
      baseM.setMatrixAt(s, base);
      keysM.setMatrixAt(s, base.clone().multiply(local(0, 0.0075, 0.02, -Math.PI / 2)));
      lidM.setMatrixAt(s, lidMatrix(s));
      screens.setMatrixAt(s, screenMatrix(s));
      screens.setColorAt(s, screenColors.empty);
    }
    adopt(fixed);
    paintScreens();
    for (const p of people.values()) placeAtRest(p, true);
  };

  const paintScreens = () => {
    if (!screens) return;
    for (let s = 0; s < layout.cap; s++) screens.setColorAt(s, screenColors.empty);
    for (const seat of seats) {
      if (seat.seat >= layout.cap) continue;
      const c = !seat.seated || !seat.connected ? screenColors.empty : screenColors[seat.desk.state];
      screens.setColorAt(seat.seat, c);
    }
    // My own laptop: the quiz is drawn over it, so keep it dark.
    if (mine.seat !== null && mine.seat < layout.cap) screens.setColorAt(mine.seat, screenColors.empty);
    if (screens.instanceColor) screens.instanceColor.needsUpdate = true;
  };

  // ── Name tags ──
  const labelSprite = (name: string) => {
    const c = document.createElement('canvas');
    c.width = 320;
    c.height = 80;
    const x = c.getContext('2d')!;
    x.font = '800 38px Manrope, sans-serif';
    const w = Math.min(300, x.measureText(name).width + 40);
    x.fillStyle = 'rgba(15,22,38,.78)';
    x.beginPath();
    x.roundRect((320 - w) / 2, 10, w, 60, 30);
    x.fill();
    x.fillStyle = '#FFFFFF';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText(name, 160, 42, 280);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    textures.push(t);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, toneMapped: false }));
    s.scale.set(0.6, 0.15, 1);
    s.position.y = 2.0;
    s.renderOrder = 2;
    return s;
  };

  // ── Positions and walking routes ──
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  /** Players who haven't sat down yet stand in two lines near the back door. */
  const waitingSpot = (seat: number) => {
    const row = Math.floor(seat / 16);
    const k = seat % 16;
    const side = k % 2 ? 1 : -1;
    return V(side * (1.6 + Math.floor(k / 2) * 0.7), 0, ROOM.half - 2.2 - row * 0.75);
  };
  /** Where you stand in the lobby while you pick your outfit (the back of the hall, facing the camera). */
  const WARDROBE = V(0, 0, 9.4);
  const chairSpot = (seat: number) => {
    const p = layout.place(seat);
    return V(p.x, 0, p.z + CHAIR_DZ);
  };
  const restFor = (p: Pick<Person, 'seat' | 'seated'>, isMe: boolean): Person['rest'] => {
    if (isMe && mine.wardrobe) return { pos: WARDROBE.clone(), ry: 0, pose: 'stand' };
    if (p.seated) return { pos: chairSpot(p.seat), ry: Math.PI, pose: 'sit' };
    return { pos: waitingSpot(p.seat), ry: Math.PI + (p.seat % 3) * 0.15 - 0.15, pose: 'stand' };
  };
  /** The corridor behind a row of chairs. */
  const corridorZ = (seat: number) => layout.place(seat).z + CHAIR_DZ + 0.62;
  /** Walk between two spots via a side aisle, never through the desks. */
  const route = (from: THREE.Vector3, to: THREE.Vector3, toSeat: number | null, fromSeat: number | null) => {
    const pts: THREE.Vector3[] = [];
    // Between two spots at the back (waiting line, wardrobe): walk straight there.
    if (toSeat === null && fromSeat === null) return from.distanceTo(to) > 0.05 ? [to.clone()] : [];
    const side = Math.sign((toSeat !== null ? chairSpot(toSeat).x : chairSpot(fromSeat!).x) || 1);
    const aisle = side * AISLE_X;
    if (fromSeat !== null) {
      const cz = corridorZ(fromSeat);
      pts.push(V(from.x, 0, cz), V(aisle, 0, cz));
    } else pts.push(V(aisle, 0, from.z));
    if (toSeat !== null) {
      const cz = corridorZ(toSeat);
      pts.push(V(aisle, 0, cz), V(to.x, 0, cz));
    } else pts.push(V(aisle, 0, to.z));
    pts.push(to.clone());
    return pts.filter((pt, i) => pt.distanceTo(i === 0 ? from : pts[i - 1]!) > 0.05);
  };

  const placeAtRest = (p: Person, snap: boolean, fromSeat: number | null = null) => {
    const isMe = p.seat === mine.seat;
    const rest = restFor(p, isMe);
    p.rest = rest;
    if (snap) {
      p.path = [];
      p.ch.root.position.copy(rest.pos);
      p.ch.root.rotation.y = rest.ry;
      p.ch.setPose(rest.pose);
    } else {
      p.path = route(p.ch.root.position, rest.pos, rest.pose === 'sit' ? p.seat : null, fromSeat);
      p.speed = Math.max(WALK_SPEED, pathLength(p.ch.root.position, p.path) / MAX_WALK_S);
      p.ch.setPose(p.path.length ? 'walk' : rest.pose);
    }
    p.label.position.y = rest.pose === 'sit' && !p.path.length ? 1.6 : 2.0;
  };

  const makePerson = (s: Seat, avatar: Avatar): Person => {
    const ch = buildCharacter(avatar, { shadows: q.shadows });
    const label = labelSprite(s.name);
    ch.root.add(label);
    root.add(ch.root);
    return {
      seat: s.seat,
      name: s.name,
      key: avatarKey(avatar),
      ch,
      label,
      seated: s.seated,
      path: [],
      rest: { pos: V(0, 0, 0), ry: 0, pose: 'stand' },
      walkT: Math.random() * 10,
      speed: WALK_SPEED,
    };
  };
  const dropPerson = (p: Person) => {
    root.remove(p.ch.root);
    p.ch.dispose();
    p.label.material.map?.dispose();
    p.label.material.dispose();
  };

  // Name tags hide while the boss talks (they'd cover him) and over my own head.
  let labelsOn = true;
  const showLabels = () => {
    for (const p of people.values()) p.label.visible = labelsOn && p.seat !== mine.seat;
  };
  const setLabels = (on: boolean) => {
    labelsOn = on;
    showLabels();
  };

  /** New room:table data (or a local change: my seat, my outfit in the wardrobe). */
  const update = (table: Table | undefined, me: { seat: number | null; avatar?: Avatar; wardrobe: boolean }) => {
    seats = table?.seats ?? [];
    const prevMine = mine;
    mine = me;
    const maxSeat = seats.reduce((m, s) => Math.max(m, s.seat), me.seat ?? 0);
    const next = rowsLayout(maxSeat);
    if (next.rows !== layout.rows || first) {
      layout = next;
      buildFixed();
    }
    const live = new Set<number>();
    for (const s of seats) {
      live.add(s.seat);
      const isMe = s.seat === me.seat;
      const avatar = isMe && me.avatar ? me.avatar : s.avatar;
      let p = people.get(s.seat);
      if (p && (p.key !== avatarKey(avatar) || p.name !== s.name)) {
        // Same seat, new look: rebuild in place.
        const pos = p.ch.root.position.clone();
        const ry = p.ch.root.rotation.y;
        const { path, rest } = p;
        dropPerson(p);
        const fresh = makePerson(s, avatar);
        fresh.ch.root.position.copy(pos);
        fresh.ch.root.rotation.y = ry;
        fresh.path = path;
        fresh.rest = rest;
        fresh.speed = p.speed;
        fresh.ch.setPose(path.length ? 'walk' : rest.pose);
        fresh.label.position.y = rest.pose === 'sit' && !path.length ? 1.6 : 2.0;
        fresh.seated = p.seated;
        p = fresh;
        people.set(s.seat, p);
      }
      if (!p) {
        p = makePerson(s, avatar);
        people.set(s.seat, p);
        if (first || (isMe && me.wardrobe)) placeAtRest(p, true);
        else {
          p.ch.root.position.copy(ROOM.door);
          p.ch.root.rotation.y = Math.PI;
          placeAtRest(p, false);
        }
        continue;
      }
      const wardrobeChanged = isMe && prevMine.wardrobe !== me.wardrobe;
      if (p.seated !== s.seated || wardrobeChanged) {
        const wasSeat = p.seated && !p.path.length ? p.seat : null;
        p.seated = s.seated;
        // Opening the wardrobe shows you there at once (the camera cuts to it); everything else walks.
        placeAtRest(p, wardrobeChanged && me.wardrobe, wasSeat);
      }
    }
    for (const [seat, p] of people) {
      if (!live.has(seat)) {
        dropPerson(p);
        people.delete(seat);
      }
    }
    showLabels();
    first = false;
    paintScreens();
    peeks.forEach((pk) => (pk.dirty = true));
  };

  // ── Neighbour screens you can peek at (same row, nearest seated person each side) ──
  type Peek = { mesh: THREE.Mesh; canvas: HTMLCanvasElement; tex: THREE.CanvasTexture; seat: number | null; dirty: boolean };
  const peeks: Peek[] = [0, 1].map(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 320;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    textures.push(tex);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(LAPTOP.w, LAPTOP.h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    mesh.visible = false;
    root.add(mesh);
    return { mesh, canvas, tex, seat: null, dirty: true };
  });
  const neighbours = (seat: number | null): [number | null, number | null] => {
    if (seat === null) return [null, null];
    const me = layout.place(seat);
    const row = seats.filter((s) => s.seated && s.seat !== seat && layout.place(s.seat).row === me.row);
    const col = (s: Seat) => layout.place(s.seat).col;
    const left = row.filter((s) => col(s) < me.col).sort((a, b) => col(b) - col(a))[0];
    const right = row.filter((s) => col(s) > me.col).sort((a, b) => col(a) - col(b))[0];
    return [left?.seat ?? null, right?.seat ?? null];
  };
  const drawPeek = (pk: Peek) => {
    const s = seats.find((x) => x.seat === pk.seat);
    pk.mesh.visible = !!s;
    if (!s) return;
    const x = pk.canvas.getContext('2d')!;
    const st = s.desk.state;
    x.textAlign = 'left';
    x.fillStyle = st === 'answered' ? '#123A2A' : st === 'thinking' ? '#3A2A10' : '#0F1626';
    x.fillRect(0, 0, 512, 320);
    x.fillStyle = 'rgba(255,255,255,.08)';
    x.fillRect(0, 0, 512, 44);
    x.fillStyle = '#C9D0DC';
    x.font = '700 22px Manrope, sans-serif';
    x.fillText('Kestrel Labs · Screening', 18, 30);
    x.fillStyle = '#FFFFFF';
    x.font = '800 40px Manrope, sans-serif';
    x.fillText(s.name, 22, 100, 300);
    x.fillStyle = '#8B95A8';
    x.font = '700 28px Manrope, sans-serif';
    x.textAlign = 'right';
    x.fillText(`${s.score} pts`, 490, 98);
    x.textAlign = 'left';
    x.fillText(st === 'idle' ? 'Waiting' : `Candidate ${s.desk.cardIndex + 1}`, 22, 146);
    if (st === 'answered' && s.desk.pick !== undefined && s.desk.pick !== null) {
      x.fillStyle = '#3FD08C';
      x.font = '800 140px Manrope, sans-serif';
      x.fillText(String.fromCharCode(65 + s.desk.pick), 22, 296);
      x.fillStyle = '#C9D0DC';
      x.font = '700 30px Manrope, sans-serif';
      x.fillText('picked', 140, 280);
    } else if (st === 'thinking') {
      x.fillStyle = '#FFC233';
      x.font = '800 48px Manrope, sans-serif';
      x.fillText('thinking…', 22, 250);
    }
    pk.tex.needsUpdate = true;
  };
  const placePeeks = () => {
    const [l, r] = neighbours(mine.seat);
    [l, r].forEach((seat, k) => {
      const pk = peeks[k]!;
      if (pk.seat !== seat) pk.dirty = true;
      pk.seat = seat;
      if (seat === null || seat >= layout.cap) {
        pk.mesh.visible = false;
        return;
      }
      screenMatrix(seat).multiply(local(0, 0, 0.0008)).decompose(pk.mesh.position, pk.mesh.quaternion, pk.mesh.scale);
      if (pk.dirty) {
        drawPeek(pk);
        pk.dirty = false;
      }
    });
  };

  // ── My tablet (phone players hold it in front of them instead of using the laptop) ──
  const eyeOf = (seat: number) => {
    const c = chairSpot(seat);
    return V(c.x, SEATED_EYE_Y, c.z - 0.1);
  };
  const tablet = new THREE.Group();
  tablet.visible = false;
  root.add(tablet);
  {
    const body = new THREE.Mesh(new RoundedBoxGeometry(TABLET.w + 0.026, TABLET.h + 0.03, 0.009, 3, 0.008), M('#1B1C1F', 0.35, 0.3));
    body.position.z = -0.0055;
    tablet.add(body);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(TABLET.w, TABLET.h), new THREE.MeshBasicMaterial({ color: '#0F1626', toneMapped: false }));
    tablet.add(glass);
    // Thumbs on the side edges.
    const skinMat = new THREE.MeshStandardMaterial({ color: '#D9A27F', roughness: 0.8, flatShading: true });
    const thumbGeo = new THREE.IcosahedronGeometry(0.012, 0);
    for (const s of [-1, 1]) {
      const h = new THREE.Mesh(thumbGeo, skinMat);
      h.position.set(s * (TABLET.w / 2 + 0.006), -TABLET.h * 0.2, 0.004);
      h.scale.set(0.8, 1.7, 0.6);
      tablet.add(h);
    }
  }
  const tabletMatrix = (seat: number) => {
    const eye = eyeOf(seat);
    // Held at chest height, ~35 cm in front, tilted back so it faces the eyes.
    const pos = eye.clone().add(V(0, -0.24, -0.3));
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(eye, pos, V(0, 1, 0)));
    return new THREE.Matrix4().compose(pos, q, V(1, 1, 1));
  };

  // ── Boss ──
  const boss = buildCharacter(BOSS_AVATAR, { boss: true, shadows: q.shadows });
  boss.root.visible = false;
  root.add(boss.root);
  adopt(boss.root);
  const BOSS_SPOT = V(-2.75, STAGE.y, -9.45);
  const bossState = { path: [] as THREE.Vector3[], phase: 'out' as 'out' | 'in' | 'talk' | 'leaving', walkT: 0, talkT: 0 };
  const bossEnter = () => {
    boss.root.visible = true;
    boss.root.position.copy(ROOM.bossDoor);
    boss.root.rotation.y = Math.PI / 2;
    boss.setPose('walk');
    bossState.path = [V(-6.6, 0, -8.2), V(-STAGE.half - 0.6, 0, -8.2), V(-STAGE.half + 0.3, STAGE.y, -8.9), BOSS_SPOT.clone()];
    bossState.phase = 'in';
    bossState.talkT = 0;
  };
  const bossLeave = () => {
    if (bossState.phase === 'out') return;
    boss.setPose('walk');
    bossState.path = [V(-STAGE.half + 0.3, STAGE.y, -8.9), V(-STAGE.half - 0.6, 0, -8.2), V(-6.6, 0, -8.2), ROOM.bossDoor.clone()];
    bossState.phase = 'leaving';
  };
  const bossHide = () => {
    boss.root.visible = false;
    bossState.phase = 'out';
    bossState.path = [];
  };

  // ── Podium (on the stage, in front of the screen) ──
  const podium = new THREE.Group();
  podium.visible = false;
  root.add(podium);
  const podiumMat = M('#F4F3F0', 0.3);
  const goldMat = M('#E9C23B', 0.3, 0.6);
  const heights = [0.62, 0.44, 0.3];
  const spots = [V(0, STAGE.y, -9.5), V(-1.05, STAGE.y, -9.4), V(1.05, STAGE.y, -9.4)];
  heights.forEach((h, i) => {
    const b = shadow(new THREE.Mesh(new RoundedBoxGeometry(0.95, h, 0.95, 3, 0.04), i === 0 ? goldMat : podiumMat));
    b.position.set(spots[i]!.x, STAGE.y + h / 2, spots[i]!.z);
    podium.add(b);
  });
  adopt(podium);
  type Winner = { ch: Character; path: THREE.Vector3[]; hop: number; to: THREE.Vector3; from: THREE.Vector3; seat: number; walkT: number; wait: number };
  let winners: Winner[] = [];
  const showPodium = (names: string[]) => {
    hidePodium();
    podium.visible = true;
    names.slice(0, 3).forEach((name, i) => {
      const s = seats.find((x) => x.name === name);
      const p = s ? people.get(s.seat) : undefined;
      const ch = buildCharacter(s?.avatar ?? BOSS_AVATAR, { shadows: q.shadows });
      ch.setPose('walk');
      const start = p ? p.ch.root.position.clone().setY(0) : ROOM.door.clone();
      if (p) p.ch.root.visible = false;
      ch.root.position.copy(start);
      root.add(ch.root);
      const to = spots[i]!.clone().setY(STAGE.y + heights[i]!);
      const from = V(to.x, 0, STAGE.front + 0.45);
      // Out from the desk, down the side aisle, along the front of the stage, then hop up.
      const pts = s && p?.seated ? [V(start.x, 0, corridorZ(s.seat))] : [];
      const side = Math.sign(start.x || 1) * AISLE_X;
      pts.push(V(side, 0, pts[0]?.z ?? start.z), V(side, 0, STAGE.front + 0.7), from.clone());
      winners.push({ ch, path: pts, hop: -1, to, from, seat: s?.seat ?? -1, walkT: 0, wait: (2 - i) * 0.6 });
    });
  };
  const hidePodium = () => {
    winners.forEach((w) => {
      root.remove(w.ch.root);
      w.ch.dispose();
      const p = people.get(w.seat);
      if (p) p.ch.root.visible = true;
    });
    winners = [];
    podium.visible = false;
  };

  // ── Per frame ──
  const step = (obj: THREE.Object3D, path: THREE.Vector3[], dt: number, speed = WALK_SPEED) => {
    const target = path[0];
    if (!target) return false;
    const pos = obj.position;
    const dx = target.x - pos.x;
    const dz = target.z - pos.z;
    const dist = Math.hypot(dx, dz);
    const move = speed * dt;
    if (dist <= move) {
      pos.copy(target);
      path.shift();
    } else {
      pos.x += (dx / dist) * move;
      pos.z += (dz / dist) * move;
      pos.y += (target.y - pos.y) * Math.min(1, move / dist);
    }
    if (dist > 0.01) {
      const want = Math.atan2(dx, dz);
      let diff = want - obj.rotation.y;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      obj.rotation.y += diff * Math.min(1, dt * 10);
    }
    return true;
  };
  const turnTo = (obj: THREE.Object3D, ry: number, dt: number, k = 6) => {
    let diff = ry - obj.rotation.y;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    obj.rotation.y += diff * Math.min(1, dt * k);
  };

  let time = 0;
  const tick = (dt: number) => {
    time += dt;
    for (const p of people.values()) {
      const r = p.ch.root;
      if (p.path.length) {
        p.walkT += dt * 9.5 * (p.speed / WALK_SPEED);
        step(r, p.path, dt, p.speed);
        p.ch.stride(p.walkT);
        if (!p.path.length) {
          r.position.copy(p.rest.pos);
          p.ch.setPose(p.rest.pose);
          p.label.position.y = p.rest.pose === 'sit' ? 1.6 : 2.0;
        }
      } else {
        turnTo(r, p.rest.ry, dt);
        // Idle: small head movements so the room feels alive (seated people look down at their laptop).
        p.ch.head.rotation.y = Math.sin(time * 0.45 + p.seat * 1.7) * 0.22;
        p.ch.head.rotation.x = p.rest.pose === 'sit' ? 0.28 + Math.sin(time * 0.8 + p.seat) * 0.05 : 0;
      }
      // My own head is hidden in first person (the camera is inside it).
      p.ch.head.visible = p.seat !== mine.seat || mine.wardrobe || p.path.length > 0 || !p.seated;
    }
    // Boss
    if (bossState.phase !== 'out') {
      const r = boss.root;
      if (bossState.path.length) {
        bossState.walkT += dt * 9;
        step(r, bossState.path, dt, 2.1);
        boss.stride(bossState.walkT);
        if (!bossState.path.length) {
          if (bossState.phase === 'in') {
            bossState.phase = 'talk';
            boss.setPose('stand');
          } else if (bossState.phase === 'leaving') bossHide();
        }
      } else if (bossState.phase === 'talk') {
        bossState.talkT += dt;
        // Looks over the room from side to side, nodding as he talks.
        turnTo(r, Math.sin(bossState.talkT * 0.35) * 0.35 + 0.12, dt, 3);
        boss.head.rotation.x = Math.sin(bossState.talkT * 7) * 0.05 - 0.04;
        boss.head.rotation.y = Math.sin(bossState.talkT * 0.9) * 0.18;
      }
    }
    // Winners walk to the stage and hop onto the podium.
    for (const w of winners) {
      const r = w.ch.root;
      if (w.wait > 0) {
        w.wait -= dt;
        continue;
      }
      if (w.path.length) {
        w.walkT += dt * 10;
        step(r, w.path, dt, 2.6);
        w.ch.stride(w.walkT);
        if (!w.path.length) {
          w.hop = 0;
          w.ch.setPose('stand');
        }
      } else if (w.hop >= 0) {
        w.hop = Math.min(1, w.hop + dt / 0.7);
        r.position.lerpVectors(w.from, w.to, w.hop);
        r.position.y += Math.sin(w.hop * Math.PI) * 0.6;
        r.rotation.y = 0;
        if (w.hop >= 1) {
          w.hop = -2;
          r.position.copy(w.to);
        }
      } else if (w.hop === -2) {
        r.position.y = w.to.y + Math.abs(Math.sin(time * 4.5 + w.seat)) * 0.14;
        turnTo(r, 0, dt);
      }
    }
    placePeeks();
  };

  /** Camera spots for a seated player: the eye, and where to lean to peek at each neighbour. */
  const view = (seat: number) => {
    const eye = eyeOf(seat);
    const lean = (other: number) => eye.clone().lerp(eyeOf(other), 0.42).add(V(0, 0.12, 0.1));
    const [l, r] = [peeks[0]!.seat, peeks[1]!.seat];
    const screenPos = (s: number) => V(0, 0, 0).setFromMatrixPosition(screenMatrix(s));
    return {
      eye,
      left: l !== null ? screenPos(l) : null,
      right: r !== null ? screenPos(r) : null,
      leftLean: l !== null ? lean(l) : null,
      rightLean: r !== null ? lean(r) : null,
    };
  };
  /** The screen the quiz is drawn on for this seat: the laptop's, or the tablet's on a phone. */
  const myScreen = (seat: number): ScreenSpot =>
    device === 'tablet' ? { matrix: tabletMatrix(seat), w: TABLET.w, h: TABLET.h } : { matrix: screenMatrix(seat), w: LAPTOP.w, h: LAPTOP.h };
  /** Phone players hold a tablet while they look at their screen; desktop players use the laptop. */
  const setDevice = (d: Device, showTablet: boolean) => {
    device = d;
    const show = d === 'tablet' && showTablet && mine.seat !== null;
    tablet.visible = show;
    if (show) tabletMatrix(mine.seat!).decompose(tablet.position, tablet.quaternion, tablet.scale);
  };

  const dispose = () => {
    hidePodium();
    for (const p of people.values()) dropPerson(p);
    people.clear();
    boss.dispose();
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      if (m.material && m.material !== characterMaterial()) (m.material as THREE.Material).dispose?.();
    });
    textures.forEach((t) => t.dispose());
    scene.remove(root);
  };

  return {
    update,
    tick,
    view,
    myScreen,
    setDevice,
    wardrobeSpot: WARDROBE,
    rows: () => layout.rows,
    bossEnter,
    setLabels,
    bossLeave,
    bossHide,
    bossPos: () => boss.root.position,
    bossVisible: () => boss.root.visible,
    bossTalking: () => bossState.phase === 'talk',
    showPodium,
    hidePodium,
    peekDirty: () => peeks.forEach((pk) => (pk.dirty = true)),
    dispose,
  };
}
export type TableView = ReturnType<typeof createTable>;
