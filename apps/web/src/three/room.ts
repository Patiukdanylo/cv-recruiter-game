import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Quality } from './quality';

type AddOpts = { r?: [number, number, number]; cast?: boolean; recv?: boolean; parent?: THREE.Object3D };

/**
 * The hall: 24 × 24 m, ceiling 5.6 m. Rows of desks face a big LED screen on a low stage at the window end
 * (-z); the city shows through the glass around it. Players come in through the door at the back (+z), the boss
 * through the side door next to the stage.
 */
export const ROOM = {
  half: 12,
  ceiling: 5.6,
  door: new THREE.Vector3(0, 0, 11.4),
  bossDoor: new THREE.Vector3(-11.4, 0, -7.9),
} as const;
/** The LED wall the whole room looks at (faces +z). */
export const SCREEN = { x: 0, y: 3.5, z: -10.9, w: 6.4, h: 3.6 } as const;
/** The stage in front of the screen: the boss talks here, the podium stands here. */
export const STAGE = { y: 0.3, front: -8.7, back: -11.7, half: 5.2 } as const;

/**
 * Everything in the hall that never changes: shell, window wall over the city, the LED screen and stage,
 * shelves, whiteboard, coffee bar, plants. Repeated parts are instanced to keep draw calls low.
 * Desks, chairs, laptops and people live in table.ts (they change with the number of players).
 */
