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

    const camera = new THREE.PerspectiveCamera(window.innerWidth <= 760 ? 62 : 46, 1, 0.05, 1200);
    const base = new THREE.Vector3(3.15, 1.62, 1.85);
    const target = new THREE.Vector3(-0.9, 1.05, -4.3);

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
      camera.position.set(
        base.x + Math.sin(t * 0.09) * 0.18 * drift - smx * 0.35 * drift,
        base.y + Math.sin(t * 0.13) * 0.03 * drift + smy * 0.12 * drift,
        base.z,
      );
      camera.lookAt(target);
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
