# CLAUDE.md: CV Recruiter

Live classroom quiz: students judge CV and cover letter excerpts on their phones; the teacher hosts on a projector. Read every file in `docs/` before writing code. When docs and code disagree, the docs win; when two docs disagree, ask.

## Source of truth

- Product, screens, rules, scoring: `docs/01-product.md`
- Visual design: `docs/02-design-system.md`, and `docs/reference/prototype.html` for the exact look (open it, copy its values)
- 3D room: `docs/03-3d-room.md`
- Architecture and realtime protocol: `docs/04-architecture.md`
- Question content: `docs/content/cards.json` (never hard-code card text in components)
- Order of work: `docs/06-build-plan.md`. Build one milestone per request and stop at its acceptance checks.

## Stack

- pnpm workspaces monorepo: `apps/web`, `apps/server`, `packages/shared`
- Web: React 18, TypeScript (strict), Vite, Tailwind CSS 3, React Router 6, Zustand, socket.io-client, @react-three/fiber, @react-three/drei, three
- Server: Node 20, TypeScript, Express, Socket.IO 4, zod for payload validation, nanoid
- Shared: types, the card schema (zod), scoring functions, protocol event names
- Tests: Vitest (shared + server), Playwright (one end-to-end smoke test)

## Commands (create these in milestone 1)

- `pnpm install`
- `pnpm dev`: runs server on :3001 and web on :5173 (web proxies `/socket.io` to the server)
- `pnpm test`: Vitest in all packages
- `pnpm e2e`: Playwright smoke test
- `pnpm build`: builds shared, web, server; the server serves `apps/web/dist`
- `pnpm start`: runs the built server on `$PORT`

## Rules

- The server is authoritative. Clients never receive a card's answer before they answer it, and never compute their own score.
- Scoring lives only in `packages/shared/src/scoring.ts` and is unit tested.
- Mobile first. Every student screen must work at 360×640 and look right at 390×844. Tap targets are at least 56 px tall for answers and 44 px for everything else.
- Use only the design tokens in `docs/02-design-system.md` (they are mirrored in `tailwind.config.ts`). No new colours, fonts or shadows.
- Every element must carry information or be tappable. No decorative badges, emoji, filler taglines or placeholder icons.
- One celebration per screen (see the design doc). Respect `prefers-reduced-motion`.
- Colour is never the only signal: correct/wrong also show ✓/✕ and text.
- The 3D room is decoration behind the UI. The UI must work with the 3D layer switched off or failed.
- No external network calls at runtime except Google Fonts. No HDRI downloads, no model files: build the room from code as in `docs/03-3d-room.md`.
- Keep components small; one component per file; colocate component tests.
- Don't add features, screens or settings that the docs don't describe. If something seems missing, ask.

## Done means

- `pnpm test` and `pnpm build` pass, TypeScript has no errors, ESLint has no errors.
- The milestone's acceptance checks in `docs/06-build-plan.md` pass.
- You tell me what you built, what to click to test it, and anything you were unsure about.
