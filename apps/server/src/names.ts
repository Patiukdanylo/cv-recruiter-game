import { LIMITS } from '@cv/shared';

// Whole words that are blocked (short words, so substring matching would hit real names).
const blockedWords = new Set(['cock', 'fag', 'hoer', 'kut', 'lul', 'sex', 'tit', 'tits']);
// Stems blocked anywhere in the name.
const blockedStems = [
  'fuck', 'shit', 'cunt', 'bitch', 'whore', 'slut', 'nazi', 'hitler', 'kanker', 'tering',
  'tyfus', 'nigg', 'retard', 'penis', 'vagina', 'porn', 'pussy', 'wank', 'dildo', 'rape',
];

export type NameCheck = { ok: true; name: string } | { ok: false; error: string };

/** Trim, collapse spaces, 1–14 letters/spaces/hyphens/apostrophes, no offensive words. */
export function checkName(raw: string): NameCheck {
  const name = raw.trim().replace(/\s+/g, ' ');
  if (name.length < 1 || name.length > LIMITS.nameMax || !/^[\p{L}][\p{L} '’-]*$/u.test(name)) {
    return { ok: false, error: `Use 1 to ${LIMITS.nameMax} letters for your first name.` };
  }
  const lower = name.toLowerCase();
  const squashed = lower.replace(/[^\p{L}]/gu, '');
  const words = lower.split(/[ '’-]+/);
  if (words.some((w) => blockedWords.has(w)) || blockedStems.some((s) => squashed.includes(s))) {
    return { ok: false, error: 'Please pick a different name.' };
  }
  return { ok: true, name };
}
