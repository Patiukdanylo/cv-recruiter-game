import { useEffect } from 'react';
import { useUi, type Look } from '../store/ui';

const KEYS: Record<string, Look> = { q: 'left', e: 'right', w: 'board', s: 'laptop' };
const LABEL: Record<Look, string> = { left: 'Left neighbour', right: 'Right neighbour', board: 'Big screen', laptop: 'My laptop' };
const myDevice = () => (window.innerWidth <= 760 ? 'tablet' : 'laptop');

/**
 * First-person head turns while seated: Q / E peek at a neighbour's laptop, W looks up at the big screen, S back
 * to your own laptop (tablet on a phone). The quiz stays on your device, so looking away takes it out of view.
 */
export function LookControls() {
  const look = useUi((s) => s.look);
  const cam = useUi((s) => s.cam);
  const room3d = useUi((s) => s.room3d);
  const active = cam === 'seat' && room3d === 'on';

  const go = (next: Look) => {
    const target = useUi.getState().look === next && next !== 'laptop' ? 'laptop' : next;
    useUi.getState().set({ look: target, panelHidden: target !== 'laptop' });
  };

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const next = KEYS[e.key.toLowerCase()];
      if (next) {
        e.preventDefault();
        go(next);
      } else if (e.key === 'Escape' && useUi.getState().look !== 'laptop') go('laptop');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active]);

  // Leaving the seat view puts your head (and the panel) back.
  useEffect(() => {
    if (!active && useUi.getState().look !== 'laptop') useUi.getState().set({ look: 'laptop', panelHidden: false });
  }, [active]);

  if (!active) return null;
  return (
    <nav className="look-bar" aria-label="Look around">
      {(['left', 'board', 'right'] as const).map((l) => (
        <button
          key={l}
          type="button"
          className={`look-btn ${look === l ? 'on' : ''}`}
          aria-pressed={look === l}
          onClick={() => go(l)}
          data-testid={`look-${l}`}
        >
          <kbd>{l === 'left' ? 'Q' : l === 'right' ? 'E' : 'W'}</kbd>
          {LABEL[l]}
        </button>
      ))}
      {look !== 'laptop' && (
        <button type="button" className="look-btn back" onClick={() => go('laptop')}>
          <kbd>S</kbd>
          Back to my {myDevice()}
        </button>
      )}
    </nav>
  );
}
