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
- Badge photos need the camera, and phones only allow that over https: run `pnpm dev:https` instead and accept the
  self-signed certificate warning on each phone (the deployed Render URL is https already)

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
5. In the lobby each player dresses their character (the outfit changes their points, ×0.85 to ×1.10), can add an
   optional badge photo, and takes a desk in the hall (5 rows of 8, more rows above 40 players).
6. 5 rounds, 19 cards: three rounds of 4-5 CV / cover-letter cards, 3 AI-screener cards, 3 hire-or-reject finale cards
   (a full made-up CV with a classmate's badge photo or character on it). Before each round the boss walks in and
   explains it (up to 8 s; players can tap through or press **Got it, start**). A game never takes more than 8 minutes (card limits are 12–20 s, see `TIME_BY_KIND`; a test enforces it); click **End round** or **End game** to fit a shorter slot.
7. Between rounds: the race leaderboard. At the end: the top 3 jump on the podium, the 3 most missed concepts, and a
   30-second **Talk it out** pair challenge.
8. **New game** opens a fresh room.

If the room Wi-Fi blocks the laptop's LAN address, use the deployed URL: phones on mobile data work too.
A refresh on a phone or the host is safe: the session resumes where it was.

Privacy: badge photos are opt-in, kept only in the server's memory, never shown on the projector, and deleted when
the game ends. **Scan my own CV** reads the PDF in the phone's browser only; nothing is uploaded. It is a rule-based
simulation, not a real company's screener.

Seated players see the quiz on their own laptop (desktop) or tablet (phone). **Q** / **E** peek at a neighbour's
laptop, **W** looks at the big screen, **S** goes back to your own device.

## Status and to do (help wanted)

The game runs end to end (host + 40 players, 5 rounds), but it is a prototype. Open work:

1. **Polishing** → UI and 3D details: the player end screen still shows the last card, the podium scene is hidden
   behind the host's results panel, your own arms block part of the view when you peek, mobile touch-look is untested.
2. **Proper testing of the user flow** → play it on real phones (iOS + Android) over the LAN and on the deployed URL,
   with a full class. The Playwright e2e passed 4 of 5 runs; find out why the 5th failed. Write down every bug as an issue.
3. **Better questions** → rework `docs/content/cards.json` so every card is interesting and teaches one real point
   about CVs or cover letters (no trick questions, no filler). Check each card against the Coms 3 course material.
4. **Auth** → today anyone who opens `/host` can start a room. Add teacher login for the host side (players should
   stay login-free: name + room code). Keep the session-resume tokens working.

## Working on it together

```
git clone https://github.com/Patiukdanylo/cv-recruiter-game.git
cd cv-recruiter-game
pnpm install
pnpm dev
```

- Make a branch per task (`git switch -c fix/end-screen`), open a pull request, don't push straight to `main`.
- Before a PR, run `pnpm lint && pnpm typecheck && pnpm test` (and `pnpm e2e` if you touched the game flow).
- Pick a task from the list above or the Issues tab and assign yourself, so two people don't do the same thing.
