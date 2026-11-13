import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Avatar, Seat, Table } from '@cv/shared';
import { avatarKey, buildCharacter, characterMaterial, type Character } from './character';
import type { Quality } from './quality';
import { ROOM } from './room';

/** The opening in the ring (towards the door), in radians. */
const GAP = 0.9;
/** Metres of table edge per seat. */
const PER_SEAT = 0.68;
const TABLE_Y = 0.75;
const WALK_SPEED = 1.7;

const BOSS_AVATAR: Avatar = {
  skin: 0,
  hair: 'buzz',
  hairColor: 5,
  top: 'blazer',
  topColor: 1,
  bottom: 'trousers',
  bottomColor: 1,
  extra: 'tie',
  face: 'focused',
};

/** Seat slots at the ring: capacity grows in steps of 4 so the table rarely rebuilds. */
export function ringLayout(maxSeat: number) {
  const cap = Math.max(8, Math.ceil((maxSeat + 1) / 4) * 4);
  const R = THREE.MathUtils.clamp((cap * PER_SEAT) / (Math.PI * 2 - GAP), 2.4, 6.6);
  const angle = (seat: number) => GAP / 2 + ((seat + 0.5) * (Math.PI * 2 - GAP)) / cap;
  return { cap, R, angle, chairR: R + 0.72 };
}
type Layout = ReturnType<typeof ringLayout>;

const polar = (r: number, a: number, y = 0) => new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r);

type Person = {
  seat: number;
  name: string;
  key: string;
  ch: Character;
  label: THREE.Sprite;
  seated: boolean;
  /** Walking: remaining waypoints. */
  path: THREE.Vector3[];
  /** Where the person ends up when the path is done, and the pose there. */
  rest: { pos: THREE.Vector3; ry: number; pose: 'stand' | 'sit' };
  walkT: number;
  hidden: boolean;
};

/**
 * Everything at the round table that depends on who is in the room: the ring table, chairs, laptops (with a
 * coloured screen per player: idle / thinking / answered), the people, name labels, the two neighbour screens a
 * player can peek at, the boss and the podium.
 */
