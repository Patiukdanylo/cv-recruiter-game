import { useEffect, useRef } from 'react';
import { reducedMotion } from '../lib/motion';
import { SwacLogo } from './SwacLogo';

const WIDTH = 240;
const HEIGHT = 46;
const SPEED = 110; // px per second

/** One SWAC logo drifting behind the quiz and bouncing off the screen edges, like an old DVD player. */
export function BouncingLogo() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let x = Math.random() * Math.max(1, window.innerWidth - WIDTH);
    let y = Math.random() * Math.max(1, window.innerHeight - HEIGHT);
    let vx = SPEED;
    let vy = SPEED * 0.7;
    const draw = () => (el.style.transform = `translate(${x}px, ${y}px)`);
    draw();
    if (reducedMotion()) return;
    let last = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const maxX = Math.max(0, window.innerWidth - WIDTH);
      const maxY = Math.max(0, window.innerHeight - HEIGHT);
      x += vx * dt;
      y += vy * dt;
      if (x <= 0 || x >= maxX) vx = x <= 0 ? Math.abs(vx) : -Math.abs(vx);
      if (y <= 0 || y >= maxY) vy = y <= 0 ? Math.abs(vy) : -Math.abs(vy);
      x = Math.min(maxX, Math.max(0, x));
      y = Math.min(maxY, Math.max(0, y));
      draw();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <div ref={ref} className="bounce-logo" aria-hidden="true">
      <SwacLogo height={HEIGHT} />
    </div>
  );
}
