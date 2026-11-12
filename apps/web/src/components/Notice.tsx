/** A plain-words problem message inside the panel. */
export function Notice({ text }: { text?: string }) {
  if (!text) return null;
  return (
    <p role="alert" className="m-0 rounded-[14px] bg-bad-tint px-3 py-2 text-[14px] font-semibold text-bad">
      {text}
    </p>
  );
}
