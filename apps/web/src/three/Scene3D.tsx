import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { reducedMotion } from '../lib/motion';
import { useUi } from '../store/ui';
import { FpsProbe, lowerTier, QUALITY } from './quality';
import { buildRoom, SCREEN, STAGE } from './room';
import { createTable, type ScreenSpot } from './table';
import { drawWall } from './wall';

const smooth = (k: number, dt: number) => 1 - Math.exp(-k * dt);

/**
 * The 3D office behind the UI. Plain three.js inside one effect.
 * Cameras: overview (projector, the big screen over the rows), wardrobe (your character at the back), seat
 * (first person at your desk; the quiz panel is projected onto your laptop or tablet screen).
 * Falls back to the CSS gradient (ui.room3d = 'off') if WebGL fails or stays too slow at the lowest tier.
 */
export default function Scene3D() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tier = useUi((s) => s.tier);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const q = QUALITY[tier];
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: q.antialias, powerPreference: 'high-performance' });
    } catch (e) {
      console.warn('3D unavailable', e);
      useUi.getState().set({ room3d: 'off' });
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.dpr));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.9;
    renderer.shadowMap.enabled = q.shadows;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const room = buildRoom(renderer, q);
    const table = createTable(room.scene, q, room.adoptMaterials);
    const syncTable = () => {
      const ui = useUi.getState();
      table.update(ui.table, { seat: ui.mySeat, avatar: ui.myAvatar, wardrobe: ui.cam === 'wardrobe' });
    };
    syncTable();
    const unsubTable = useUi.subscribe((s, p) => {
      if (s.table !== p.table || s.mySeat !== p.mySeat || s.myAvatar !== p.myAvatar || s.cam !== p.cam) syncTable();
    });

    const redrawWall = () => {
      drawWall(room.wallCanvas, useUi.getState().wall);
      room.wallTex.needsUpdate = true;
    };
    redrawWall();
    void document.fonts?.ready.then(redrawWall);
    const unsubWall = useUi.subscribe((s, prev) => s.wall !== prev.wall && redrawWall());

    // Name tags: off while the boss talks (they'd cover him) and in first person (they float in front of you).
    const syncLabels = () => {
      const ui = useUi.getState();
      table.setLabels(ui.cutscene?.kind !== 'boss' && ui.cam !== 'seat');
    };
    syncLabels();
    const unsubLabels = useUi.subscribe((s, prev) => s.cam !== prev.cam && syncLabels());
    // Boss and podium cutscenes.
    const runCutscene = () => {
      const c = useUi.getState().cutscene;
      if (c?.kind === 'boss') table.bossEnter();
      else table.bossLeave();
      syncLabels();
      if (c?.kind === 'podium') table.showPodium(c.names);
    };
    if (useUi.getState().cutscene) runCutscene();
    const unsubFx = useUi.subscribe((s, prev) => {
      if (s.cutscene !== prev.cutscene) {
        if (prev.cutscene?.kind === 'podium' && s.cutscene?.kind !== 'podium') table.hidePodium();
        runCutscene();
      }
      if (s.celebrate !== prev.celebrate && s.celebrate > 0 && !reducedMotion()) room.burst();
    });
    const asked = useUi.getState().celebrate;
    if (asked > 0 && asked > performance.now() - 4000 && !reducedMotion()) room.burst();

    const phone = () => window.innerWidth <= 760;
    const baseFov = () => (phone() ? 64 : 50);
    const camera = new THREE.PerspectiveCamera(baseFov(), 1, 0.05, 1200);
    let mood = useUi.getState().mood;
    room.setMood(mood);

    // Keep the focus visible next to (laptop) or above (phone) the glass panel. In first person on a laptop
    // the panel sits in the middle like the laptop's screen, so no shift.
    const size = () => {
      const Wd = window.innerWidth;
      const Hd = window.innerHeight;
      renderer.setSize(Wd, Hd, false);
      const ui = useUi.getState();
      // Players: the quiz panel. Projector: the host's side column.
      const panel = document.getElementById('panel') ?? document.querySelector<HTMLElement>('[data-side-panel]');
      const away = !panel || ui.panelHidden || ui.cam === 'seat';
      if (Wd > 760 && !away) {
        // Centre the view in the free space left of the panel.
        const off = panel.offsetWidth + 40;
        camera.aspect = (Wd + off) / Hd;
        camera.setViewOffset(Wd + off, Hd, off, 0, Wd, Hd);
      } else if (Wd <= 760 && !away) {
        const off = panel.offsetHeight * 0.75;
        camera.aspect = Wd / (Hd + off);
        camera.setViewOffset(Wd, Hd + off, 0, off, Wd, Hd);
      } else {
        camera.aspect = Wd / Hd;
        camera.clearViewOffset();
      }
      camera.updateProjectionMatrix();
    };
    size();
    window.addEventListener('resize', size);
    const ro = new ResizeObserver(size);
    const observePanel = () => {
      const p = document.getElementById('panel');
      if (p) ro.observe(p);
    };
    observePanel();
    const mo = new MutationObserver(() => {
      observePanel();
      size();
    });
    mo.observe(document.getElementById('root') ?? document.body, { childList: true, subtree: true });
    const unsubPanel = useUi.subscribe(
      (s, prev) => (s.panelHidden !== prev.panelHidden || s.cam !== prev.cam) && setTimeout(size, 420),
    );

    // Mouse parallax (overview) and drag-to-look (first person).
    let mx = 0;
    let my = 0;
    let smx = 0;
    let smy = 0;
    const drag = { on: false, x: 0, y: 0, yaw: 0, pitch: 0 };
    const onMove = (e: PointerEvent) => {
      mx = e.clientX / window.innerWidth - 0.5;
      my = e.clientY / window.innerHeight - 0.5;
      if (drag.on) {
        drag.yaw = THREE.MathUtils.clamp(drag.yaw - (e.clientX - drag.x) * 0.005, -1.6, 1.6);
        drag.pitch = THREE.MathUtils.clamp(drag.pitch - (e.clientY - drag.y) * 0.004, -0.6, 0.7);
        drag.x = e.clientX;
        drag.y = e.clientY;
      }
    };
    const onDown = (e: PointerEvent) => {
      if (useUi.getState().cam !== 'seat') return;
      drag.on = true;
      drag.x = e.clientX;
      drag.y = e.clientY;
    };
    const onUp = () => (drag.on = false);
    window.addEventListener('pointermove', onMove, { passive: true });
    canvas.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', onUp);
    const unsubLook = useUi.subscribe((s, prev) => {
      if (s.look !== prev.look || s.cam !== prev.cam) {
        drag.yaw = 0;
        drag.pitch = 0;
      }
    });

    const probe = new FpsProbe(2000, 3000, (fps) => {
      console.info(`[3d] tier=${tier} fps=${fps.toFixed(0)} calls=${renderer.info.render.calls}`);
      if (fps >= 30 || document.hidden || !document.hasFocus()) return;
      const next = lowerTier(tier);
      if (next) useUi.getState().set({ tier: next });
      else if (fps < 12) useUi.getState().set({ room3d: 'off' });
    });

    const motion = reducedMotion() ? 0 : 1;
    const camPos = new THREE.Vector3(0, 6, 12);
    const camTarget = new THREE.Vector3(0, 1.2, 0);
    const wantPos = new THREE.Vector3();
    const wantTarget = new THREE.Vector3();
    const tmp = new THREE.Vector3();
    const tmp2 = new THREE.Vector3();
    const tmp3 = new THREE.Vector3();
    const tmp4 = new THREE.Vector3();
    let fov = baseFov();
    let t = 0;
    let last = performance.now();
    let raf = 0;
    let snap = true;

    /** Camera straight in front of a screen so it fills `fill` of the view width (and fits the height). */
    const faceScreen = (spot: ScreenSpot, fill: number, fovDeg: number, lift: number) => {
      const m = spot.matrix.elements;
      const centre = tmp2.setFromMatrixPosition(spot.matrix);
      const normal = tmp3.set(m[8]!, m[9]!, m[10]!).normalize();
      const up = tmp4.set(m[4]!, m[5]!, m[6]!).normalize();
      const tanH = Math.tan(THREE.MathUtils.degToRad(fovDeg) / 2);
      const aspect = window.innerWidth / window.innerHeight;
      const d = Math.max(spot.w / (2 * fill * tanH * aspect), spot.h / (2 * (phone() ? 0.9 : 0.96) * tanH));
      // `lift` shifts the view down so a bit of keyboard / hands shows under the screen.
      centre.addScaledVector(up, -lift * spot.h);
      wantPos.copy(centre).addScaledVector(normal, d);
      wantTarget.copy(centre);
    };

    /** Where the camera should be this frame; returns the field of view. */
    const aim = () => {
      const ui = useUi.getState();
      let wantFov = baseFov();
      const cut = ui.cutscene;
      const narrow = phone();
      if (ui.cam === 'seat' && ui.mySeat !== null) {
        const v = table.view(ui.mySeat);
        wantPos.copy(v.eye);
        const peekFov = (to: THREE.Vector3) =>
          THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(2 * Math.atan2(0.3, wantPos.distanceTo(to))), 14, baseFov());
        if (cut?.kind === 'boss' && table.bossVisible()) {
          const b = table.bossPos();
          wantTarget.set(b.x * 0.85, b.y + 1.4, b.z);
          wantFov = narrow ? 48 : 32;
        } else if (cut?.kind === 'podium') {
          wantTarget.set(0, STAGE.y + 1.3, -9.5);
          wantFov = narrow ? 56 : 38;
        } else if (ui.look === 'board') {
          // Up at the big screen, zoomed so it fills the view.
          wantTarget.set(SCREEN.x, SCREEN.y, SCREEN.z);
          const dist = wantPos.distanceTo(wantTarget);
          const aspect = window.innerWidth / window.innerHeight;
          const byW = 2 * Math.atan(SCREEN.w / 2 / 0.92 / dist / aspect);
          const byH = 2 * Math.atan(SCREEN.h / 2 / 0.86 / dist);
          wantFov = THREE.MathUtils.radToDeg(Math.max(byW, byH));
        } else if (ui.look === 'left' && v.left) {
          if (v.leftLean) wantPos.copy(v.leftLean);
          wantTarget.copy(v.left);
          wantFov = peekFov(v.left);
        } else if (ui.look === 'right' && v.right) {
          if (v.rightLean) wantPos.copy(v.rightLean);
          wantTarget.copy(v.right);
          wantFov = peekFov(v.right);
        } else {
          // My own screen, head-on, filling the view: the quiz panel is drawn onto it.
          faceScreen(table.myScreen(ui.mySeat), narrow ? 0.94 : 0.96, wantFov, narrow ? 0.04 : 0.03);
        }
        // Drag to look around (rotate the view direction around the eye).
        if (drag.yaw || drag.pitch) {
          tmp.subVectors(wantTarget, wantPos);
          const len = tmp.length();
          const yaw = Math.atan2(tmp.x, tmp.z) + drag.yaw;
          const pitch = THREE.MathUtils.clamp(Math.asin(tmp.y / len) + drag.pitch, -1.2, 1.2);
          wantTarget
            .set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
            .multiplyScalar(len)
            .add(wantPos);
        }
      } else if (ui.cam === 'wardrobe') {
        // At the back of the hall, looking at your character with the rows and the screen behind.
        const w = table.wardrobeSpot;
        wantPos.set(w.x + 0.5 + smx * 0.35 * motion, 1.3, w.z + 2.6);
        wantTarget.set(w.x, 0.95, w.z);
      } else if (cut?.kind === 'podium') {
        wantPos.set(smx * 0.4 * motion, 2.1, -4.4);
        wantTarget.set(0, STAGE.y + 1.2, -9.5);
        wantFov = narrow ? 62 : 46;
      } else if (cut?.kind === 'boss' && table.bossVisible()) {
        // Over the front row: the boss on the stage next to the big screen.
        const b = table.bossPos();
        wantPos.set(-0.6 + smx * 0.3 * motion, 2.3, -4.3);
        wantTarget.set(b.x * 0.75, b.y + 1.35, b.z);
        wantFov = narrow ? 58 : 40;
      } else {
        // Projector: from above the middle rows, the big screen large with the class below. A slow drift
        // keeps it alive; it never orbits into walls or the ceiling.
        const drift = Math.sin(t * 0.05) * motion;
        wantPos.set(drift * 1.2 - smx * 0.5 * motion, 3.35 + smy * 0.2 * motion, 1.2);
        wantTarget.set(drift * 0.4, 2.45, -9.4);
        wantFov = narrow ? 64 : 48;
      }
      return wantFov;
    };

    /** Draws the quiz panel onto my laptop / tablet screen: projects its corners and sets a CSS homography. */
    const corner = new THREE.Vector3();
    let lastTransform = '';
    let lastSize = '';
    const projectPanel = () => {
      const ui = useUi.getState();
      const panel = document.getElementById('panel');
      if (!panel) return;
      const on = ui.cam === 'seat' && ui.mySeat !== null;
      if (!on) {
        if (lastTransform || lastSize) {
          panel.style.transform = '';
          panel.style.width = '';
          panel.style.height = '';
          panel.style.visibility = '';
          lastTransform = lastSize = '';
        }
        return;
      }
      const spot = table.myScreen(ui.mySeat!);
      const Wd = window.innerWidth;
      const Hd = window.innerHeight;
      const tablet = phone();
      // Fixed CSS design size: projected width at rest divided by a comfortable zoom.
      const restW = Wd * (tablet ? 0.94 : 0.96);
      const designW = Math.round(tablet ? THREE.MathUtils.clamp(restW, 300, 430) : THREE.MathUtils.clamp(restW / 1.32, 640, 980));
      const designH = Math.round(designW / (spot.w / spot.h));
      const sizeKey = `${designW}x${designH}`;
      if (sizeKey !== lastSize) {
        panel.style.width = `${designW}px`;
        panel.style.height = `${designH}px`;
        lastSize = sizeKey;
      }
      const pts: [number, number][] = [];
      const local: [number, number][] = [
        [-spot.w / 2, spot.h / 2],
        [spot.w / 2, spot.h / 2],
        [spot.w / 2, -spot.h / 2],
        [-spot.w / 2, -spot.h / 2],
      ];
      for (const [x, y] of local) {
        corner.set(x, y, 0).applyMatrix4(spot.matrix);
        const inView = corner.clone().applyMatrix4(camera.matrixWorldInverse);
        if (inView.z > -camera.near) {
          if (panel.style.visibility !== 'hidden') panel.style.visibility = 'hidden';
          return;
        }
        corner.project(camera);
        pts.push([((corner.x + 1) / 2) * Wd, ((1 - corner.y) / 2) * Hd]);
      }
      if (panel.style.visibility === 'hidden') panel.style.visibility = '';
      const css = homography(designW, designH, pts);
      if (css !== lastTransform) {
        panel.style.transform = css;
        lastTransform = css;
      }
    };

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      t += dt;
      smx += (mx - smx) * 0.04;
      smy += (my - smy) * 0.04;
      const ui = useUi.getState();
      mood += Math.sign(ui.mood - mood) * Math.min(Math.abs(ui.mood - mood), dt * (motion ? 0.25 : 10));
      room.setMood(mood);
      room.tick(dt);
      table.tick(dt);
      const wantFov = aim();
      camPos.lerp(wantPos, snap || !motion ? 1 : smooth(3.2, dt));
      camTarget.lerp(wantTarget, snap || !motion ? 1 : smooth(4.5, dt));
      snap = false;
      fov += (wantFov - fov) * (motion ? smooth(4, dt) : 1);
      if (Math.abs(camera.fov - fov) > 0.01) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
      camera.position.copy(camPos);
      camera.lookAt(camTarget);
      camera.updateMatrixWorld();
      table.setDevice(phone() ? 'tablet' : 'laptop', ui.cam === 'seat');
      projectPanel();
      renderer.render(room.scene, camera);
      probe.tick(now);
      if (!document.hidden) raf = requestAnimationFrame(frame);
    };
    const onVisible = () => {
      if (document.hidden) return;
      cancelAnimationFrame(raf);
      last = performance.now();
      probe.reset();
      raf = requestAnimationFrame(frame);
    };
    document.addEventListener('visibilitychange', onVisible);
    const onLost = (e: Event) => {
      e.preventDefault();
      useUi.getState().set({ room3d: 'off' });
    };
    canvas.addEventListener('webglcontextlost', onLost);
    raf = requestAnimationFrame(frame);
    document.body.classList.add('has3d');

    return () => {
      cancelAnimationFrame(raf);
      document.body.classList.remove('has3d');
      window.removeEventListener('resize', size);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointerdown', onDown);
      document.removeEventListener('visibilitychange', onVisible);
      canvas.removeEventListener('webglcontextlost', onLost);
      const panel = document.getElementById('panel');
      if (panel) {
        panel.style.transform = '';
        panel.style.width = '';
        panel.style.height = '';
        panel.style.visibility = '';
      }
      ro.disconnect();
      mo.disconnect();
      unsubWall();
      unsubFx();
      unsubPanel();
      unsubTable();
      unsubLook();
      unsubLabels();
      table.dispose();
      room.dispose();
      renderer.dispose();
    };
  }, [tier]);

  return (
    <canvas
      key={tier}
      ref={canvasRef}
      className="fixed inset-0 z-0 block h-full w-full touch-none"
      aria-label="3D hall: rows of desks facing a big screen, with a city view"
      role="img"
    />
  );
}

