type Props = { label: string; left: number; disabled: boolean; onClick: () => void };

export function PowerUp({ label, left, disabled, onClick }: Props) {
  return (
    <button type="button" className="pw" disabled={disabled} onClick={onClick}>
      {label} <small className="font-semibold text-muted">· {left} left</small>
    </button>
  );
}
