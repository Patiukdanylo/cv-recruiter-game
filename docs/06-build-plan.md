# 06 · Build plan

Build in this order, one milestone per request. Each milestone ends with checks that must pass before moving on. Don't start the next milestone until asked.

## M1 · Project setup

- pnpm monorepo: `apps/web` (Vite React TS), `apps/server` (Express + Socket.IO, tsx for dev), `packages/shared`.
- TypeScript strict everywhere, ESLint + Prettier, Vitest.
- Root scripts: `dev`, `test`, `build`, `start`, `e2e` (see `CLAUDE.md`).
- Tailwind with the tokens from `02-design-system.md`; Manrope from Google Fonts; `tokens.css`.
- Vite proxies `/socket.io` to `:3001`. Server serves `apps/web/dist` in production and has `GET /health`.
- Copy `docs/content/cards.json` loading + zod schema into shared; schema test.

**Checks:** `pnpm dev` opens a blank page with Manrope loaded; `/health` returns `{ ok: true }`; `pnpm test` runs the schema test green; `pnpm build && pnpm start` serves the app.

## M2 · Shared logic and server game engine

- `config.ts`, `scoring.ts` (with tests from `04-architecture.md` §9), `protocol.ts` (event names + zod payloads).
- Room store with code generation and cleanup; all host and player events from `04-architecture.md` §4; server-side timing, power-ups, results, ranking broadcast (throttled), host final stats (podium, most-missed concepts).

**Checks:** Vitest covers: full game for 2 players over sockets (use `socket.io-client` in tests), late answer = time-out, double answer rejected, 50/50 never removes the answer, name uniqueness, resume mid-card. All green.

## M3 · Player UI without 3D

- Routes `/` (Join, reads `?code=`) and `/play`.
- Components from `02-design-system.md` §4: GlassPanel, TimerRing, ProgressSteps, ScoreBlock, DocumentCard, AnswerButton, TapLine, TapWord, VerdictButtons (with drag), PowerUp, FeedbackSheet, PrimaryButton, ResultsHero, TakeawayRow, TalkItOut, Leaderboard.
- Screens P1–P5 from `01-product.md` §5, wired to the server. Reconnect with `sessionStorage`.
- Use the CSS fallback gradient as the background for now.
- Match `reference/prototype.html` for every visual detail.

**Checks:** at 390×844 and 1440×900: join, play all 12 cards (each kind works), see the feedback sheet each time, see results. Timer turns red under 5 s. +5 s and 50/50 work once. Refreshing mid-card returns to the same card with the right time left. Keyboard 1–4 and Enter work on laptop.

## M4 · Host UI without 3D

- Route `/host`: creates a room, shows join URL + QR + code (H1), player names live, Start; live view (H2) with finished count, top 5, End game; final view (H3) with podium, most missed, Talk it out, New game.
- Host resume after refresh.

**Checks:** one host tab + three player tabs: names appear on the host, Start starts everyone, ranking updates within a second of answers, final view shows correct podium and most-missed concepts, players see their results when the host ends early.

## M5 · The 3D room

- `apps/web/src/three/`: port `buildRoom()` from `reference/prototype.html` to react-three-fiber, following every value in `03-3d-room.md`.
- `WallScreen` canvas texture fed by the live ranking (players) and lobby/ranking (host).
- `CameraRig`: drift, parallax, view offset for the panel/sheet, host framing, **View room** toggle.
- Quality tiers + FPS check + CSS fallback; lazy-load the 3D chunk.

**Checks:** looks like the prototype on laptop and phone; the wall screen shows the live ranking; with WebGL disabled the app still works on the gradient; reduced motion stops the camera; 3D chunk is lazy-loaded (check the Network tab); under 120 draw calls (log `renderer.info`).

## M6 · Polish and accessibility

- Motion from `02-design-system.md` §5, one celebration per screen, reduced motion.
- Focus management (feedback sheet button, results), `aria-live` for timer and results, contrast check on the glass panel.
- Error states in plain words: room not found, name taken, room full, game already ended, connection lost ("Reconnecting…" banner with automatic retry).
- Name validation and offensive-word check.

**Checks:** keyboard-only playthrough on laptop; VoiceOver on iPhone reads the question, answers and feedback; all error states reachable and readable; Lighthouse accessibility ≥ 95 on `/` and `/play`.

## M7 · Load test, end-to-end test, deploy

- Playwright smoke test (host + 2 players, full game).
- A small script that simulates 40 players answering randomly against a local server; check ranking broadcasts stay ≤ 1/s and the server stays under 200 MB.
- Deploy config for Render or Railway (one web service, `pnpm build`, `pnpm start`, env `PUBLIC_URL`). README section "Run it in class".

**Checks:** `pnpm e2e` green; 40-player script runs without errors; the deployed URL works from a phone on mobile data; QR code on the host screen opens the deployed join page with the code filled in.

## Out of scope for v1

Accounts, saved results, a card editor UI, multiple languages, interview content, sound effects, teacher analytics across sessions.
