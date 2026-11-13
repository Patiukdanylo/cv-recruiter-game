import type { CandidateFace, PublicCard } from '@cv/shared';
import { AvatarPortrait } from './AvatarPortrait';

/** The finale: a whole (fictional) CV with a classmate's face on it. Judge the CV, not the face. */
export function HireCv({ card, face }: { card: PublicCard; face?: CandidateFace }) {
  const cv = card.cv!;
  return (
    <article className="doc hire-cv" aria-label={`Full CV of ${card.candidate.name}`}>
      <header className="flex items-start gap-3">
        <div className="hire-face" aria-hidden="true">
          {face?.photo ? (
            <img src={face.photo} alt="" width={64} height={80} />
          ) : face ? (
            <AvatarPortrait avatar={face.avatar} size={64} bust />
          ) : null}
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="m-0 text-[20px] font-extrabold leading-[1.15] tracking-[-.01em]">{card.candidate.name}</h3>
          <div className="text-[14px] font-bold text-accent">{cv.headline}</div>
          <div className="mt-0.5 break-words text-[12px] text-muted">{cv.contact}</div>
        </div>
      </header>
      <div className="-mt-1 text-[13px] text-muted">Applying for: {card.candidate.applyingFor}</div>
      <section className="border-t border-line pt-2">
        <b className="label mb-0.5 block">Profile</b>
        <p className="m-0 text-[14px] leading-[1.4]">{cv.profile}</p>
      </section>
      <section className="border-t border-line pt-2">
        <b className="label mb-1 block">Experience</b>
        <div className="flex flex-col gap-2">
          {cv.experience.map((e, i) => (
            <div key={i}>
              <div className="flex flex-wrap justify-between gap-x-2 text-[14px]">
                <b>
                  {e.title} · {e.place}
                </b>
                <span className="text-[12px] text-muted">{e.when}</span>
              </div>
              <ul className="m-0 mt-0.5 pl-4 text-[13px] leading-[1.4]">
                {e.bullets.map((b, k) => (
                  <li key={k}>{b}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
      <section className="border-t border-line pt-2">
        <b className="label mb-0.5 block">Education</b>
        {cv.education.map((e, i) => (
          <div key={i} className="text-[13px]">
            {e}
          </div>
        ))}
      </section>
      <section className="border-t border-line pt-2">
        <b className="label mb-0.5 block">Skills</b>
        <div className="text-[13px] leading-[1.4]">{cv.skills}</div>
      </section>
      {cv.extras && (
        <section className="border-t border-line pt-2">
          <b className="label mb-0.5 block">Extra</b>
          <div className="text-[13px] leading-[1.4]">{cv.extras}</div>
        </section>
      )}
    </article>
  );
}
