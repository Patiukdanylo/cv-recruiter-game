import { LIMITS } from '@cv/shared';
import { PrimaryButton } from './PrimaryButton';
import { QrCode } from './QrCode';

type Props = {
  joinUrl: string;
  code: string;
  count: number;
  names: string[];
  onStart: () => void;
  busy: boolean;
};

/** H1: join URL + QR + big room code, players joining, Start. */
export function HostCorner({ joinUrl, code, count, names, onStart, busy }: Props) {
  const visible = names.slice(0, LIMITS.hostNamesVisible);
  const more = names.length - visible.length;
  const shortUrl = joinUrl.replace(/^https?:\/\//, '').replace(/\/\?code=.*$/, '');
  return (
    <aside
      data-side-panel
      className="glass-card fixed bottom-5 right-5 top-5 z-[2] flex w-[480px] flex-col gap-4 overflow-y-auto p-6"
      aria-label="Join the game"
    >
      <div className="text-[15px] font-extrabold tracking-[-.01em]">
        Kestrel Labs <span className="font-semibold text-muted">· Talent team</span>
      </div>
      <div className="flex items-center gap-5">
        <QrCode value={joinUrl} size={220} />
        <div className="flex min-w-0 flex-col gap-1">
          <span className="label">Go to</span>
          <span className="break-all text-[18px] font-extrabold">{shortUrl}</span>
        </div>
      </div>
      <div className="flex flex-col">
        <span className="label">Room code</span>
        <span data-testid="room-code" className="tabular text-[96px] font-extrabold leading-[.95] tracking-[.04em]">
          {code}
        </span>
      </div>
      <div className="tabular text-[20px] font-extrabold" aria-live="polite">
        {count} {count === 1 ? 'player' : 'players'} joined
      </div>
      <ul className="m-0 flex list-none flex-wrap gap-2 p-0" aria-label="Players">
        {visible.map((n) => (
          <li key={n} className="rounded-full bg-paper px-3 py-1.5 text-[15px] font-bold">
            {n}
          </li>
        ))}
        {more > 0 && <li className="px-1 py-1.5 text-[15px] font-bold text-muted">and {more} more</li>}
      </ul>
      <div className="mt-auto">
        <PrimaryButton onClick={onStart} disabled={count < 1 || busy} data-testid="start">
          Start
        </PrimaryButton>
      </div>
    </aside>
  );
}
