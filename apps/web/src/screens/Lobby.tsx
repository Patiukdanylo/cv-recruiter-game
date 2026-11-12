type Props = { name: string; playerCount: number };

export function Lobby({ name, playerCount }: Props) {
  return (
    <section className="flex flex-col gap-3.5" aria-live="polite">
      <h1 className="m-0 text-[20px] font-extrabold leading-[1.2] tracking-[-.01em]">You're in, {name}.</h1>
      <p className="tabular m-0 text-[15px] font-semibold">
        {playerCount} {playerCount === 1 ? 'player' : 'players'} joined
      </p>
      <p className="m-0 text-[15px] text-muted">The game starts when your teacher clicks Start.</p>
    </section>
  );
}
