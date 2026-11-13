import { HAIR_COLORS, SKINS, CLOTH_COLORS, type Avatar } from '@cv/shared';
import type { WallData } from '../store/ui';

const W = 1280;
const H = 720;

/** A tiny round face for the board rows (skin, hair, shirt colour). */
function miniHead(x: CanvasRenderingContext2D, cx: number, cy: number, r: number, a?: Avatar) {
  if (!a) return;
  x.save();
  x.fillStyle = CLOTH_COLORS[a.topColor] ?? '#2D5BFF';
  x.beginPath();
  x.ellipse(cx, cy + r * 1.25, r * 1.05, r * 0.6, 0, Math.PI, 0);
  x.fill();
  x.fillStyle = SKINS[a.skin] ?? '#E8B48A';
  x.beginPath();
  x.arc(cx, cy, r, 0, Math.PI * 2);
  x.fill();
  if (a.hair !== 'bald') {
    x.fillStyle = HAIR_COLORS[a.hairColor] ?? '#2B2118';
    x.beginPath();
    x.arc(cx, cy - r * 0.12, r * 1.02, Math.PI * 1.05, Math.PI * 1.95);
    x.fill();
  }
  x.fillStyle = '#1B1C1F';
  x.beginPath();
  x.arc(cx - r * 0.35, cy + r * 0.05, r * 0.11, 0, Math.PI * 2);
  x.arc(cx + r * 0.35, cy + r * 0.05, r * 0.11, 0, Math.PI * 2);
  x.fill();
  x.restore();
}

/** Draws the board above the table (1280×720): join code in the lobby, the live ranking during the game. */
export function drawWall(c: HTMLCanvasElement, wall: WallData) {
  const x = c.getContext('2d');
  if (!x) return;
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#131C33');
  g.addColorStop(1, '#0B1020');
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);
  x.fillStyle = '#7F8AA3';
  x.font = '800 30px Manrope, sans-serif';
  x.fillText('KESTREL LABS · TALENT TEAM', 64, 74);
  if (wall.kind === 'join') {
    x.fillStyle = '#FFFFFF';
    x.font = '800 74px Manrope, sans-serif';
    x.fillText('Recruiters wanted', 64, 190);
    x.fillStyle = '#C9D0DC';
    x.font = '700 40px Manrope, sans-serif';
    x.fillText(fit(x, wall.joinLine, W - 128), 64, 270);
    x.fillStyle = '#FFFFFF';
    x.font = '800 220px Manrope, sans-serif';
    x.fillText(wall.code, 64, 560);
    x.fillStyle = '#7F8AA3';
    x.font = '700 34px Manrope, sans-serif';
    x.fillText('room code', 70, 620);
    return;
  }
  x.fillStyle = '#FFFFFF';
  x.font = '800 60px Manrope, sans-serif';
  x.fillText(fit(x, wall.title ?? 'Live ranking', W - 128), 64, 150);
  x.fillStyle = '#8B95A8';
  x.font = '700 32px Manrope, sans-serif';
  x.fillText(fit(x, wall.subtitle, W - 128), 64, 200);
  const rows = wall.rows.slice(0, 5);
  if (!rows.length) {
    x.fillStyle = '#C9D0DC';
    x.font = '700 44px Manrope, sans-serif';
    x.fillText('No scores yet', 64, 330);
  }
  rows.forEach((p, k) => {
    const y = 290 + k * 88;
    const medal = ['#E9C23B', '#C9D0DC', '#D08A4E'][k];
    x.fillStyle = p.me ? '#2D5BFF' : k === 0 ? 'rgba(233,194,59,.16)' : 'rgba(255,255,255,.06)';
    x.beginPath();
    x.roundRect(48, y - 58, W - 96, 76, 18);
    x.fill();
    x.fillStyle = medal ?? '#C9D0DC';
    x.font = '800 46px Manrope, sans-serif';
    x.fillText(`${k + 1}`, 76, y);
    miniHead(x, 170, y - 22, 24, p.avatar);
    x.fillStyle = '#FFFFFF';
    x.fillText(fit(x, p.me ? `${p.name} (you)` : p.name, 640), p.avatar ? 214 : 140, y);
    x.textAlign = 'right';
    x.fillText(String(p.score), W - 80, y);
    if (p.delta) {
      x.font = '800 34px Manrope, sans-serif';
      x.fillStyle = p.delta > 0 ? '#3FD08C' : '#FF6B6B';
      x.fillText(`${p.delta > 0 ? '▲' : '▼'}${Math.abs(p.delta)}`, W - 290, y);
    }
    x.textAlign = 'left';
  });
}

/** Shortens text with "…" so it fits in maxWidth px. */
function fit(x: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (x.measureText(text).width <= maxWidth) return text;
  let t = text;
  while (t.length > 1 && x.measureText(`${t}…`).width > maxWidth) t = t.slice(0, -1);
  return `${t}…`;
}
