import type { HostFinal } from '@cv/shared';
import { MostMissed } from './MostMissed';
import { Podium } from './Podium';
import { SwacLogo } from './SwacLogo';
import { PrimaryButton } from './PrimaryButton';
import { TalkItOut } from './TalkItOut';

type Props = { final: HostFinal; onNewGame: () => void; busy: boolean };

/** H3: podium, most missed, Talk it out, New game. */
export function HostFinalView({ final, onNewGame, busy }: Props) {
  return (
    <main
      className="glass-card fixed inset-5 z-[2] grid grid-cols-1 gap-6 overflow-y-auto p-7 lg:grid-cols-2"
      aria-label="Final results"
    >
      <div className="flex flex-col gap-6">
        <div className="flex items-center gap-3">
          <SwacLogo height={22} />
          <span className="text-[15px] font-semibold text-muted">{final.playerCount} recruiters</span>
        </div>
        <div data-testid="podium">
          <Podium podium={final.podium} />
        </div>
        <MostMissed rows={final.mostMissed} />
      </div>
      <div className="flex flex-col gap-6">
        <TalkItOut text={final.talk} large />
        <div className="mt-auto">
          <PrimaryButton onClick={onNewGame} disabled={busy}>
            New game
          </PrimaryButton>
        </div>
      </div>
    </main>
  );
}
