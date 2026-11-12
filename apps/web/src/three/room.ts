import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Quality } from './quality';

type AddOpts = { r?: [number, number, number]; cast?: boolean; recv?: boolean; parent?: THREE.Object3D };

/**
 * The meeting room on a high floor, ported from docs/reference/prototype.html.
 * Repeated parts (mullions, chair parts, leaves, cups, lights) are instanced to keep draw calls low.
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
  const gr = g.createLinearGradient(0, 0, 0, 512);
  gr.addColorStop(0, '#5E9BE6');
  gr.addColorStop(0.55, '#B9D5F3');
  gr.addColorStop(0.75, '#EEF3F8');
  gr.addColorStop(1, '#E2E6EA');
  g.fillStyle = gr;
  g.fillRect(0, 0, 4, 512);
  const skyTex = new THREE.CanvasTexture(sky);
  skyTex.colorSpace = THREE.SRGBColorSpace;
  scene.background = skyTex;
  scene.fog = new THREE.Fog('#DCE6F1', 70, 520);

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
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  // Room shell: 10 m wide, window wall at z = -7, back wall at z = 3, 3.2 m ceiling
  add(new THREE.PlaneGeometry(10, 10), M('#CDC6BC', 0.34), 0, 0, -2, { r: [-Math.PI / 2, 0, 0], cast: false });
  add(new THREE.PlaneGeometry(10, 10), M('#F2F1EE', 0.95), 0, 3.2, -2, { r: [Math.PI / 2, 0, 0], cast: false });
  add(new THREE.PlaneGeometry(10, 3.2), M('#ECEAE5', 0.9), 0, 1.6, 3, { r: [0, Math.PI, 0], cast: false });
  add(new THREE.PlaneGeometry(10, 3.2), M('#ECEAE5', 0.9), -5, 1.6, -2, { r: [0, Math.PI / 2, 0], cast: false });
  add(new THREE.PlaneGeometry(10, 3.2), M('#3A2D24', 0.9), 5, 1.6, -2, { r: [0, -Math.PI / 2, 0], cast: false });
  inst(
    new THREE.BoxGeometry(0.045, 3.2, 0.06),
    M('#FFFFFF', 0.7),
    Array.from({ length: 82 }, (_, i) => ({ p: V(4.97, 1.6, -6.95 + i * 0.12), c: i % 3 ? '#B5875C' : '#A97C52' })),
  );
  add(new THREE.BoxGeometry(5.6, 0.01, 3.2), M('#8E9196', 1), 0, 0.005, -3, { cast: false });

  // Window wall
  const black = M('#1B1C1F', 0.45, 0.4);
  const mullions = [];
  for (let x = -5; x <= 5.01; x += 1.25) mullions.push({ p: V(x, 1.6, -7) });
  inst(new THREE.BoxGeometry(0.06, 3.2, 0.1), black, mullions);
  inst(new THREE.BoxGeometry(1, 1, 1), black, [
    { p: V(0, 0.03, -7), s: V(10, 0.06, 0.12) },
    { p: V(0, 3.16, -7), s: V(10, 0.08, 0.12) },
    { p: V(0, 2.55, -7), s: V(10, 0.035, 0.08) },
  ]);
  add(
    new THREE.PlaneGeometry(10, 3.2),
    new THREE.MeshPhysicalMaterial({
      color: '#DDEBFA',
      transparent: true,
      opacity: 0.1,
      roughness: 0.02,
      envMapIntensity: 1.2,
      depthWrite: false,
    }),
    0,
    1.6,
    -7.03,
    { cast: false, recv: false },
  );

  // City below
  add(new THREE.PlaneGeometry(900, 900), M('#BBC4CC', 1), 0, -90, -300, {
    r: [-Math.PI / 2, 0, 0],
    cast: false,
    recv: false,
  });
  const tones = ['#B7C3CF', '#D3DAE1', '#93A4B6', '#DDD6CA', '#7F95AB', '#C4CCD4', '#6E8399'];
  const blocks = [];
  for (let i = 0; i < 260; i++) {
    const z = -30 - rnd() * 280;
    const x = (rnd() - 0.5) * (160 + -z * 1.4);
    const h = 40 + rnd() * (z > -90 ? 80 : 150);
    const w = 10 + rnd() * 18;
    const d = 10 + rnd() * 18;
    const ry = (rnd() - 0.5) * 0.2;
    // Same random sequence at every tier; lower tiers just keep fewer blocks.
    if (i < q.city) blocks.push({ p: V(x, -90 + h / 2, z), s: V(w, h, d), r: new THREE.Euler(0, ry, 0), c: tones[i % 7] });
  }
  inst(new THREE.BoxGeometry(1, 1, 1), M('#FFFFFF', 0.45, 0.25), blocks, false);
  const towers: [number, number, number, number][] = [
    [-38, -70, 190, 18],
    [24, -95, 230, 22],
    [70, -60, 150, 16],
  ];
  const tower = M('#6E8399', 0.12, 0.7);
  towers.forEach(([x, z, h, w]) => add(RB(w, h, w, 2, 2), tower, x, -90 + h / 2, z, { cast: false, recv: false }));

  // Daylight through the window
  scene.add(new THREE.HemisphereLight('#EAF3FF', '#B9A88F', 0.6));
  const sun = new THREE.DirectionalLight('#FFF0DC', 3.4);
  sun.position.set(7, 5.2, -22);
  sun.target.position.set(-0.5, 0, -1.5);
  if (q.shadows) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(q.shadowMap, q.shadowMap);
    Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 60 });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
  }
  scene.add(sun, sun.target);
  const fill = new THREE.PointLight('#FFF6EA', 6, 9, 2);
  fill.position.set(0, 2.6, -2);
  scene.add(fill);

  // Ceiling light lines + pendant
  const glow = new THREE.MeshStandardMaterial({ color: '#FFFFFF', emissive: '#FFFFFF', emissiveIntensity: 1.2 });
  inst(
    new THREE.BoxGeometry(1, 1, 1),
    glow,
    [
      ...[-5.5, -3, -0.5, 2].map((z) => ({ p: V(0, 3.19, z), s: V(2.4, 0.02, 0.08) })),
      { p: V(0, 2.27, -3), s: V(2.9, 0.01, 0.1) },
    ],
    false,
  );
  add(RB(3, 0.05, 0.14, 0.02), M('#1B1C1F', 0.4, 0.5), 0, 2.3, -3);
  inst(new THREE.CylinderGeometry(0.004, 0.004, 0.9, 6), black, [{ p: V(-1.3, 2.75, -3) }, { p: V(1.3, 2.75, -3) }], false);

  // Meeting table
  add(RB(4.4, 0.06, 1.5, 0.025, 4), M('#F4F3F0', 0.22, 0), 0, 0.75, -3);
  inst(RB(0.1, 0.72, 1.1, 0.02), M('#2A2B2E', 0.4, 0.5), [{ p: V(-1.6, 0.36, -3) }, { p: V(1.6, 0.36, -3) }]);

  // Chairs: 8 chairs × (seat, back, pole, 5 legs) → 4 instanced meshes
  const fabric = M('#3B414A', 0.92);
  const metal = M('#9EA3A9', 0.3, 0.85);
  const seats: { p: THREE.Vector3; r: THREE.Euler }[] = [];
  const backs: typeof seats = [];
  const poles: typeof seats = [];
  const legs: typeof seats = [];
  const chair = (x: number, z: number, ry: number) => {
    const grp = new THREE.Object3D();
    grp.position.set(x, 0, z);
    grp.rotation.y = ry;
    grp.updateMatrixWorld();
    const at = (lx: number, ly: number, lz: number, r = new THREE.Euler()) => {
      const o = new THREE.Object3D();
      o.position.set(lx, ly, lz);
      o.rotation.copy(r);
      grp.add(o);
      o.updateMatrixWorld();
      const p = new THREE.Vector3();
      const qt = new THREE.Quaternion();
      o.matrixWorld.decompose(p, qt, new THREE.Vector3());
      return { p, r: new THREE.Euler().setFromQuaternion(qt) };
    };
    seats.push(at(0, 0.47, 0));
    backs.push(at(0, 0.8, 0.23, new THREE.Euler(-0.12, 0, 0)));
    poles.push(at(0, 0.24, 0));
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      legs.push(at(Math.cos(a) * 0.14, 0.04, Math.sin(a) * 0.14, new THREE.Euler(0, -a, 0)));
    }
  };
  [-1.5, -0.5, 0.5, 1.5].forEach((x) => {
    chair(x + (rnd() - 0.5) * 0.1, -1.9 + rnd() * 0.1, (rnd() - 0.5) * 0.3);
    chair(x + (rnd() - 0.5) * 0.1, -4.1 - rnd() * 0.1, Math.PI + (rnd() - 0.5) * 0.3);
  });
  inst(RB(0.5, 0.08, 0.48, 0.035), fabric, seats);
  inst(RB(0.48, 0.5, 0.07, 0.03), fabric, backs);
  inst(new THREE.CylinderGeometry(0.025, 0.025, 0.38, 12), metal, poles);
  inst(RB(0.3, 0.025, 0.04, 0.01), metal, legs);

  // On the table: laptop, printed CVs (fictional names), cups, carafe
  const alu = M('#C9CBCF', 0.3, 0.75);
  const lap = new THREE.Group();
  lap.position.set(0.7, 0.78, -2.55);
  lap.rotation.y = 0.25;
  scene.add(lap);
  add(RB(0.34, 0.014, 0.24, 0.006), alu, 0, 0, 0, { parent: lap });
  const lid = new THREE.Group();
  lid.position.set(0, 0.007, -0.12);
  lid.rotation.x = -0.28;
  lap.add(lid);
  add(RB(0.34, 0.22, 0.01, 0.006), alu, 0, 0.11, 0, { parent: lid });
  add(
    new THREE.PlaneGeometry(0.31, 0.19),
    new THREE.MeshStandardMaterial({ color: '#1E2B48', emissive: '#2D5BFF', emissiveIntensity: 0.35, roughness: 0.2 }),
    0,
    0.11,
    0.0055,
    { parent: lid, cast: false },
  );
  const cvTex = (name: string, lines: number) => {
    const c = document.createElement('canvas');
    c.width = 420;
    c.height = 594;
    const x = c.getContext('2d')!;
    x.fillStyle = '#FFFFFF';
    x.fillRect(0, 0, 420, 594);
    x.fillStyle = '#0F1626';
    x.font = '800 30px Manrope, sans-serif';
    x.fillText(name, 36, 70);
    x.fillStyle = '#2D5BFF';
    x.fillRect(36, 88, 120, 5);
    x.fillStyle = '#C9CED8';
    for (let i = 0; i < lines; i++) x.fillRect(36, 130 + i * 30, 180 + ((i * 97) % 170), 9);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };
  const papers: [string, number, number, number][] = [
    ['Mei Tanaka', -0.9, -2.7, 0.2],
    ['Omar Siddiqui', -0.35, -3.35, -0.15],
    ['Sofia Marín', -1.5, -3.2, 0.5],
  ];
  papers.forEach(([n, x, z, r]) =>
    add(new THREE.PlaneGeometry(0.21, 0.297), new THREE.MeshStandardMaterial({ map: cvTex(n, 14), roughness: 0.9 }), x, 0.7815, z, {
      r: [-Math.PI / 2, 0, r],
      cast: false,
    }),
  );
  inst(new THREE.CylinderGeometry(0.042, 0.036, 0.09, 28), M('#FAFAF8', 0.25), [
    { p: V(1.3, 0.825, -2.45) },
    { p: V(-1.2, 0.825, -3.6) },
    { p: V(0.2, 0.825, -3.55) },
  ]);
  add(
    new THREE.CylinderGeometry(0.05, 0.06, 0.26, 32),
    new THREE.MeshPhysicalMaterial({ color: '#E8F3FF', transparent: true, opacity: 0.35, roughness: 0.04, envMapIntensity: 1.4 }),
    0.1,
    0.91,
    -3.1,
  );

  // Wall screen
  const wallCanvas = document.createElement('canvas');
  wallCanvas.width = 1024;
  wallCanvas.height = 576;
  const wallTex = new THREE.CanvasTexture(wallCanvas);
  wallTex.colorSpace = THREE.SRGBColorSpace;
  add(RB(2.1, 1.22, 0.05, 0.02), M('#111215', 0.3, 0.4), -4.96, 1.62, -3.2, { r: [0, Math.PI / 2, 0] });
  add(new THREE.PlaneGeometry(2.0, 1.125), new THREE.MeshBasicMaterial({ map: wallTex, toneMapped: false }), -4.93, 1.62, -3.2, {
    r: [0, Math.PI / 2, 0],
    cast: false,
    recv: false,
  });

  // Plants: pots and stems as meshes, all leaves in 2 instanced meshes
  const leafA: { p: THREE.Vector3; s: THREE.Vector3 }[] = [];
  const leafB: typeof leafA = [];
  const plant = (x: number, z: number, s: number) => {
    add(new THREE.CylinderGeometry(0.24 * s, 0.19 * s, 0.55 * s, 40), M('#2E3033', 0.7), x, 0.275 * s, z);
    add(new THREE.CylinderGeometry(0.015, 0.02, 1.1 * s, 8), M('#5B4634', 0.9), x, 0.9 * s, z);
    for (let i = 0; i < 26; i++) {
      const a = rnd() * Math.PI * 2;
      const r = (0.12 + rnd() * 0.28) * s;
      const y = (1.25 + rnd() * 0.65) * s;
      const k = (0.1 + rnd() * 0.1) * s;
      (i % 2 ? leafA : leafB).push({ p: V(x + Math.cos(a) * r, y, z + Math.sin(a) * r), s: V(k, k * 0.8, k) });
    }
  };
  plant(4.25, -6.3, 1);
  plant(-4.3, 2.3, 0.85);
  const leafGeo = new THREE.SphereGeometry(1, 20, 14);
  inst(leafGeo, M('#56784D', 0.75), leafA);
  inst(leafGeo, M('#466A40', 0.8), leafB);

  const dispose = () => {
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
      mats.forEach((mat) => {
        (mat as THREE.MeshStandardMaterial).map?.dispose();
        mat.dispose();
      });
    });
    scene.environment?.dispose();
    skyTex.dispose();
    wallTex.dispose();
  };

  return { scene, wallCanvas, wallTex, dispose };
}
