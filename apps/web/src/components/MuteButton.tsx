import { setMuted } from '../lib/sound';
import { useUi } from '../store/ui';

/** Sound on / off (remembered on this device). */
export function MuteButton() {
  const muted = useUi((s) => s.muted);
  return (
    <button
      type="button"
      className="mute-btn"
      aria-pressed={muted}
      aria-label={muted ? 'Sound off. Turn sound on' : 'Sound on. Turn sound off'}
      onClick={() => setMuted(!muted)}
    >
      {muted ? 'Sound off' : 'Sound on'}
    </button>
  );
}