export function createTable(scene: THREE.Scene, q: Quality, adopt: (o: THREE.Object3D) => void) {
  const root = new THREE.Group();
  scene.add(root);
  const fixed = new THREE.Group(); // rebuilt when the capacity changes
  root.add(fixed);
  const people = new Map<number, Person>();
  const textures: THREE.Texture[] = [];
  let layout: Layout = ringLayout(0);
  let seats: Seat[] = [];
  let mine: { seat: number | null; avatar?: Avatar; wardrobe: boolean } = { seat: null, wardrobe: false };
  let first = true;

  const M = (color: string, roughness = 0.6, metalness = 0) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, envMapIntensity: 0.7 });
  const shadow = (m: THREE.Mesh, cast = true) => {
    m.castShadow = q.shadows && cast;
    m.receiveShadow = q.shadows;
    return m;
  };

  // Laptop screens: one instanced plane per seat slot, coloured by state.
  let screens: THREE.InstancedMesh | null = null;
  const screenColors = { idle: new THREE.Color('#24356B'), thinking: new THREE.Color('#E9A23B'), answered: new THREE.Color('#3FD08C'), empty: new THREE.Color('#1B1C1F') };

  const buildFixed = () => {
    fixed.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
    });
    fixed.clear();
    const { cap, R, angle, chairR } = layout;

    // Ring table top (extruded annulus sector; the gap faces the door).
    const ri = R - 0.45;
    const ro = R + 0.35;
    const a0 = GAP / 2 - Math.PI / 2;
    const a1 = Math.PI * 2 - GAP / 2 - Math.PI / 2;
    const shape = new THREE.Shape();
    shape.moveTo(Math.cos(a0) * ro, Math.sin(a0) * ro);
    shape.absarc(0, 0, ro, a0, a1, false);
    shape.lineTo(Math.cos(a1) * ri, Math.sin(a1) * ri);
    shape.absarc(0, 0, ri, a1, a0, true);
    shape.closePath();
    const top = new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2, curveSegments: 96 });
    top.rotateX(-Math.PI / 2);
    const topMesh = shadow(new THREE.Mesh(top, M('#F4F3F0', 0.22)));
    topMesh.position.y = TABLE_Y - 0.062;
    fixed.add(topMesh);

    // Legs (pedestals) along the ring
    const legCount = Math.max(6, Math.round(((Math.PI * 2 - GAP) * R) / 1.6));
    const legs = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.05, 0.08, TABLE_Y - 0.06, 12), M('#2A2B2E', 0.4, 0.5), legCount);
    const d = new THREE.Object3D();
    for (let k = 0; k < legCount; k++) {
      const a = GAP / 2 + 0.12 + (k * (Math.PI * 2 - GAP - 0.24)) / (legCount - 1);
      d.position.copy(polar(R - 0.05, a, (TABLE_Y - 0.06) / 2));
      d.updateMatrix();
      legs.setMatrixAt(k, d.matrix);
    }
    shadow(legs);
    fixed.add(legs);

    // Round rug under everything
    const rug = new THREE.Mesh(new THREE.CircleGeometry(chairR + 0.9, 96), M('#7E8794', 1));
    rug.rotation.x = -Math.PI / 2;
    rug.position.y = 0.004;
    rug.receiveShadow = q.shadows;
    fixed.add(rug);
    const rugEdge = new THREE.Mesh(new THREE.RingGeometry(chairR + 0.78, chairR + 0.86, 96), M('#5E6672', 1));
    rugEdge.rotation.x = -Math.PI / 2;
    rugEdge.position.y = 0.006;
    fixed.add(rugEdge);

    // Chairs and laptops at every slot (empty ones too: the room looks ready for more).
    const fabric = M('#3B414A', 0.92);
    const metal = M('#9EA3A9', 0.3, 0.85);
    const alu = M('#C9CBCF', 0.3, 0.75);
    const mk = (geo: THREE.BufferGeometry, mat: THREE.Material, n: number) => {
      const m = new THREE.InstancedMesh(geo, mat, n);
      shadow(m);
      fixed.add(m);
      return m;
    };
    const seatM = mk(new RoundedBoxGeometry(0.5, 0.08, 0.48, 3, 0.035), fabric, cap);
    const backM = mk(new RoundedBoxGeometry(0.48, 0.5, 0.07, 3, 0.03), fabric, cap);
    const poleM = mk(new THREE.CylinderGeometry(0.025, 0.025, 0.38, 10), metal, cap);
    const legM = mk(new RoundedBoxGeometry(0.3, 0.025, 0.04, 2, 0.01), metal, cap * 5);
    const baseM = mk(new RoundedBoxGeometry(0.34, 0.014, 0.24, 2, 0.006), alu, cap);
    const lidM = mk(new RoundedBoxGeometry(0.34, 0.22, 0.01, 2, 0.006), alu, cap);
    screens = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.31, 0.19), new THREE.MeshBasicMaterial({ color: '#FFFFFF', toneMapped: false }), cap);
    fixed.add(screens);
    const world = new THREE.Matrix4();
    const local = (x: number, y: number, z: number, rx = 0, ry = 0) =>
      new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, 0)), new THREE.Vector3(1, 1, 1));
    for (let s = 0; s < cap; s++) {
      const a = angle(s);
      // Chair: front is local -z, so ry = a faces the centre.
      world.compose(polar(chairR + 0.05, a), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, a, 0)), new THREE.Vector3(1, 1, 1));
      seatM.setMatrixAt(s, world.clone().multiply(local(0, 0.47, 0)));
      backM.setMatrixAt(s, world.clone().multiply(local(0, 0.8, 0.23, -0.12)));
      poleM.setMatrixAt(s, world.clone().multiply(local(0, 0.24, 0)));
      for (let k = 0; k < 5; k++) {
        const la = (k / 5) * Math.PI * 2;
        legM.setMatrixAt(s * 5 + k, world.clone().multiply(local(Math.cos(la) * 0.14, 0.04, Math.sin(la) * 0.14, 0, -la)));
      }
      // Laptop: forward (+z) towards the player.
      world.compose(polar(R + 0.06, a, TABLE_Y + 0.007), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, a, 0)), new THREE.Vector3(1, 1, 1));
      baseM.setMatrixAt(s, world);
      const lid = world.clone().multiply(local(0, 0.007, -0.12, -0.28)).multiply(local(0, 0.11, 0));
      lidM.setMatrixAt(s, lid);
      screens.setMatrixAt(s, lid.clone().multiply(local(0, 0, 0.0056)));
      screens.setColorAt(s, screenColors.empty);
    }
    adopt(fixed);
    paintScreens();
    for (const p of people.values()) placeAtRest(p, true);
  };

  /** The screen of a seat's laptop, as a world matrix (for the camera and the peek overlays). */
  const screenMatrix = (seat: number) => {
    const a = layout.angle(seat);
    return new THREE.Matrix4()
      .compose(polar(layout.R + 0.06, a, TABLE_Y + 0.007), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, a, 0)), new THREE.Vector3(1, 1, 1))
      .multiply(new THREE.Matrix4().makeTranslation(0, 0.007, -0.12))
      .multiply(new THREE.Matrix4().makeRotationX(-0.28))
      .multiply(new THREE.Matrix4().makeTranslation(0, 0.11, 0.0075));
  };
  const laptopScreen = (seat: number) => new THREE.Vector3().setFromMatrixPosition(screenMatrix(seat));

  const paintScreens = () => {
    if (!screens) return;
    for (let s = 0; s < layout.cap; s++) screens.setColorAt(s, screenColors.empty);
    for (const seat of seats) {
      if (seat.seat >= layout.cap) continue;
      const c = !seat.seated || !seat.connected ? screenColors.empty : screenColors[seat.desk.state];
      screens.setColorAt(seat.seat, c);
    }
    if (screens.instanceColor) screens.instanceColor.needsUpdate = true;
  };

  // ── Name labels ──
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
    s.scale.set(0.8, 0.2, 1);
    s.position.y = 1.55;
    s.renderOrder = 2;
    return s;
  };

  // ── Positions ──
  const waitingSpot = (seat: number) => {
    const row = Math.floor(seat / 20);
    const k = seat % 20;
    const side = k % 2 ? 1 : -1;
    const x = side * (1.3 + Math.floor(k / 2) * 0.72);
    return new THREE.Vector3(x, 0, ROOM.half - 0.75 - row * 0.7);
  };
  const WARDROBE = new THREE.Vector3(0, 0, 6.3);
  const restFor = (p: Pick<Person, 'seat' | 'seated'>, isMe: boolean) => {
    if (isMe && mine.wardrobe) return { pos: WARDROBE.clone(), ry: 0, pose: 'stand' as const };
    if (p.seated) {
      const a = layout.angle(p.seat);
      return { pos: polar(layout.chairR, a), ry: a + Math.PI, pose: 'sit' as const };
    }
    return { pos: waitingSpot(p.seat), ry: Math.PI * 0.9 + (p.seat % 3) * 0.1, pose: 'stand' as const };
  };
  /** Points round the back of the chairs from angle a0 to a1 (shortest way). */
  const arc = (a0: number, a1: number) => {
    const outer = layout.chairR + 0.75;
    let d = a1 - a0;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    const n = Math.max(1, Math.ceil(Math.abs(d) / 0.25));
    return Array.from({ length: n + 1 }, (_, i) => polar(outer, a0 + (d * i) / n));
  };
  const angleOf = (v: THREE.Vector3) => Math.atan2(v.x, v.z);
  /** Walk from wherever the person is to where they belong, never through the table. */
  const pathTo = (from: THREE.Vector3, rest: Person['rest']) => {
    const nearRing = Math.hypot(from.x, from.z) > layout.R - 0.6 && Math.hypot(from.x, from.z) < layout.chairR + 0.9;
    const start = nearRing ? angleOf(from) : 0;
    const pts = rest.pose === 'sit' ? arc(start, angleOf(rest.pos)) : nearRing ? arc(start, 0) : [];
    pts.push(rest.pos.clone());
    if (pts.length > 1 && from.distanceTo(pts[0]!) < 0.2) pts.shift();
    return pts;
  };

  const placeAtRest = (p: Person, snap: boolean) => {
    const isMe = p.seat === mine.seat;
    const rest = restFor(p, isMe);
    p.rest = rest;
    if (snap) {
      p.path = [];
      p.ch.root.position.copy(rest.pos);
      p.ch.root.rotation.y = rest.ry;
      p.ch.setPose(rest.pose);
    } else {
      p.path = pathTo(p.ch.root.position, rest);
      p.ch.setPose('stand');
    }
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
      rest: { pos: new THREE.Vector3(), ry: 0, pose: 'stand' },
      walkT: Math.random() * 10,
      hidden: false,
    };
  };
  const dropPerson = (p: Person) => {
    root.remove(p.ch.root);
    p.ch.dispose();
    p.label.material.map?.dispose();
    p.label.material.dispose();
  };

  // Name labels hide while the boss talks (they'd cover him) and over my own head.
  let labelsOn = true;
  const showLabels = () => {
    for (const p of people.values()) p.label.visible = labelsOn && p.seat !== mine.seat;
  };
  const setLabels = (on: boolean) => {
    labelsOn = on;
    showLabels();
  };

  /** New room:table data (or a local change: my seat, my character in the wardrobe). */
  const update = (table: Table | undefined, me: { seat: number | null; avatar?: Avatar; wardrobe: boolean }) => {
    seats = table?.seats ?? [];
    const prevMine = mine;
    mine = me;
    const maxSeat = seats.reduce((m, s) => Math.max(m, s.seat), me.seat ?? 0);
    const next = ringLayout(maxSeat);
    if (next.cap !== layout.cap || first) {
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
        const path = p.path;
        const rest = p.rest;
        dropPerson(p);
        const fresh = makePerson(s, avatar);
        fresh.ch.root.position.copy(pos);
        fresh.ch.root.rotation.y = ry;
        fresh.path = path;
        fresh.rest = rest;
        fresh.ch.setPose(path.length ? 'stand' : rest.pose);
        fresh.seated = s.seated;
        p = fresh;
        people.set(s.seat, p);
      }
      if (!p) {
        p = makePerson(s, avatar);
        people.set(s.seat, p);
        if (first) placeAtRest(p, true);
        else {
          p.ch.root.position.copy(ROOM.door);
          p.ch.root.rotation.y = Math.PI;
          placeAtRest(p, false);
        }
        continue;
      }
      const wardrobeChanged = isMe && prevMine.wardrobe !== me.wardrobe;
      if (p.seated !== s.seated || wardrobeChanged) {
        p.seated = s.seated;
        placeAtRest(p, false);
      }
    }
    for (const [seat, p] of people) {
      if (!live.has(seat)) {
        dropPerson(p);
        people.delete(seat);
      }
    }
    // My own head is hidden in first person (the camera is inside it).
    showLabels();
    first = false;
    paintScreens();
    peeks.forEach((pk) => (pk.dirty = true));
  };

  // ── Neighbour screens you can peek at ──
  type Peek = { mesh: THREE.Mesh; canvas: HTMLCanvasElement; tex: THREE.CanvasTexture; seat: number | null; dirty: boolean };
  const peeks: Peek[] = [0, 1].map(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 310;
    canvas.height = 190;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    textures.push(tex);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.31, 0.19), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    mesh.visible = false;
    root.add(mesh);
    return { mesh, canvas, tex, seat: null, dirty: true };
  });
  const neighbours = (seat: number | null): [number | null, number | null] => {
    if (seat === null) return [null, null];
    const at = seats.filter((s) => s.seated && s.seat !== seat).map((s) => s.seat).sort((a, b) => a - b);
    if (!at.length) return [null, null];
    const right = at.find((s) => s > seat) ?? at[0]!;
    const left = [...at].reverse().find((s) => s < seat) ?? at[at.length - 1]!;
    return [left, right === left && at.length === 1 ? null : right];
  };
  const drawPeek = (pk: Peek) => {
    const s = seats.find((x) => x.seat === pk.seat);
    pk.mesh.visible = !!s;
    if (!s) return;
    const x = pk.canvas.getContext('2d')!;
    const st = s.desk.state;
    x.fillStyle = st === 'answered' ? '#123A2A' : st === 'thinking' ? '#3A2A10' : '#0F1626';
    x.fillRect(0, 0, 310, 190);
    x.fillStyle = '#FFFFFF';
    x.font = '800 26px Manrope, sans-serif';
    x.fillText(s.name, 16, 38, 200);
    x.fillStyle = '#8B95A8';
    x.font = '700 18px Manrope, sans-serif';
    x.fillText(`${s.score} pts`, 220, 36);
    x.fillText(st === 'idle' ? 'Waiting' : `Candidate ${s.desk.cardIndex + 1}`, 16, 70);
    if (st === 'answered' && s.desk.pick !== undefined && s.desk.pick !== null) {
      x.fillStyle = '#3FD08C';
      x.font = '800 92px Manrope, sans-serif';
      x.fillText(String.fromCharCode(65 + s.desk.pick), 16, 172);
      x.fillStyle = '#C9D0DC';
      x.font = '700 18px Manrope, sans-serif';
      x.fillText('picked', 92, 160);
    } else if (st === 'thinking') {
      x.fillStyle = '#FFC233';
      x.font = '800 30px Manrope, sans-serif';
      x.fillText('thinking…', 16, 140);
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
      const m = screenMatrix(seat);
      m.decompose(pk.mesh.position, pk.mesh.quaternion, pk.mesh.scale);
      if (pk.dirty) {
        drawPeek(pk);
        pk.dirty = false;
      }
    });
  };

  // ── Boss ──
  const boss = buildCharacter(BOSS_AVATAR, { mustache: true, shadows: q.shadows });
  boss.root.scale.setScalar(1.15);
  boss.root.visible = false;
  root.add(boss.root);
  adopt(boss.root);
  const bossState = { path: [] as THREE.Vector3[], phase: 'out' as 'out' | 'in' | 'talk' | 'leaving', walkT: 0, talkT: 0 };
  const bossEnter = () => {
    boss.root.visible = true;
    boss.root.position.copy(ROOM.door);
    boss.root.rotation.y = Math.PI;
    boss.setPose('stand');
    bossState.path = [new THREE.Vector3(0, 0, layout.R + 0.9), new THREE.Vector3(0, 0, Math.min(layout.R - 0.9, 1.2)), new THREE.Vector3(0, 0, 0)];
    bossState.phase = 'in';
  };
  const bossLeave = () => {
    if (bossState.phase === 'out') return;
    bossState.path = [new THREE.Vector3(0, 0, layout.R + 0.9), ROOM.door.clone()];
    bossState.phase = 'leaving';
  };
  const bossHide = () => {
    boss.root.visible = false;
    bossState.phase = 'out';
    bossState.path = [];
  };

  // ── Podium ──
  const podium = new THREE.Group();
  podium.visible = false;
  root.add(podium);
  const podiumMat = M('#F4F3F0', 0.3);
  const goldMat = M('#E9C23B', 0.3, 0.6);
  const heights = [0.62, 0.44, 0.3];
  const spots = [new THREE.Vector3(0, 0, 0.35), new THREE.Vector3(-0.95, 0, 0.5), new THREE.Vector3(0.95, 0, 0.5)];
  heights.forEach((h, i) => {
    const b = shadow(new THREE.Mesh(new RoundedBoxGeometry(0.85, h, 0.85, 3, 0.04), i === 0 ? goldMat : podiumMat));
    b.position.set(spots[i]!.x, h / 2, spots[i]!.z);
    podium.add(b);
  });
  adopt(podium);
  let winners: { ch: Character; from: THREE.Vector3; to: THREE.Vector3; t: number; seat: number }[] = [];
  const showPodium = (names: string[]) => {
    hidePodium();
    podium.visible = true;
    names.slice(0, 3).forEach((name, i) => {
      const s = seats.find((x) => x.name === name);
      const p = s ? people.get(s.seat) : undefined;
      const ch = buildCharacter(s?.avatar ?? BOSS_AVATAR, { shadows: q.shadows });
      ch.setPose('stand');
      const from = p ? p.ch.root.position.clone() : ROOM.door.clone();
      if (p) p.ch.root.visible = false;
      ch.root.position.copy(from);
      root.add(ch.root);
      winners.push({ ch, from, to: spots[i]!.clone().setY(heights[i]!), t: -0.7 * (2 - i), seat: s?.seat ?? -1 });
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
  const step = (obj: THREE.Object3D, path: THREE.Vector3[], dt: number) => {
    const target = path[0];
    if (!target) return false;
    const pos = obj.position;
    const dx = target.x - pos.x;
    const dz = target.z - pos.z;
    const dist = Math.hypot(dx, dz);
    const move = WALK_SPEED * dt;
    if (dist <= move) {
      pos.x = target.x;
      pos.z = target.z;
      path.shift();
    } else {
      pos.x += (dx / dist) * move;
      pos.z += (dz / dist) * move;
    }
    if (dist > 0.01) {
      const want = Math.atan2(dx, dz);
      let diff = want - obj.rotation.y;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      obj.rotation.y += diff * Math.min(1, dt * 10);
    }
    return true;
  };
  const turnTo = (obj: THREE.Object3D, ry: number, dt: number) => {
    let diff = ry - obj.rotation.y;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    obj.rotation.y += diff * Math.min(1, dt * 6);
  };

  let time = 0;
  const tick = (dt: number) => {
    time += dt;
    for (const p of people.values()) {
      const r = p.ch.root;
      if (p.path.length) {
        p.walkT += dt * 11;
        step(r, p.path, dt);
        r.position.y = Math.abs(Math.sin(p.walkT)) * 0.045;
        r.rotation.z = Math.sin(p.walkT) * 0.06;
        if (!p.path.length) {
          r.position.copy(p.rest.pos);
          r.rotation.z = 0;
          p.ch.setPose(p.rest.pose);
        }
      } else {
        turnTo(r, p.rest.ry, dt);
        // Idle: a little breathing / head turning so the room feels alive.
        p.ch.head.rotation.y = Math.sin(time * 0.5 + p.seat * 1.7) * 0.25;
        p.ch.head.rotation.x = p.rest.pose === 'sit' ? 0.18 + Math.sin(time * 0.8 + p.seat) * 0.04 : 0;
        r.position.y = 0;
      }
      // Seated people sit a bit lower on the chair cushion.
      if (!p.path.length && p.rest.pose === 'sit') r.position.y = 0;
      p.ch.head.visible = p.seat !== mine.seat || mine.wardrobe || p.path.length > 0 || !p.seated;
    }
    // Boss
    if (bossState.phase !== 'out') {
      const r = boss.root;
      if (bossState.path.length) {
        bossState.walkT += dt * 9;
        step(r, bossState.path, dt * 0.9);
        r.position.y = Math.abs(Math.sin(bossState.walkT)) * 0.04;
        if (!bossState.path.length) {
          r.position.y = 0;
          if (bossState.phase === 'in') bossState.phase = 'talk';
          else if (bossState.phase === 'leaving') bossHide();
        }
      } else if (bossState.phase === 'talk') {
        bossState.talkT += dt;
        // Turn slowly round the table so everyone gets eye contact; nod while talking.
        r.rotation.y += dt * 0.5;
        boss.head.rotation.x = Math.sin(bossState.talkT * 9) * 0.06;
        boss.head.rotation.z = Math.sin(bossState.talkT * 2.3) * 0.08;
      }
    }
    // Podium hop
    for (const w of winners) {
      w.t += dt;
      const k = THREE.MathUtils.clamp(w.t / 1.1, 0, 1);
      const r = w.ch.root;
      r.position.lerpVectors(w.from, w.to, k);
      r.position.y = THREE.MathUtils.lerp(w.from.y, w.to.y, k) + Math.sin(k * Math.PI) * 1.1;
      if (k >= 1) r.position.y = w.to.y + Math.abs(Math.sin(time * 5 + w.seat)) * 0.12;
      if (k > 0.98) r.rotation.y = 0;
      else if (k > 0) r.rotation.y = Math.atan2(w.to.x - w.from.x, w.to.z - w.from.z);
    }
    placePeeks();
  };

  /** Camera spots for a seated player. */
  const lean = (from: number, to: number) => {
    let d = to - from;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return polar(layout.chairR + 0.05, from + d * 0.55, 1.42);
  };
  const view = (seat: number) => {
    const a = layout.angle(seat);
    const eye = polar(layout.chairR - 0.16, a, 1.13);
    return {
      eye,
      angle: a,
      laptop: laptopScreen(seat),
      left: peeks[0]!.seat !== null ? laptopScreen(peeks[0]!.seat) : null,
      right: peeks[1]!.seat !== null ? laptopScreen(peeks[1]!.seat) : null,
      // Leaning over: halfway to the neighbour, a bit higher and further back, looking over their shoulder.
      leftLean: peeks[0]!.seat !== null ? lean(a, layout.angle(peeks[0]!.seat)) : null,
      rightLean: peeks[1]!.seat !== null ? lean(a, layout.angle(peeks[1]!.seat)) : null,
    };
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
    wardrobeSpot: WARDROBE,
    radius: () => layout.R,
    chairRadius: () => layout.chairR,
    bossEnter,
    setLabels,
    bossLeave,
    bossHide,
    bossPos: () => boss.root.position,
    bossVisible: () => boss.root.visible,
    showPodium,
    hidePodium,
    peekDirty: () => peeks.forEach((pk) => (pk.dirty = true)),
    dispose,
  };
}
export type TableView = ReturnType<typeof createTable>;