export function buildRoom(renderer: THREE.WebGLRenderer, q: Quality) {
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new RoomEnvironment(renderer);
  scene.environment = pmrem.fromScene(envScene, 0.04).texture;
  pmrem.dispose();

  const sky = document.createElement('canvas');
  sky.width = 4;
  sky.height = 512;
  const g = sky.getContext('2d')!;
  const paintSky = (stops: THREE.Color[]) => {
    const gr = g.createLinearGradient(0, 0, 0, 512);
    [0, 0.55, 0.75, 1].forEach((at, i) => gr.addColorStop(at, `#${stops[i]!.getHexString()}`));
    g.fillStyle = gr;
    g.fillRect(0, 0, 4, 512);
  };
  paintSky(MOODS[0]!.sky.map((c) => new THREE.Color(c)));
  const skyTex = new THREE.CanvasTexture(sky);
  skyTex.colorSpace = THREE.SRGBColorSpace;
  scene.background = skyTex;
  scene.fog = new THREE.Fog('#DCE6F1', 70, 520);

  const textures: THREE.Texture[] = [skyTex];
  const M = (color: string, roughness = 0.6, metalness = 0) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, envMapIntensity: 0.7 });
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, o: AddOpts = {}) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (o.r) m.rotation.set(...o.r);
    m.castShadow = q.shadows && o.cast !== false;
    m.receiveShadow = q.shadows && o.recv !== false;
    (o.parent ?? scene).add(m);
    return m;
  };
  const RB = (w: number, h: number, d: number, r = 0.02, s = 3) => new RoundedBoxGeometry(w, h, d, s, r);
  /** One InstancedMesh from a list of transforms. */
  const inst = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    items: { p: THREE.Vector3; r?: THREE.Euler; s?: THREE.Vector3; c?: string }[],
    shadows = true,
  ) => {
    const m = new THREE.InstancedMesh(geo, mat, items.length);
    const d = new THREE.Object3D();
    items.forEach((it, i) => {
      d.position.copy(it.p);
      d.rotation.copy(it.r ?? new THREE.Euler());
      d.scale.copy(it.s ?? new THREE.Vector3(1, 1, 1));
      d.updateMatrix();
      m.setMatrixAt(i, d.matrix);
      if (it.c) m.setColorAt(i, new THREE.Color(it.c));
    });
    m.castShadow = m.receiveShadow = q.shadows && shadows;
    scene.add(m);
    return m;
  };
  /** A flat picture from a canvas drawing (posters, whiteboard, signs). */
  const picture = (w: number, h: number, px: number, draw: (x: CanvasRenderingContext2D, W: number, H: number) => void, glow = false) => {
    const c = document.createElement('canvas');
    c.width = px;
    c.height = Math.round((px * h) / w);
    draw(c.getContext('2d')!, c.width, c.height);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    textures.push(t);
    const mat = glow
      ? new THREE.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false })
      : new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 });
    return { geo: new THREE.PlaneGeometry(w, h), mat };
  };
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const H = ROOM.half;
  const C = ROOM.ceiling;

  // ── Shell: floor (warm oak boards), ceiling, walls ──
  {
    const fl = picture(2 * H, 2 * H, 1024, (x, W, Hh) => {
      x.fillStyle = '#C9B9A2';
      x.fillRect(0, 0, W, Hh);
      const plank = W / 48;
      for (let i = 0; i < 48; i++) {
        let y = -rnd() * 200;
        while (y < Hh) {
          const len = 140 + rnd() * 220;
          const v = 196 + Math.floor(rnd() * 22);
          x.fillStyle = `rgb(${v},${v - 14},${v - 34})`;
          x.fillRect(i * plank + 0.5, y, plank - 1, len - 1);
          y += len;
        }
      }
    });
    (fl.mat as THREE.MeshStandardMaterial).roughness = 0.5;
    add(fl.geo, fl.mat, 0, 0, 0, { r: [-Math.PI / 2, 0, 0], cast: false });
  }
  add(new THREE.PlaneGeometry(2 * H, 2 * H), M('#F2F1EE', 0.95), 0, C, 0, { r: [Math.PI / 2, 0, 0], cast: false });
  const wallMat = M('#ECEAE5', 0.9);
  add(new THREE.PlaneGeometry(2 * H, C), wallMat, 0, C / 2, H, { r: [0, Math.PI, 0], cast: false });
  add(new THREE.PlaneGeometry(2 * H, C), wallMat, -H, C / 2, 0, { r: [0, Math.PI / 2, 0], cast: false });
  add(new THREE.PlaneGeometry(2 * H, C), M('#3A2D24', 0.9), H, C / 2, 0, { r: [0, -Math.PI / 2, 0], cast: false });
  // Wood slats on the right wall
  inst(
    new THREE.BoxGeometry(0.045, C, 0.06),
    M('#FFFFFF', 0.7),
    Array.from({ length: 200 }, (_, i) => ({ p: V(H - 0.03, C / 2, -H + 0.06 + i * 0.12), c: i % 3 ? '#B5875C' : '#A97C52' })),
  );
  // Skirting
  const skirt = M('#D9D5CE', 0.6);
  inst(new THREE.BoxGeometry(1, 1, 1), skirt, [
    { p: V(0, 0.05, H - 0.01), s: V(2 * H, 0.1, 0.02) },
    { p: V(-H + 0.01, 0.05, 0), s: V(0.02, 0.1, 2 * H) },
  ]);

  // ── Window wall (z = -H) ──
  const black = M('#1B1C1F', 0.45, 0.4);
  const mullions = [];
  for (let x = -H; x <= H + 0.01; x += 1.6) mullions.push({ p: V(x, C / 2, -H) });
  inst(new THREE.BoxGeometry(0.08, C, 0.1), black, mullions);
  inst(new THREE.BoxGeometry(1, 1, 1), black, [
    { p: V(0, 0.03, -H), s: V(2 * H, 0.06, 0.12) },
    { p: V(0, C - 0.04, -H), s: V(2 * H, 0.08, 0.12) },
    { p: V(0, 3.1, -H), s: V(2 * H, 0.035, 0.08) },
  ]);
  add(
    new THREE.PlaneGeometry(2 * H, C),
    new THREE.MeshPhysicalMaterial({
      color: '#DDEBFA',
      transparent: true,
      opacity: 0.1,
      roughness: 0.02,
      envMapIntensity: 1.2,
      depthWrite: false,
    }),
    0,
    C / 2,
    -H - 0.03,
    { cast: false, recv: false },
  );

  // ── City below ──
  add(new THREE.PlaneGeometry(900, 900), M('#BBC4CC', 1), 0, -90, -300, {
    r: [-Math.PI / 2, 0, 0],
    cast: false,
    recv: false,
  });
  const tones = ['#B7C3CF', '#D3DAE1', '#93A4B6', '#DDD6CA', '#7F95AB', '#C4CCD4', '#6E8399'];
  const blocks = [];
  for (let i = 0; i < 260; i++) {
    const z = -32 - rnd() * 280;
    const x = (rnd() - 0.5) * (180 + -z * 1.4);
    const h = 40 + rnd() * (z > -90 ? 80 : 150);
    const w = 10 + rnd() * 18;
    const d = 10 + rnd() * 18;
    const ry = (rnd() - 0.5) * 0.2;
    if (i < q.city) blocks.push({ p: V(x, -90 + h / 2, z), s: V(w, h, d), r: new THREE.Euler(0, ry, 0), c: tones[i % 7] });
  }
  const cityMat = M('#FFFFFF', 0.45, 0.25);
  cityMat.emissive = new THREE.Color('#FFC77A');
  cityMat.emissiveMap = windowsTexture();
  cityMat.emissiveIntensity = 0;
  inst(new THREE.BoxGeometry(1, 1, 1), cityMat, blocks, false);
  const towers: [number, number, number, number][] = [
    [-38, -72, 190, 18],
    [24, -97, 230, 22],
    [70, -62, 150, 16],
  ];
  const tower = M('#6E8399', 0.12, 0.7);
  towers.forEach(([x, z, h, w]) => add(RB(w, h, w, 2, 2), tower, x, -90 + h / 2, z, { cast: false, recv: false }));

  // ── Light ──
  const hemi = new THREE.HemisphereLight('#EAF3FF', '#B9A88F', 0.6);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#FFF0DC', 3.4);
  sun.position.set(10, 7, -30);
  sun.target.position.set(-0.5, 0, 0.5);
  if (q.shadows) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(q.shadowMap, q.shadowMap);
    Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 1, far: 80 });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
  }
  scene.add(sun, sun.target);
  // Three warm fills: over the desks, over the stage, at the back by the door.
  const fill = new THREE.PointLight('#FFF6EA', 14, 22, 1.4);
  fill.position.set(0, 4.8, -1);
  const fill2 = new THREE.PointLight('#FFF6EA', 5, 16, 1.6);
  fill2.position.set(0, 4.4, 8);
  const fill3 = new THREE.PointLight('#FFF6EA', 6, 14, 1.6);
  fill3.position.set(0, 4.2, -7.2);
  scene.add(fill, fill2, fill3);

  // Ceiling light panels in rows over the desks
  const glow = new THREE.MeshStandardMaterial({ color: '#FFFFFF', emissive: '#FFFFFF', emissiveIntensity: 1.2 });
  const panels = [];
  for (let x = -8; x <= 8; x += 4) for (let z = -8; z <= 9; z += 3.4) panels.push({ p: V(x, C - 0.01, z), s: V(2.4, 0.02, 0.5) });
  inst(new THREE.BoxGeometry(1, 1, 1), glow, panels, false);

  // ── Stage and LED screen ──
  const stageMat = M('#2E3138', 0.55, 0.15);
  add(RB(STAGE.half * 2, STAGE.y, STAGE.front - STAGE.back, 0.02), stageMat, 0, STAGE.y / 2, 0, {}).position.z = (STAGE.front + STAGE.back) / 2;
  add(new THREE.BoxGeometry(STAGE.half * 2 + 0.02, 0.02, 0.05), M('#E9C23B', 0.3, 0.6), 0, STAGE.y - 0.01, STAGE.front + 0.02, { cast: false });
  // Two steps up at the left (boss side)
  inst(RB(0.9, 0.15, 0.35, 0.01), stageMat, [
    { p: V(-STAGE.half - 0.45, 0.075, -9.9) },
    { p: V(-STAGE.half - 0.45, 0.15 + 0.0, -10.25), s: V(1, 2, 1) },
  ]);

  const wallCanvas = document.createElement('canvas');
  wallCanvas.width = 1920;
  wallCanvas.height = 1080;
  const wallTex = new THREE.CanvasTexture(wallCanvas);
  wallTex.colorSpace = THREE.SRGBColorSpace;
  wallTex.anisotropy = 8;
  add(RB(SCREEN.w + 0.24, SCREEN.h + 0.24, 0.16, 0.03), M('#111215', 0.35, 0.4), SCREEN.x, SCREEN.y, SCREEN.z - 0.09, { cast: false });
  add(new THREE.PlaneGeometry(SCREEN.w, SCREEN.h), new THREE.MeshBasicMaterial({ map: wallTex, toneMapped: false }), SCREEN.x, SCREEN.y, SCREEN.z, {
    cast: false,
    recv: false,
  });
  // Truss legs holding the screen
  inst(
    new THREE.BoxGeometry(0.14, SCREEN.y - SCREEN.h / 2 - STAGE.y, 0.14),
    black,
    [-1, 1].map((s) => ({ p: V(s * (SCREEN.w / 2 - 0.4), STAGE.y + (SCREEN.y - SCREEN.h / 2 - STAGE.y) / 2, SCREEN.z - 0.12) })),
  );
  // A lectern for the boss
  add(RB(0.6, 1.1, 0.45, 0.03), M('#F4F3F0', 0.35), -3.9, STAGE.y + 0.55, -9.6);
  add(RB(0.66, 0.04, 0.5, 0.01), M('#2A2B2E', 0.3, 0.3), -3.9, STAGE.y + 1.12, -9.62, { r: [0.25, 0, 0] });

  // ── Back wall: door, sign, neon logo ──
  add(RB(1.6, 2.6, 0.08, 0.02), M('#2A2B2E', 0.5, 0.3), 0, 1.3, H - 0.04);
  add(RB(1.4, 2.45, 0.06, 0.02), M('#8C6A4C', 0.55), 0, 1.225, H - 0.07);
  add(new THREE.CylinderGeometry(0.018, 0.018, 0.18, 10), M('#C9CBCF', 0.25, 0.9), -0.52, 1.05, H - 0.13, { r: [0, 0, Math.PI / 2] });
  {
    const s = picture(0.9, 0.22, 512, (x, W, Hh) => {
      x.fillStyle = '#1B1C1F';
      x.fillRect(0, 0, W, Hh);
      x.fillStyle = '#FFFFFF';
      x.font = '800 60px Manrope, sans-serif';
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.fillText('Talent Hall', W / 2, Hh / 2 + 4);
    });
    add(s.geo, s.mat, 0, 2.85, H - 0.02, { r: [0, Math.PI, 0], cast: false });
  }
  {
    const s = picture(5, 0.95, 1024, (x, W, Hh) => {
      x.clearRect(0, 0, W, Hh);
      x.font = '800 150px Manrope, sans-serif';
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.shadowColor = '#5B8CFF';
      x.shadowBlur = 30;
      x.fillStyle = '#E6EEFF';
      x.fillText('KESTREL LABS', W / 2, Hh / 2 + 6);
      x.shadowBlur = 8;
      x.fillText('KESTREL LABS', W / 2, Hh / 2 + 6);
    }, true);
    add(s.geo, s.mat, -6.2, 3.6, H - 0.02, { r: [0, Math.PI, 0], cast: false, recv: false });
  }
  // A sofa by the door for the waiting candidates
  const sofa = M('#4A5A73', 0.9);
  add(RB(2.2, 0.42, 0.85, 0.12), sofa, 5.2, 0.3, H - 0.6);
  add(RB(2.2, 0.55, 0.22, 0.1), sofa, 5.2, 0.65, H - 0.15);
  inst(RB(0.22, 0.55, 0.85, 0.1), sofa, [{ p: V(4.05, 0.42, H - 0.6) }, { p: V(6.35, 0.42, H - 0.6) }]);

  // ── Left wall (x = -H): the boss's door by the stage, bookshelves, whiteboard, clock ──
  {
    const z = ROOM.bossDoor.z;
    add(RB(0.08, 2.6, 1.5, 0.02), M('#2A2B2E', 0.5, 0.3), -H + 0.04, 1.3, z);
    add(RB(0.06, 2.45, 1.3, 0.02), M('#8C6A4C', 0.55), -H + 0.07, 1.225, z);
    const s = picture(0.9, 0.2, 512, (x, W, Hh) => {
      x.fillStyle = '#8C1D18';
      x.fillRect(0, 0, W, Hh);
      x.fillStyle = '#FFFFFF';
      x.font = '800 54px Manrope, sans-serif';
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.fillText('Head of Talent', W / 2, Hh / 2 + 4);
    });
    add(s.geo, s.mat, -H + 0.03, 2.85, z, { r: [0, Math.PI / 2, 0], cast: false });
  }
  const shelfMat = M('#E9E4DC', 0.7);
  const books: { p: THREE.Vector3; s: THREE.Vector3; c: string; r?: THREE.Euler }[] = [];
  const bookColors = ['#2D5BFF', '#C2442D', '#3FA36B', '#E9A23B', '#1B1C1F', '#8B5CF6', '#F2F1EE', '#6E8399'];
  const shelfZ = [3.6, 5.8, 8.0];
  const shelf = (z0: number) => {
    add(new THREE.BoxGeometry(0.36, 2.4, 2), shelfMat, -H + 0.2, 1.2, z0, { cast: true });
    for (let k = 0; k < 5; k++) {
      const y = 0.08 + k * 0.48;
      let z = z0 - 0.95;
      while (z < z0 + 0.9) {
        const w = 0.035 + rnd() * 0.05;
        const h = 0.24 + rnd() * 0.14;
        if (rnd() < 0.08) {
          z += 0.12;
          continue;
        }
        books.push({
          p: V(-H + 0.24 + rnd() * 0.04, y + 0.03 + h / 2, z + w / 2),
          s: V(0.24, h, w),
          c: bookColors[Math.floor(rnd() * bookColors.length)]!,
          r: rnd() < 0.05 ? new THREE.Euler(0.25, 0, 0) : undefined,
        });
        z += w + 0.004;
      }
    }
  };
  shelfZ.forEach(shelf);
  inst(new THREE.BoxGeometry(1, 1, 1), M('#FFFFFF', 0.75), books);
  inst(
    new THREE.BoxGeometry(0.38, 0.03, 2),
    shelfMat,
    shelfZ.flatMap((z) => [0, 1, 2, 3, 4, 5].map((k) => ({ p: V(-H + 0.2, 0.06 + k * 0.48, z) }))),
  );
  {
    const s = picture(3.2, 1.5, 1280, drawWhiteboard);
    add(RB(3.3, 1.6, 0.04, 0.02), M('#C9CBCF', 0.3, 0.7), -H + 0.03, 1.7, -2.4, { r: [0, Math.PI / 2, 0] });
    add(s.geo, s.mat, -H + 0.06, 1.7, -2.4, { r: [0, Math.PI / 2, 0], cast: false });
    add(new THREE.BoxGeometry(0.12, 0.03, 1.4), M('#C9CBCF', 0.3, 0.7), -H + 0.09, 0.9, -2.4);
  }
  // Wall clock with real hands
  const clock = new THREE.Group();
  clock.position.set(-H + 0.04, 3.4, 0.8);
  clock.rotation.y = Math.PI / 2;
  scene.add(clock);
  add(new THREE.CylinderGeometry(0.4, 0.4, 0.05, 40), M('#1B1C1F', 0.4), 0, 0, 0, { r: [Math.PI / 2, 0, 0], parent: clock });
  add(new THREE.CircleGeometry(0.36, 40), M('#FAFAF8', 0.6), 0, 0, 0.027, { parent: clock, cast: false });
  const ticks = [];
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    ticks.push({ p: V(Math.sin(a) * 0.31, Math.cos(a) * 0.31, 0.03), r: new THREE.Euler(0, 0, -a) });
  }
  const tickMesh = inst(new THREE.BoxGeometry(0.016, 0.05, 0.004), black, ticks, false);
  clock.add(tickMesh);
  const hand = (len: number, w: number, color: string) => {
    const pivot = new THREE.Group();
    pivot.position.z = 0.035;
    clock.add(pivot);
    add(new THREE.BoxGeometry(w, len, 0.006), M(color, 0.5), 0, len / 2 - 0.02, 0, { parent: pivot, cast: false });
    return pivot;
  };
  const hourHand = hand(0.19, 0.024, '#1B1C1F');
  const minHand = hand(0.28, 0.016, '#1B1C1F');
  const secHand = hand(0.3, 0.007, '#C2442D');

  // ── Right wall (x = +H): coffee bar, water cooler, posters ──
  const barZ = 6.2;
  add(RB(0.7, 0.95, 3, 0.03), M('#F4F3F0', 0.35), H - 0.4, 0.475, barZ);
  add(RB(0.74, 0.04, 3.04, 0.015), M('#2A2B2E', 0.3, 0.3), H - 0.4, 0.97, barZ);
  add(RB(0.36, 0.42, 0.34, 0.04), M('#2A2B2E', 0.35, 0.6), H - 0.45, 1.2, barZ - 0.9);
  add(RB(0.2, 0.05, 0.2, 0.02), M('#C9CBCF', 0.25, 0.9), H - 0.4, 1.02, barZ - 0.9);
  inst(
    new THREE.CylinderGeometry(0.042, 0.036, 0.09, 20),
    M('#FAFAF8', 0.25),
    [-0.3, -0.1, 0.1, -0.15, 0.8].map((dz, i) => ({ p: V(H - 0.45 + (i % 2) * 0.12, 1.035, barZ + dz) })),
  );
  add(new THREE.SphereGeometry(0.18, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), M('#FAFAF8', 0.3), H - 0.4, 1.17, barZ + 0.9);
  inst(
    new THREE.SphereGeometry(0.05, 12, 8),
    M('#FFFFFF', 0.5),
    [0, 1, 2, 3, 4].map((k) => ({
      p: V(H - 0.4 + Math.cos(k * 1.3) * 0.08, 1.06 + (k > 2 ? 0.06 : 0.02), barZ + 0.9 + Math.sin(k * 1.3) * 0.08),
      c: ['#E9A23B', '#C2442D', '#3FA36B', '#E9C23B', '#C2442D'][k],
    })),
  );
  add(RB(0.34, 1.0, 0.34, 0.03), M('#E9EAEC', 0.4), H - 0.35, 0.5, barZ + 2.2);
  add(
    new THREE.CylinderGeometry(0.15, 0.15, 0.42, 24),
    new THREE.MeshPhysicalMaterial({ color: '#9CC7FF', transparent: true, opacity: 0.55, roughness: 0.05 }),
    H - 0.35,
    1.22,
    barZ + 2.2,
  );
  const posters: [string, string, string, number][] = [
    ['Typos cost', 'interviews.', '#C2442D', 1.6],
    ['Show,', "don't tell.", '#2D5BFF', -1.6],
    ['Tailor', 'every letter.', '#3FA36B', -4.8],
  ];
  posters.forEach(([a, b, color, z]) => {
    const s = picture(1.3, 1.82, 512, (x, W, Hh) => {
      x.fillStyle = color;
      x.fillRect(0, 0, W, Hh);
      x.fillStyle = 'rgba(255,255,255,.14)';
      x.beginPath();
      x.arc(W * 0.78, Hh * 0.2, W * 0.32, 0, Math.PI * 2);
      x.fill();
      x.fillStyle = '#FFFFFF';
      x.font = '800 78px Manrope, sans-serif';
      x.fillText(a, 36, Hh * 0.62);
      x.fillText(b, 36, Hh * 0.62 + 86);
      x.font = '700 26px Manrope, sans-serif';
      x.fillText('KESTREL LABS · TALENT TEAM', 36, Hh - 40);
    });
    add(RB(1.36, 1.88, 0.03, 0.01), M('#1B1C1F', 0.4), H - 0.07, 2.2, z, { r: [0, -Math.PI / 2, 0] });
    add(s.geo, s.mat, H - 0.09, 2.2, z, { r: [0, -Math.PI / 2, 0], cast: false });
  });

  // ── Plants in the corners (all leaves in 2 instanced meshes) ──
  const leafA: { p: THREE.Vector3; s: THREE.Vector3 }[] = [];
  const leafB: typeof leafA = [];
  const plant = (x: number, z: number, s: number) => {
    add(new THREE.CylinderGeometry(0.24 * s, 0.19 * s, 0.55 * s, 32), M('#2E3033', 0.7), x, 0.275 * s, z);
    add(new THREE.CylinderGeometry(0.015, 0.02, 1.1 * s, 8), M('#5B4634', 0.9), x, 0.9 * s, z);
    for (let i = 0; i < 26; i++) {
      const a = rnd() * Math.PI * 2;
      const r = (0.12 + rnd() * 0.28) * s;
      const y = (1.25 + rnd() * 0.65) * s;
      const k = (0.1 + rnd() * 0.1) * s;
      (i % 2 ? leafA : leafB).push({ p: V(x + Math.cos(a) * r, y, z + Math.sin(a) * r), s: V(k, k * 0.8, k) });
    }
  };
  plant(H - 0.7, -H + 0.8, 1.3);
  plant(-H + 0.8, -H + 0.8, 1.2);
  plant(STAGE.half + 0.7, STAGE.front - 0.4, 0.9);
  plant(-H + 0.7, H - 0.7, 1);
  plant(H - 0.6, H - 0.7, 1);
  plant(2.4, H - 0.5, 0.75);
  plant(H - 0.6, -7.5, 1.1);
  const leafGeo = new THREE.SphereGeometry(1, 14, 10);
  inst(leafGeo, M('#56784D', 0.75), leafA);
  inst(leafGeo, M('#466A40', 0.8), leafB);

  // ── Clouds over the city ──
  const cloudTex = cloudTexture();
  textures.push(cloudTex);
  const cloudMat = new THREE.SpriteMaterial({ map: cloudTex, transparent: true, opacity: 0.85, depthWrite: false, fog: false });
  const clouds = Array.from({ length: 9 }, (_, i) => {
    const c = new THREE.Sprite(cloudMat);
    const w = 70 + rnd() * 90;
    c.scale.set(w, w * 0.32, 1);
    c.position.set(-260 + i * 65 + rnd() * 30, 30 + rnd() * 45, -332 - rnd() * 90);
    scene.add(c);
    return c;
  });

  // ── Confetti for the final ──
  const CONFETTI = q.shadows ? 420 : 180;
  const confettiMesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.04, 0.06),
    new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }),
    CONFETTI,
  );
  const palette = ['#2D5BFF', '#3FD08C', '#FFC233', '#FF6B6B', '#FFFFFF', '#8B5CF6'];
  const bits = Array.from({ length: CONFETTI }, (_, i) => {
    confettiMesh.setColorAt(i, new THREE.Color(palette[i % palette.length]));
    return { p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), alive: false };
  });
  confettiMesh.count = 0;
  confettiMesh.frustumCulled = false;
  scene.add(confettiMesh);
  let confettiLeft = 0;
  const burst = () => {
    confettiLeft = 7;
    // Over the stage and the front rows.
    bits.forEach((b) => {
      b.p.set((rnd() - 0.5) * 12, 3.4 + rnd() * 1.6, STAGE.back + 0.6 + rnd() * 6.5);
      b.v.set((rnd() - 0.5) * 0.4, 0.4 - rnd() * 0.9, (rnd() - 0.5) * 0.4);
      b.r.set(rnd() * 6, rnd() * 6, rnd() * 6);
      b.w.set((rnd() - 0.5) * 9, (rnd() - 0.5) * 9, (rnd() - 0.5) * 9);
      b.alive = true;
    });
    confettiMesh.count = CONFETTI;
  };

  // ── Time of day: 0 morning → 1 sunset → 2 dusk with the city lit up ──
  const tmp = { sky: MOODS[0]!.sky.map(() => new THREE.Color()), c: new THREE.Color(), d: new THREE.Color() };
  let mood = -1;
  const envMats: [THREE.MeshStandardMaterial, number][] = [];
  const seen = new Set<THREE.Material>();
  const collectEnv = (root: THREE.Object3D) =>
    root.traverse((o) => {
      const mat = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (mat && !Array.isArray(mat) && 'envMapIntensity' in mat && !seen.has(mat)) {
        seen.add(mat);
        envMats.push([mat, mat.envMapIntensity]);
      }
    });
  collectEnv(scene);
  let envNow = 1;
  const setMood = (m: number) => {
    if (Math.abs(m - mood) < 0.001) return;
    mood = m;
    const i = Math.min(MOODS.length - 2, Math.floor(m));
    const f = m - i;
    const a = MOODS[i]!;
    const b = MOODS[i + 1]!;
    const mix = (x: string, y: string, out = new THREE.Color()) => out.set(x).lerp(tmp.d.set(y), f);
    const num = (x: number, y: number) => x + (y - x) * f;
    tmp.sky.forEach((c, k) => mix(a.sky[k]!, b.sky[k]!, c));
    paintSky(tmp.sky);
    skyTex.needsUpdate = true;
    mix(a.fog, b.fog, (scene.fog as THREE.Fog).color);
    mix(a.sun, b.sun, sun.color);
    sun.intensity = num(a.sunI, b.sunI);
    sun.position.y = num(a.sunY, b.sunY);
    mix(a.hemi, b.hemi, hemi.color);
    hemi.intensity = num(a.hemiI, b.hemiI);
    fill.intensity = num(a.fillI, b.fillI) * 2.2;
    mix(a.fill, b.fill, fill.color);
    fill2.color.copy(fill.color);
    fill3.color.copy(fill.color);
    fill3.intensity = fill.intensity * 0.45;
    envNow = num(a.env, b.env);
    envMats.forEach(([mat, base]) => (mat.envMapIntensity = base * envNow));
    cityMat.emissiveIntensity = num(a.city, b.city);
    cityMat.color.setScalar(1 - 0.22 * m);
    cloudMat.color.copy(tmp.sky[2]!).lerp(new THREE.Color('#FFFFFF'), 0.5);
    cloudMat.opacity = num(a.clouds, b.clouds);
  };
  setMood(0);

  const dummy = new THREE.Object3D();
  let lastSec = -1;
  /** Per-frame animation: clouds, clock, confetti. */
  const tick = (dt: number) => {
    clouds.forEach((c) => {
      c.position.x += dt * 1.6;
      if (c.position.x > 320) c.position.x = -320;
    });
    const now = new Date();
    const s = now.getSeconds();
    if (s !== lastSec) {
      lastSec = s;
      const m = now.getMinutes() + s / 60;
      secHand.rotation.z = -(s / 60) * Math.PI * 2;
      minHand.rotation.z = -(m / 60) * Math.PI * 2;
      hourHand.rotation.z = -(((now.getHours() % 12) + m / 60) / 12) * Math.PI * 2;
    }
    if (confettiMesh.count > 0) {
      confettiLeft -= dt;
      let any = false;
      bits.forEach((b, i) => {
        if (b.alive) {
          b.v.y = Math.max(-0.9, b.v.y - dt * 0.6);
          b.p.addScaledVector(b.v, dt);
          b.p.x += Math.sin(b.r.y * 2) * dt * 0.15;
          b.r.x += b.w.x * dt;
          b.r.y += b.w.y * dt;
          b.r.z += b.w.z * dt;
          const floor = b.p.z < STAGE.front && Math.abs(b.p.x) < STAGE.half ? STAGE.y + 0.01 : 0.01;
          if (b.p.y <= floor) {
            b.p.y = floor;
            b.v.set(0, 0, 0);
            b.w.set(0, 0, 0);
            b.r.x = -Math.PI / 2;
          }
          any = true;
        }
        dummy.position.copy(b.p);
        dummy.rotation.copy(b.r);
        dummy.scale.setScalar(confettiLeft > 0 ? 1 : Math.max(0, 1 + confettiLeft));
        dummy.updateMatrix();
        confettiMesh.setMatrixAt(i, dummy.matrix);
      });
      confettiMesh.instanceMatrix.needsUpdate = true;
      if (!any || confettiLeft < -1) confettiMesh.count = 0;
    }
  };

  /** Materials added later (table, people) follow the mood's reflections too. */
  const adoptMaterials = (root: THREE.Object3D) => {
    const before = envMats.length;
    collectEnv(root);
    for (let k = before; k < envMats.length; k++) envMats[k]![0].envMapIntensity = envMats[k]![1] * envNow;
  };

  const dispose = () => {
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
      mats.forEach((mat) => mat.dispose());
    });
    scene.environment?.dispose();
    textures.forEach((t) => t.dispose());
    wallTex.dispose();
    cloudMat.dispose();
    cityMat.emissiveMap?.dispose();
  };

  return {
    scene,
    wallCanvas,
    wallTex,
    dispose,
    setMood,
    burst,
    tick,
    adoptMaterials,
  };
}

