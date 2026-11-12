# 05 · Content

All questions live in `content/cards.json`. Code loads and validates it at server start (zod schema in `packages/shared/src/cards.ts`); the server refuses to start if it's invalid.

## 1. File structure

```jsonc
{
  "version": 1,
  "concepts": [{ "id": 1, "name": "Contact information" }, ...],   // the 16 key concepts
  "talk": "Pair challenge, 30 seconds: ...",                         // shown on results + host final
  "defaultDeck": ["cv-contact-email", ...],                          // 12 ids, played in this order; the last is the boss card
  "cards": [ Card, ... ]                                             // 19 cards: the deck + 7 extras
}
```

## 2. Card schema

| Field | Type | Notes |
|---|---|---|
| `id` | string | kebab-case, unique. Prefix `cv-`, `cl-` (cover letter) or `app-` (both) |
| `kind` | `"choice" \| "tapLine" \| "tapWord" \| "verdict"` | See `01-product.md` §6 |
| `docType` | `"cv" \| "coverLetter" \| "application"` | Shown top-left on the document ("CV", "Cover letter", "CV + cover letter") |
| `section` | string | Shown top-right on the document |
| `candidate` | `{ name, applyingFor }` | `applyingFor` shown as "Applying for: …" |
| `must` | string, optional | Vacancy must-haves, shown as a tinted line above the rows |
| `rows` | `{ label?, text, highlight? }[]` | 1–4 rows. `highlight` only on `choice`/`verdict` cards |
| `prompt` | string | The question, max ~90 characters |
| `options` | string[] | 2–4 items for `choice`; exactly `["Reject", "Invite"]` for `verdict`; absent for `tapLine`/`tapWord` |
| `answer` | number | Option index (`choice`, `verdict`), row index (`tapLine`), word index in `rows[wordRow].text.split(" ")` (`tapWord`) |
| `wordRow` | number | `tapWord` only: which row is split into tappable words |
| `fix` | string | `tapWord` only: the corrected word, shown after answering ("detial → detail") |
| `concepts` | number[] | 1–2 concept ids |
| `takeaway` | string | One sentence, max ~110 characters, shown in feedback and results |

Schema rules to enforce: `answer` in range for its kind; `defaultDeck` ids exist and are unique; deck length = `DECK_SIZE` (12); every concept id exists.

## 3. Default deck (12 cards, about 5 minutes)

| # | Card id | Kind | Doc | Concepts |
|---|---|---|---|---|
| 1 | cv-contact-email | choice | CV | 1 Contact information, 9 Personal brand |
| 2 | cv-profile-generic | choice | CV | 2 Profile, 3 Tailoring |
| 3 | cv-skills-percent | choice | CV | 13 Technical skills ("Java 80%"), 7 Hard vs soft |
| 4 | cl-opening-named | choice | Cover letter | 3 Tailoring |
| 5 | cv-experience-order | choice | CV | 4 Reverse chronological order |
| 6 | cv-duty-not-result | tapLine | CV | 6 Quantifying, 5 Action verbs ("Responsible for various tasks") |
| 7 | cv-action-verb | choice | CV | 5 Action verbs |
| 8 | cv-typo | tapWord | CV | 15 No typos |
| 9 | cv-ats-keyword | choice | CV | 14 ATS keywords, 3 Tailoring |
| 10 | cl-wrong-company | choice | Cover letter | 3 Tailoring, 15 No typos |
| 11 | cv-education-first | choice | CV | 16 Priorities, 10 Education |
| 12 | app-verdict-invite (boss ×2) | verdict | CV + letter | 3 Tailoring, 6 Quantifying |

The deck mixes kinds so no two tap cards are next to each other, and alternates CV and cover letter where it can.

## 4. Extra cards (not in the default deck)

These cover the remaining concepts (7, 8, 11, 12) more directly. Swap them into `defaultDeck` to change the game; keep the length at 12 and a `verdict` card last.

| Card id | Concepts |
|---|---|
| cv-quantify-ab | 6, 5 |
| cv-soft-skill | 7 |
| cv-student-job | 11 |
| cv-volunteer | 12 |
| cv-layout | 8, 14 |
| cv-brand | 9 |
| cl-paragraph | 3, 6 |

## 5. Concept coverage

| Concept | In default deck | In extras |
|---|---|---|
| 1 Contact information | ✓ | |
| 2 Profile | ✓ | |
| 3 Tailoring | ✓ (5 cards) | ✓ |
| 4 Reverse chronological | ✓ | |
| 5 Action verbs | ✓ | ✓ |
| 6 Quantifying | ✓ | ✓ |
| 7 Hard vs soft skills | ✓ (secondary) | ✓ |
| 8 Layout and design | | ✓ |
| 9 Personal brand | ✓ (secondary) | ✓ |
| 10 Education and certifications | ✓ | |
| 11 Work vs student jobs vs internships | | ✓ |
| 12 Volunteer / extracurricular | | ✓ |
| 13 Languages and technical skills | ✓ | |
| 14 ATS keywords | ✓ | ✓ |
| 15 No typos | ✓ | |
| 16 Priorities: education top | ✓ | |

## 6. Writing new cards

- One mistake per card, and the mistake must be one of the 16 concepts.
- Use fictional people and the fictional companies Kestrel Labs, Northdesk, Brightwell Insurance, Rivet Systems, Studio Lanterfant.
- Wrong options should be tempting, not silly, except at most one.
- Keep prompts under ~90 characters and takeaways under ~110, so they fit a phone without scrolling.
- `tapLine` cards: no highlight, 3–4 rows, exactly one clearly weak row.
- `tapWord` cards: exactly one misspelled word; put punctuation outside the word if possible.
- After editing, run `pnpm test`: the schema test checks every card.
