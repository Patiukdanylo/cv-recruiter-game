# CV Recruiter

Live classroom quiz for the Coms 3 flipped classroom (CV & cover letters part).
Students judge CV and cover letter excerpts on their phones; the teacher hosts on the projector.

- Rules for Claude Code: `CLAUDE.md`
- Specs and build order: `docs/` (start with `docs/README.md`, then `docs/06-build-plan.md`)
- Question bank: `docs/content/cards.json`
- Visual source of truth: `docs/reference/prototype.html`

## Run it locally

```
pnpm install
pnpm dev
```

- Host (projector): http://localhost:5173/host
- Players: scan the QR code, or go to the address on the host screen (same Wi-Fi as the laptop)
- Add `?no3d` to any URL to skip the 3D room

## Checks

```
pnpm test        # unit + socket tests
pnpm e2e         # host + 2 players play a full game in Chromium
pnpm load        # 40 bot players against a running server (pnpm dev first)
pnpm lint && pnpm typecheck && pnpm build
```

## Run it in class

1. Deploy once: push the repo to GitHub, then on Render choose New → Blueprint and pick the repo (`render.yaml` does the rest).
2. Before class, open `https://<your-app>.onrender.com/health` so the free instance wakes up (takes ~1 min).
3. On the projector laptop open `/host`. The QR code and room code appear on the right.
4. Students scan the QR code or type the address and code. Wait for the count, then click **Start**.
5. Each player gets 12 cards, 20 s each. The game ends by itself when everyone is done, or click **End game**.
6. Final screen: podium, the 3 most missed concepts, and a 30-second **Talk it out** pair challenge.
7. **New game** opens a fresh room.

If the room Wi-Fi blocks the laptop's LAN address, use the deployed URL: phones on mobile data work too.
A refresh on a phone or the host is safe: the session resumes where it was.
