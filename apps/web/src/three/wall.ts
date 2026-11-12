import type { WallData } from '../store/ui';

/** Draws the wall screen (1024×576): join line in the lobby, live ranking during the game. */
export function drawWall(c: HTMLCanvasElement, wall: WallData) {
  const x = c.getContext('2d');
  if (!x) return;
  x.fillStyle = '#0F1626';
  x.fillRect(0, 0, 1024, 576);
  x.fillStyle = '#8B95A8';
  x.font = '700 26px Manrope, sans-serif';
  x.fillText('KESTREL LABS · TALENT TEAM', 64, 80);
  if (wall.kind === 'join') {
    x.fillStyle = '#FFFFFF';
    x.font = '800 54px Manrope, sans-serif';
    x.fillText('Recruiters wanted', 64, 150);
    x.fillStyle = '#C9D0DC';
    x.font = '700 34px Manrope, sans-serif';
    x.fillText(wall.joinLine, 64, 250);
    return;
  }
  x.fillStyle = '#FFFFFF';
  x.font = '800 54px Manrope, sans-serif';
  x.fillText('Live ranking', 64, 150);
  x.fillStyle = '#8B95A8';
  x.font = '600 26px Manrope, sans-serif';
  x.fillText(wall.subtitle, 64, 196);
  wall.rows.slice(0, 5).forEach((p, k) => {
    const y = 250 + k * 62;
    if (p.me) {
      x.fillStyle = '#2D5BFF';
      x.beginPath();
      x.roundRect(48, y - 42, 928, 56, 14);
      x.fill();
    }
    x.fillStyle = p.me ? '#FFFFFF' : '#C9D0DC';
    x.font = '700 32px Manrope, sans-serif';
    x.fillText(`${k + 1}`, 72, y);
    x.fillText(p.me ? `${p.name} (you)` : p.name, 130, y);
    x.textAlign = 'right';
    x.fillText(String(p.score), 950, y);
    x.textAlign = 'left';
  });
}