/**
 * CSS transform that maps a w×h element (transform-origin 0 0) onto four screen points (TL, TR, BR, BL).
 * Uses a plain 2D matrix when the quad is (nearly) a parallelogram, so text stays crisp.
 */
function homography(w: number, h: number, p: [number, number][]) {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = p as [[number, number], [number, number], [number, number], [number, number]];
  const dx1 = x1 - x2;
  const dx2 = x3 - x2;
  const dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2;
  const dy2 = y3 - y2;
  const dy3 = y0 - y1 + y2 - y3;
  let g = 0;
  let k = 0;
  if (Math.abs(dx3) > 0.5 || Math.abs(dy3) > 0.5) {
    const det = dx1 * dy2 - dx2 * dy1;
    g = (dx3 * dy2 - dx2 * dy3) / det;
    k = (dx1 * dy3 - dx3 * dy1) / det;
  }
  const a = (x1 - x0 + g * x1) / w;
  const b = (x3 - x0 + k * x3) / h;
  const d = (y1 - y0 + g * y1) / w;
  const e = (y3 - y0 + k * y3) / h;
  const r = (n: number) => +n.toFixed(6);
  if (!g && !k) return `matrix(${r(a)}, ${r(d)}, ${r(b)}, ${r(e)}, ${r(x0)}, ${r(y0)})`;
  return `matrix3d(${[a, d, 0, g / w, b, e, 0, k / h, 0, 0, 1, 0, x0, y0, 0, 1].map(r).join(', ')})`;
}