/** The whiteboard: a hiring funnel doodle and sticky notes. */
function drawWhiteboard(x: CanvasRenderingContext2D, W: number, Hh: number) {
  x.fillStyle = '#FBFBFA';
  x.fillRect(0, 0, W, Hh);
  x.strokeStyle = '#2D5BFF';
  x.lineWidth = 6;
  x.lineCap = 'round';
  x.font = '700 44px "Comic Sans MS", "Marker Felt", cursive';
  x.fillStyle = '#1F3FBF';
  x.fillText('Hiring funnel Q4', 60, 80);
  const stages: [string, number][] = [
    ['312 CVs', 520],
    ['ATS pass: 94', 400],
    ['Phone call: 21', 280],
    ['Interview: 8', 170],
    ['Hired: 2 :)', 80],
  ];
  stages.forEach(([label, w], i) => {
    const y = 120 + i * 92;
    x.strokeRect(330 - w / 2, y, w, 70);
    x.fillText(label, 330 - w / 2 + 16, y + 50);
  });
  x.strokeStyle = '#C2442D';
  x.beginPath();
  x.moveTo(640, 220);
  x.quadraticCurveTo(720, 200, 760, 260);
  x.stroke();
  x.fillStyle = '#C2442D';
  x.fillText('218 lost to', 770, 250);
  x.fillText('bad formatting!!', 770, 300);
  const notes: [string, string, number, number, number][] = [
    ['#FFE27A', 'Quantify\nresults', 820, 360, -0.06],
    ['#FFB3C7', 'No photos\nin tables', 1040, 330, 0.05],
    ['#B8F0C8', 'One page\nfor juniors', 900, 480, 0.04],
    ['#B9D7FF', 'Check\nspelling', 1080, 470, -0.05],
  ];
  notes.forEach(([color, text, nx, ny, r]) => {
    x.save();
    x.translate(nx, ny);
    x.rotate(r);
    x.fillStyle = 'rgba(0,0,0,.12)';
    x.fillRect(6, 8, 170, 150);
    x.fillStyle = color;
    x.fillRect(0, 0, 170, 150);
    x.fillStyle = '#2A2B2E';
    x.font = '700 30px "Comic Sans MS", "Marker Felt", cursive';
    text.split('\n').forEach((l, k) => x.fillText(l, 14, 52 + k * 40));
    x.restore();
  });
}

