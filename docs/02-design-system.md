# 02 · Design system: "Glass office"

The approved look is `reference/prototype.html`. When this document and the prototype differ, the prototype wins for visuals and this document wins for behaviour.

## 1. Idea in one line

A bright corporate meeting room on a high floor. The quiz floats in front of it on one frosted-glass panel. Applications are crisp white paper. One electric-blue accent. Grown-up, calm, fast.

## 2. Tokens

Put these in `apps/web/src/styles/tokens.css` as CSS variables and mirror them in `tailwind.config.ts` (`theme.extend.colors`, `fontFamily`, `borderRadius`, `boxShadow`).

### Colour

| Token | Value | Use |
|---|---|---|
| `--text` | `#0F1626` | All text, dark buttons, results hero background |
| `--muted` | `#566074` | Labels, secondary text |
| `--line` | `rgba(15,22,38,.10)` | Borders, dividers, empty progress steps |
| `--glass` | `rgba(255,255,255,.76)` | Panel background (with backdrop blur) |
| `--paper` | `#FFFFFF` | Documents, feedback sheet, list rows |
| `--accent` | `#2D5BFF` | Score, timer ring, current progress step, primary buttons, focus ring |
| `--good` | `#0E9F6E` | Correct, ✓, done-correct step |
| `--bad` | `#E5484D` | Wrong, ✕, timer under 5 s |
| `--hl` | `rgba(45,91,255,.14)` | Highlighted problem line (plus a wavy accent underline) |
| `--good-tint` | `#E6F7F0` | Correct answer button background |
| `--bad-tint` | `#FDECEC` | Wrong answer button background |

No other colours in the UI. The 3D room has its own material palette in `03-3d-room.md`.

### Type

One family: **Manrope** (Google Fonts, weights 500, 600, 700, 800), fallback `system-ui, -apple-system, "Segoe UI", sans-serif`. No serif and no monospace.

| Role | Size / line-height | Weight | Notes |
|---|---|---|---|
| Hero number (results total) | 64 / 1 | 800 | letter-spacing −0.03em, tabular numbers |
| Score in HUD | 30 / 1 | 800 | accent colour, tabular numbers |
| Screen title | 20 / 1.2 | 800 | letter-spacing −0.01em |
| Question | 18 / 1.25 | 800 | `text-wrap: balance` |
| Candidate name | 19 / 1.2 | 800 | |
| Body / answers | 15 / 1.35–1.45 | 600 (answers), 500 (body) | |
| Small body | 13–14 / 1.4 | 500–600 | rows in documents, list rows |
| Label | 11 / 1.3 | 700 | uppercase, letter-spacing 0.08em, muted |

Body text uses only 15 and 13–14. Numbers that line up use `font-variant-numeric: tabular-nums`.

### Shape and depth

| Token | Value |
|---|---|
| Panel radius | 28 px (laptop), 26 px top corners only (phone sheet) |
| Document radius | 18 px |
| Button radius | 16 px (answers, primary), 14 px (power-ups, list rows), 999 px (pills) |
| Panel shadow | `0 30px 80px -30px rgba(20,35,70,.45), inset 0 1px 0 rgba(255,255,255,.9)` |
| Document shadow | `0 1px 0 rgba(15,22,38,.04), 0 14px 30px -18px rgba(15,22,38,.4)` |
| Primary button shadow | `0 12px 24px -12px rgba(45,91,255,.8)` |
| Panel blur | `backdrop-filter: blur(22px) saturate(1.4)` |

Spacing scale: 4, 8, 12, 14, 16, 20, 24 px. Stack spacing inside the panel is 14 px.

## 3. Layout

- **Laptop (> 760 px wide):** panel fixed on the right, 440 px wide, 20 px from the top, right and bottom edges. The 3D camera shifts the room's focus left so the table and window stay visible next to the panel.
- **Phone (≤ 760 px):** panel is a bottom sheet, full width, max height 72 % of the screen, its own scroll. The room shows above it; the camera shifts the focus up.
- Safe areas: add `env(safe-area-inset-*)` to every edge offset; side gutters are `max(16px, env(safe-area-inset-left/right))`.
- Host screen (projector): no panel. The 3D room is full screen and the host overlays sit on glass cards in the corners (see components H*).

## 4. Components

Build each as its own React component in `apps/web/src/components/`.

