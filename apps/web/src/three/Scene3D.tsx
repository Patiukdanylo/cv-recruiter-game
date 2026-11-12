import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { reducedMotion } from '../lib/motion';
import { useUi } from '../store/ui';
import { FpsProbe, lowerTier, QUALITY } from './quality';
import { buildRoom } from './room';
import { drawWall } from './wall';

/**
 * The 3D meeting room behind the UI. Plain three.js (imperative port of the prototype) inside one effect.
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
    const redrawWall = () => {
      drawWall(room.wallCanvas, useUi.getState().wall);
      room.wallTex.needsUpdate = true;
    };
    redrawWall();
    void document.fonts?.ready.then(redrawWall);
    const unsubWall = useUi.subscribe((s, prev) => s.wall !== prev.wall && redrawWall());

    const unsubFx = useUi.subscribe((s, prev) => {
      if (s.flash && s.flash !== prev.flash) room.flash(s.flash.ok);
      if (s.celebrate !== prev.celebrate && s.celebrate > 0 && !reducedMotion()) room.burst();
    });
    // A burst asked for just before this canvas existed (tier change, late mount).
    const asked = useUi.getState().celebrate;
    if (asked > 0 && asked > performance.now() - 4000 && !reducedMotion()) room.burst();

    const camera = new THREE.PerspectiveCamera(window.innerWidth <= 760 ? 62 : 46, 1, 0.05, 1200);
    const base = new THREE.Vector3(3.15, 1.62, 1.85);
    const target = new THREE.Vector3(-0.9, 1.05, -4.3);
    // Wall-screen view: the screen sits left of centre so the host's side panel doesn't cover it.
    const wallBase = new THREE.Vector3(-1.75, 1.66, -2.35);
    const wallTarget = new THREE.Vector3(-4.93, 1.6, -3.95);
    const camPos = new THREE.Vector3();
    const camTarget = new THREE.Vector3();
    let focusK = useUi.getState().focus === 'wall' ? 1 : 0;
    let mood = useUi.getState().mood;
    room.setMood(mood);

    // Shift the room so its focus stays visible next to (laptop) or above (phone) the glass panel.
    const size = () => {
      const W = window.innerWidth;
      const H = window.innerHeight;
      renderer.setSize(W, H, false);
      const panel = document.getElementById('panel');
      const away = !panel || useUi.getState().panelHidden;
      if (W > 760 && !away) {
        const off = panel.offsetWidth * 0.55;
        camera.aspect = (W + off) / H;
        camera.setViewOffset(W + off, H, off, 0, W, H);
      } else if (W <= 760 && !away) {
        const off = panel.offsetHeight * 0.75;
        camera.aspect = W / (H + off);
        camera.setViewOffset(W, H + off, 0, off, W, H);
      } else {
        camera.aspect = W / H;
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
    // The panel mounts/unmounts with routes; watch for it.
    const mo = new MutationObserver(() => {
      observePanel();
      size();
    });
    mo.observe(document.getElementById('root') ?? document.body, { childList: true, subtree: true });
    const unsubPanel = useUi.subscribe((s, prev) => s.panelHidden !== prev.panelHidden && setTimeout(size, 420));

    let mx = 0;
    let my = 0;
    let smx = 0;
    let smy = 0;
    const onMove = (e: PointerEvent) => {
      mx = e.clientX / window.innerWidth - 0.5;
      my = e.clientY / window.innerHeight - 0.5;
    };
    window.addEventListener('pointermove', onMove, { passive: true });

    // Too slow → drop a tier (this effect reruns); already lowest and still very slow → CSS fallback.
    // Only counts while the page is visible and focused, so a throttled background tab can't switch 3D off.
    const probe = new FpsProbe(2000, 3000, (fps) => {
      console.info(`[3d] tier=${tier} fps=${fps.toFixed(0)} calls=${renderer.info.render.calls}`);
      if (fps >= 30 || document.hidden || !document.hasFocus()) return;
      const next = lowerTier(tier);
      if (next) useUi.getState().set({ tier: next });
      else if (fps < 12) useUi.getState().set({ room3d: 'off' });
    });

    const drift = reducedMotion() ? 0 : 1;
    let t = 0;
    let last = performance.now();
    let raf = 0;
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      t += dt;
      smx += (mx - smx) * 0.04;
      smy += (my - smy) * 0.04;
      const ui = useUi.getState();
      // Ease the camera between the table and the wall screen (smoothstep), and the light towards the round's mood.
      const want = ui.focus === 'wall' ? 1 : 0;
      focusK += Math.sign(want - focusK) * Math.min(Math.abs(want - focusK), dt * (drift ? 0.55 : 10));
      const k = focusK * focusK * (3 - 2 * focusK);
      mood += Math.sign(ui.mood - mood) * Math.min(Math.abs(ui.mood - mood), dt * (drift ? 0.25 : 10));
      room.setMood(mood);
      room.tick(dt * drift);
      camPos.lerpVectors(base, wallBase, k);
      camTarget.lerpVectors(target, wallTarget, k);
      camera.position.set(
        camPos.x + Math.sin(t * 0.09) * 0.18 * drift * (1 - k) - smx * 0.35 * drift,
        camPos.y + Math.sin(t * 0.13) * 0.03 * drift + smy * 0.12 * drift,
        camPos.z + smx * 0.2 * drift * k,
      );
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
      document.removeEventListener('visibilitychange', onVisible);
      canvas.removeEventListener('webglcontextlost', onLost);
      ro.disconnect();
      mo.disconnect();
      unsubWall();
      unsubFx();
      unsubPanel();
      room.dispose();
      renderer.dispose();
    };
  }, [tier]);

  return (
    <canvas
      key={tier}
      ref={canvasRef}
      className="fixed inset-0 z-0 block h-full w-full"
      aria-label="3D meeting room on a high floor with a city view"
      role="img"
    />
  );
}