type Mood = {
  sky: [string, string, string, string];
  fog: string;
  sun: string;
  sunI: number;
  sunY: number;
  hemi: string;
  hemiI: number;
  fillI: number;
  city: number;
  clouds: number;
  /** Reflections of the bright studio environment; low at dusk so the room gets dim. */
  env: number;
  fill: string;
};

/** Round 1 morning, round 2 sunset, round 3 dusk (city windows light up). */
const MOODS: Mood[] = [
  {
    sky: ['#5E9BE6', '#B9D5F3', '#EEF3F8', '#E2E6EA'],
    fog: '#DCE6F1',
    sun: '#FFF0DC',
    sunI: 3.4,
    sunY: 5.2,
    hemi: '#EAF3FF',
    hemiI: 0.6,
    fillI: 6,
    city: 0,
    clouds: 0.85,
    env: 1,
    fill: '#FFF6EA',
  },
  {
    sky: ['#4B66A8', '#E7A387', '#FFD7A8', '#EBD3BF'],
    fog: '#EDCDB4',
    sun: '#FFB27A',
    sunI: 2.8,
    sunY: 2.2,
    hemi: '#FFDCC4',
    hemiI: 0.5,
    fillI: 7,
    city: 0.3,
    clouds: 0.9,
    env: 0.72,
    fill: '#FFE2C4',
  },
  {
    sky: ['#0D1630', '#283866', '#5E5583', '#3A3552'],
    fog: '#2A3050',
    sun: '#9DB4FF',
    sunI: 0.45,
    sunY: 1.2,
    hemi: '#56649A',
    hemiI: 0.28,
    fillI: 9,
    city: 1.3,
    clouds: 0.3,
    env: 0.28,
    fill: '#FFD29A',
  },
];

/** Lit office windows for the city blocks (emissive map). */
function windowsTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 512;
  const x = c.getContext('2d')!;
  x.fillStyle = '#000';
  x.fillRect(0, 0, 128, 512);
  let s = 11;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  // 16 columns × 64 floors of small windows, about half lit.
  for (let row = 0; row < 64; row++)
    for (let col = 0; col < 16; col++) {
      if (r() < 0.5) continue;
      const v = 120 + Math.floor(r() * 135);
      x.fillStyle = `rgb(${v},${v},${v})`;
      x.fillRect(col * 8 + 2, row * 8 + 2, 4, 5);
    }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** A soft cloud puff for the sky sprites. */
function cloudTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const x = c.getContext('2d')!;
  const puff = (cx: number, cy: number, r: number) => {
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, 'rgba(255,255,255,.9)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(cx - r, cy - r, r * 2, r * 2);
  };
  [
    [70, 58, 40],
    [120, 46, 48],
    [170, 58, 40],
    [100, 64, 34],
    [145, 66, 36],
  ].forEach(([a, b, r]) => puff(a!, b!, r!));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