| Component | Spec |
|---|---|
| `GlassPanel` | The frosted panel. Header row: "Kestrel Labs · Talent team" (800 / 600 muted) and a ghost button **View room**, which slides the panel away and shows a dark pill button **Back to the quiz** in the bottom-right corner. |
| `TimerRing` | 64 px SVG ring, stroke 6, track `--line`, bar `--accent`, round caps, number in the middle (20, 800). Under 5 s: bar and number turn `--bad`, and `aria-live="assertive"` announces "5 seconds". |
| `ProgressSteps` | Label "Card 3 of 12" + 12 equal segments, 6 px tall, 5 px gap: `--good`, `--bad`, `--accent` (current), `--line` (upcoming). |
| `ScoreBlock` | Label "Score", value in accent; streak pill below (`--text` background, white text, "×3 streak") only when streak ≥ 2. |
| `DocumentCard` | White paper. Top row: document type left ("CV" / "Cover letter"), section right ("Skills"), both as labels. Candidate name, "Applying for: …" in muted 13 px. Rows separated by 1 px `--line`; a row can have a label (uppercase 11 px). Highlight = `--hl` background, 6 px radius, wavy accent underline. Enters with a 0.45 s "deal" animation (slide up 18 px, rotate 1.5° → 0). |
| `AnswerButton` | Min 56 px tall, 16 px radius, white 85 % background, 1 px `--line` border, key badge (A–D) 28 px square, 9 px radius. Hover lifts 2 px. States: default, right (`--good-tint` + `--good` border + green key), wrong (`--bad-tint` + `--bad` border), dim (45 % opacity), removed by 50/50 (30 % opacity, line-through, disabled). |
| `TapLine` | The rows of `DocumentCard` rendered as buttons numbered 1–4, same states as `AnswerButton`. |
| `TapWord` | The marked row split into word buttons with a dashed underline; the right word shows "detial → detail" after answering. |
| `VerdictButtons` | Two answer buttons side by side: **Reject** and **Invite**. The paper can also be dragged left/right; past 90 px it commits. While dragging, the paper tilts (0.015°/px) and the matching button highlights. |
| `PowerUp` | 44 px tall, 14 px radius, dashed 1 px border, text "+5 s · 1 left" / "50/50 · 1 left". Disabled at 40 % opacity. |
| `FeedbackSheet` | White sheet that slides up from the bottom of the panel (0.4 s, `cubic-bezier(.2,.9,.3,1)`). 44 px icon tile (✓ on `--good` or ✕ on `--bad`), title in the same colour, concept name in muted 12 px. Two number tiles: Points (accent) and Streak. Takeaway sentence. Primary button. Focus moves to the button when it opens. |
| `PrimaryButton` | 56 px, 16 px radius, `--accent` background, white 800 16 px text, accent shadow, presses to 98 % scale. |
| `ResultsHero` | `--text` background, white text, 22 px radius: label "Shift complete · rank #4 of 28", big total (count-up 0.9 s, ease-out), "9 of 12 right · Best streak ×4". |
| `TakeawayRow` | White, 14 px radius, grid: 28 px ✓/✕ tile, concept label + takeaway, points. |
| `TalkItOut` | White card: title, challenge text, button **Start 30 s** → "23 s left" → "Time. Swap and read." |
| `Leaderboard` | 5 rows (rank, name, score); own row has an accent outline and accent text. |
| H · `HostCorner` | Glass card for host overlays: join URL + QR (220 px) + room code at 96 px 800, player count, names list, Start / End buttons. |
| H · `Podium` | Three columns (2nd, 1st, 3rd) on glass, avatar initials, name, score. |
| H · `MostMissed` | Three rows: concept name, % of room correct, bar in `--bad` proportional to the miss rate. |

## 5. Motion

| Moment | Animation | Duration |
|---|---|---|
| New card | Document "deal" in | 0.45 s |
| Correct answer | "+157" floats up from the chosen button and fades | 0.9 s |
| Feedback | Sheet slides up (delay 0.45 s after a correct answer, so the float is seen first; 0.15 s after a wrong one) | 0.4 s |
| Results | Total counts up | 0.9 s |
| Host final | Podium columns rise, staggered 0.1 s | 0.6 s |
| Camera | Slow drift (±0.18 m sideways over ~70 s) and mouse parallax | continuous |

**One celebration per screen:** the float on a correct answer, the count-up on results, the podium on the host final. Nothing else animates for celebration. With `prefers-reduced-motion: reduce`, all of the above become instant and the camera stays still.

## 6. Copy and tone

- Address the player as a recruiter at Kestrel Labs: "Next candidate", "Shift complete", "Invite / Reject".
- Feedback titles: correct "Good call", wrong "Not this one", time out "Time's up".
- Plain, direct sentences. No slang, no emoji, no exclamation marks.
- Errors say what happened and what to do.

## 7. Accessibility

- Contrast: text 4.5:1 on its background (check the glass panel over the brightest part of the room; raise panel opacity if it fails).
- Right/wrong always shows icon + word, not only colour.
- All controls are real `<button>`/`<input>` with labels; visible focus ring (3 px `--accent`, 2 px offset).
- Keyboard on laptop: 1–4 or A–D answers, Enter for Next.
- The timer has `role="timer"`; feedback sheet is `role="dialog"` with a labelled title.
