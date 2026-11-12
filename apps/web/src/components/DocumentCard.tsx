import type { CSSProperties, HTMLAttributes, ReactNode } from 'react';
import type { PublicCard } from '@cv/shared';

const docTypeLabel = { cv: 'CV', coverLetter: 'Cover letter', application: 'CV + cover letter' } as const;

type Props = {
  card: PublicCard;
  /** Replaces the default rows (tapLine / tapWord render their own). */
  rows?: ReactNode;
  style?: CSSProperties;
  /** count cards after answering: the red-flag rows. */
  flags?: number[];
} & Pick<HTMLAttributes<HTMLElement>, 'onPointerDown' | 'onPointerMove' | 'onPointerUp' | 'onPointerCancel'>;

export function DocRow({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <div className="border-t border-line pt-2 text-[14px] leading-[1.4]">
      {label && <b className="label mb-0.5 block">{label}</b>}
      {children}
    </div>
  );
}

/** A white "paper" CV or cover letter excerpt. */
export function DocumentCard({ card, rows, style, flags, ...pointer }: Props) {
  const showHighlight = card.kind === 'choice' || card.kind === 'verdict' || card.kind === 'rewrite';
  return (
    <article
      className="doc"
      style={style}
      aria-label={`${docTypeLabel[card.docType]}, ${card.section}, ${card.candidate.name}`}
      {...pointer}
    >
      <div className="label flex justify-between gap-2.5">
        <span>{docTypeLabel[card.docType]}</span>
        <span>{card.section}</span>
      </div>
      <h3 className="m-0 text-[19px] font-extrabold leading-[1.2] tracking-[-.01em]">{card.candidate.name}</h3>
      <div className="-mt-1.5 text-[13px] text-muted">Applying for: {card.candidate.applyingFor}</div>
      {card.must && (
        <div className="rounded-[6px] bg-line px-2 py-1 text-[13px] font-semibold">Must-haves: {card.must}</div>
      )}
      {rows ??
        card.rows.map((row, i) => (
          <DocRow key={i} label={row.label}>
            {showHighlight && row.highlight ? (
              <span className="mark">{row.text}</span>
            ) : flags?.includes(i) ? (
              <span className="flag-row block">
                {row.text}
                <span className="sr-only"> (red flag)</span>
              </span>
            ) : (
              row.text
            )}
          </DocRow>
        ))}
    </article>
  );
}
