import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { reducedMotion } from '../lib/motion';
import { useUi } from '../store/ui';
import { FpsProbe, lowerTier, QUALITY } from './quality';
import { BOARD, buildRoom } from './room';
import { createTable } from './table';
import { drawWall } from './wall';

const smooth = (k: number, dt: number) => 1 - Math.exp(-k * dt);

/**
 * The 3D office behind the UI. Plain three.js inside one effect.
 * Cameras: overview (projector orbit), wardrobe (your character by the door), seat (first person at the table).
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
      room.setTableRadius(table.radius());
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

    // Boss and podium cutscenes.
    const runCutscene = () => {
      const c = useUi.getState().cutscene;
      if (c?.kind === 'boss') table.bossEnter();
      else table.bossLeave();
      table.setLabels(c?.kind !== 'boss');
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
      const panel = document.getElementById('panel');
      const away = !panel || ui.panelHidden;
      if (Wd > 760 && !away && ui.cam !== 'seat') {
        const off = panel.offsetWidth * 0.55;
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
    let fov = baseFov();
    let t = 0;
    let last = performance.now();
    let raf = 0;
    let snap = true;

    /** Where the camera should be this frame; returns the field of view. */
    const aim = () => {
      const ui = useUi.getState();
      let wantFov = baseFov();
      const R = table.chairRadius();
      const cut = ui.cutscene;
      if (ui.cam === 'seat' && ui.mySeat !== null) {
        const v = table.view(ui.mySeat);
        wantPos.copy(v.eye);
        const peekFov = (to: THREE.Vector3) =>
          THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(2 * Math.atan2(0.3, wantPos.distanceTo(to))), 14, baseFov());
        if (cut?.kind === 'boss' && table.bossVisible()) wantTarget.copy(table.bossPos()).setY(1.35);
        else if (cut?.kind === 'podium') wantTarget.set(0, 1.1, 0.4);
        else if (ui.look === 'board') wantTarget.set(0, BOARD.y, 0);
        else if (ui.look === 'left' && v.left) {
          if (v.leftLean) wantPos.copy(v.leftLean);
          wantTarget.copy(v.left);
          wantFov = peekFov(v.left);
        } else if (ui.look === 'right' && v.right) {
          if (v.rightLean) wantPos.copy(v.rightLean);
          wantTarget.copy(v.right);
          wantFov = peekFov(v.right);
        } else {
          // Own laptop, aiming a little past it so the table and the room stay in view.
          wantTarget.copy(v.laptop).lerp(tmp.set(0, 1.0, 0), 0.25);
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
        const w = table.wardrobeSpot;
        wantPos.set(w.x + 0.55 + smx * 0.4 * motion, 1.3, w.z + 2.35);
        wantTarget.set(w.x, 0.82, w.z);
      } else if (cut?.kind === 'podium') {
        wantPos.set(0, 1.9, Math.max(3.6, Math.min(R - 1.2, 5.2)));
        wantTarget.set(0, 1.15, 0.35);
      } else if (cut?.kind === 'boss' && table.bossVisible()) {
        // Far side of the table, below the hanging board: he walks from the door straight at the projector.
        const b = table.bossPos();
        wantPos.set(1.1, 1.6, -(R + 1.3));
        wantTarget.set(b.x, 1.4, b.z);
        wantFov = phone() ? 60 : 44;
      } else {
        // Projector: slow orbit around the table, the board in view.
        const a = t * 0.045 * motion + 0.35;
        const dist = R + 3.2;
        wantPos.set(Math.sin(a) * dist - smx * 0.6 * motion, 2.9 + R * 0.28 + smy * 0.3 * motion, Math.cos(a) * dist);
        wantTarget.set(0, 1.25, 0);
        wantFov = phone() ? 66 : 54;
      }
      return wantFov;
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
      ro.disconnect();
      mo.disconnect();
      unsubWall();
      unsubFx();
      unsubPanel();
      unsubTable();
      unsubLook();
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
      aria-label="3D office: a round meeting table on a high floor with a city view"
      role="img"
    />
  );
}
