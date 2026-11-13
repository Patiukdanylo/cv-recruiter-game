import { useEffect, useState } from 'react';
import {
  BOTTOMS,
  CLOTH_COLORS,
  dressMultiplier,
  dressVerdict,
  EXTRAS,
  FACES,
  HAIR_COLORS,
  HAIR_STYLES,
  LABELS,
  randomAvatar,
  SKINS,
  TOPS,
  type Avatar,
} from '@cv/shared';
import { AvatarPortrait } from '../components/AvatarPortrait';
import { BadgePhoto } from '../components/BadgePhoto';
import { PrimaryButton } from '../components/PrimaryButton';
import { sfx } from '../lib/sound';
import { useGame } from '../store/game';
import { useUi } from '../store/ui';

type Props = { name: string; playerCount: number; onScanCv: () => void };

function Chips<T extends string>({
  label,
  items,
  value,
  onPick,
}: {
  label: string;
  items: readonly T[];
  value: T;
  onPick: (v: T) => void;
}) {
  return (
    <fieldset className="m-0 flex flex-col gap-1.5 border-0 p-0">
      <legend className="label mb-1.5">{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {items.map((it) => (
          <button
            key={it}
            type="button"
            className={`chip ${it === value ? 'on' : ''}`}
            aria-pressed={it === value}
            onClick={() => onPick(it)}
          >
            {LABELS[it] ?? it}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function Swatches({
  label,
  colors,
  value,
  onPick,
}: {
  label: string;
  colors: readonly string[];
  value: number;
  onPick: (i: number) => void;
}) {
  return (
    <fieldset className="m-0 flex flex-col gap-1.5 border-0 p-0">
      <legend className="label mb-1.5">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {colors.map((c, i) => (
          <button
            key={c}
            type="button"
            className={`swatch ${i === value ? 'on' : ''}`}
            style={{ background: c }}
            aria-label={`${label} ${i + 1}`}
            aria-pressed={i === value}
            onClick={() => onPick(i)}
          />
        ))}
      </div>
    </fieldset>
  );
}

/** P2: the wardrobe. Pick a character (the outfit changes your points), optional badge photo, then sit down. */
export function Lobby({ name, playerCount, onScanCv }: Props) {
  const g = useGame();
  const room3d = useUi((s) => s.room3d);
  const [editing, setEditing] = useState(!g.seated);
  const [busy, setBusy] = useState(false);
  const a = g.avatar;
  const mult = dressMultiplier(a);

  // While editing, the camera looks at your character by the door; seated, first person at the table.
  useEffect(() => {
    useUi.getState().set({ cam: editing ? 'wardrobe' : 'seat', look: 'laptop' });
  }, [editing]);

  const change = (patch: Partial<Avatar>) => {
    const next = { ...a, ...patch };
    sfx.click();
    useGame.getState().set({ avatar: next });
    useUi.getState().set({ myAvatar: next });
  };
  const sit = async () => {
    setBusy(true);
    const ok = await g.saveAvatar(a, true);
    setBusy(false);
    if (ok) {
      sfx.pop();
      setEditing(false);
    }
  };

  const heading = (
    <div>
      <h1 className="m-0 text-[20px] font-extrabold leading-[1.2] tracking-[-.01em]">You're in, {name}.</h1>
      <p className="tabular m-0 mt-0.5 text-[14px] font-semibold text-muted">
        {playerCount} {playerCount === 1 ? 'player' : 'players'} joined
      </p>
    </div>
  );

  if (!editing) {
    return (
      <section className="flex flex-col gap-3.5" aria-live="polite">
        {heading}
        <div className="flex items-center gap-3 rounded-[16px] bg-paper p-3">
          <AvatarPortrait avatar={a} size={56} bust />
          <div>
            <div className="text-[15px] font-extrabold">You're at the table</div>
            <div className="text-[13px] text-muted">
              Outfit bonus ×{mult.toFixed(2)} · the game starts when your teacher clicks Start.
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className="ghost" onClick={() => setEditing(true)}>
            Change outfit
          </button>
          <button type="button" className="ghost" onClick={onScanCv} data-testid="scan-cv">
            Scan my own CV
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-3.5" aria-label="Wardrobe">
      {heading}
      <p className="m-0 text-[15px]">
        <b>Dress for the interview.</b> First impressions count: your outfit changes your points.
      </p>
      {room3d === 'off' && (
        <div className="grid place-items-center rounded-[16px] bg-paper py-2">
          <AvatarPortrait avatar={a} size={110} />
        </div>
      )}
      <div
        className={`flex items-center justify-between gap-3 rounded-[16px] px-3.5 py-2.5 ${
          mult < 1 ? 'bg-bad-tint' : mult > 1 ? 'bg-good-tint' : 'bg-paper'
        }`}
        aria-live="polite"
        data-testid="dress"
      >
        <span className="text-[14px] font-semibold leading-snug">{dressVerdict(a)}</span>
        <span className={`tabular text-[22px] font-extrabold ${mult < 1 ? 'text-bad' : mult > 1 ? 'text-good' : ''}`}>
          ×{mult.toFixed(2)}
        </span>
      </div>
      <Chips label="Top" items={TOPS} value={a.top} onPick={(top) => change({ top })} />
      <Swatches label="Top colour" colors={CLOTH_COLORS} value={a.topColor} onPick={(topColor) => change({ topColor })} />
      <Chips label="Bottom" items={BOTTOMS} value={a.bottom} onPick={(bottom) => change({ bottom })} />
      <Swatches
        label="Bottom colour"
        colors={CLOTH_COLORS}
        value={a.bottomColor}
        onPick={(bottomColor) => change({ bottomColor })}
      />
      <Chips label="Extra" items={EXTRAS} value={a.extra} onPick={(extra) => change({ extra })} />
      <Chips label="Hair" items={HAIR_STYLES} value={a.hair} onPick={(hair) => change({ hair })} />
      <Swatches
        label="Hair colour"
        colors={HAIR_COLORS}
        value={a.hairColor}
        onPick={(hairColor) => change({ hairColor })}
      />
      <Swatches label="Skin" colors={SKINS} value={a.skin} onPick={(skin) => change({ skin })} />
      <Chips label="Face" items={FACES} value={a.face} onPick={(face) => change({ face })} />
      <button type="button" className="ghost" onClick={() => change(randomAvatar())}>
        Surprise me
      </button>
      <BadgePhoto hasPhoto={g.hasPhoto} onSave={g.setPhoto} />
      <PrimaryButton onClick={() => void sit()} disabled={busy} data-testid="take-seat">
        {busy ? 'Walking over…' : g.seated ? 'Back to my seat' : 'Take my seat'}
      </PrimaryButton>
    </section>
  );
}
