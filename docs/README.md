# CV Recruiter: development handoff

CV Recruiter is a live classroom quiz. Students (20–25, HBO-ICT) play on their phones as recruiters at a fictional company, **Kestrel Labs**, and judge CV and cover letter excerpts. The teacher's laptop runs the host screen on the projector. One game takes about **8 minutes** and runs right after the 30-minute "CV & cover letters" part of the flipped classroom.

## How to use these docs with Claude Code

1. Create an empty folder for the project and copy this whole `cv-recruiter-docs` folder into it as `docs/` (keep `reference/` and `content/` inside it).
2. Move `docs/CLAUDE.md` to the project root, so Claude Code loads it automatically.
3. Start Claude Code in the project folder and send:

   > Read CLAUDE.md and every file in docs/. Then build milestone 1 from docs/06-build-plan.md. Stop when its acceptance checks pass and tell me what to test.

4. Test what it built, then ask for the next milestone. Do one milestone per request.

## What's in here

| File | What it covers |
|---|---|
| `CLAUDE.md` | Rules for Claude Code: stack, commands, conventions, what not to do |
| `01-product.md` | Who it's for, the classroom session, screens, user flows, game rules and scoring |
| `02-design-system.md` | Colours, type, spacing, components and motion of the approved "glass office" look |
| `03-3d-room.md` | The 3D meeting room: every object, material, light and camera setting |
| `04-architecture.md` | Tech stack, folder structure, realtime protocol, data model, security |
| `05-content.md` | How cards work, how they map to the 16 key concepts, how to add cards |
| `06-build-plan.md` | 7 milestones in build order, each with acceptance checks |
| `content/cards.json` | The question bank: 19 cards, a default deck of 12 |
| `reference/prototype.html` | The approved look-test. Open it in a browser. It is the visual source of truth |

## Decisions already made

- **UI:** React 18 + TypeScript + Vite + Tailwind CSS.
- **3D:** three.js through `@react-three/fiber` and `@react-three/drei`, built from code (no downloaded models).
- **Backend:** Node.js + TypeScript + Socket.IO, with game state in memory. Sessions last minutes, so no database is needed.
- **Deploy:** one Node service that also serves the built web app (for example on Render or Railway).
- **Content:** CV and cover letters only. Interview content belongs to the second part of the session and is out of scope.
