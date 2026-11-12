# 04 · Architecture

## 1. Overview

```
 Phones (players) ──┐                         ┌── Projector (host)
                    │  WebSocket (Socket.IO)  │
                    ▼                         ▼
           ┌───────────────────────────────────────┐
           │ Node server (Express + Socket.IO)     │
           │  · serves the built React app         │
           │  · rooms, players, scores in memory   │
           │  · loads content/cards.json at start  │
           └───────────────────────────────────────┘
```

One Node process. No database: a game lasts minutes and nothing needs to survive a restart. Rooms are deleted 2 hours after creation or 30 minutes after the last event.

## 2. Repository layout

```
cv-recruiter/
├─ CLAUDE.md
├─ package.json              # pnpm workspaces, root scripts
├─ pnpm-workspace.yaml
├─ docs/                     # these documents + content/cards.json + reference/
├─ packages/shared/
│  └─ src/
│     ├─ config.ts           # TIME_PER_CARD=20, DECK_SIZE=12, POINTS, LIMITS
│     ├─ cards.ts            # zod schema for cards.json + types (Card, PublicCard)
│     ├─ scoring.ts          # scoreAnswer(), streak logic  (unit tested)
│     ├─ protocol.ts         # event names + payload types (zod)
│     └─ index.ts
├─ apps/server/
│  └─ src/
│     ├─ index.ts            # express + socket.io bootstrap, static files, health check
│     ├─ rooms.ts            # Room store (Map), codes, cleanup timer
│     ├─ game.ts             # deck, card timing, answers, power-ups, results, stats
│     ├─ handlers/host.ts    # host:* events
│     ├─ handlers/player.ts  # player:* events
│     └─ *.test.ts
└─ apps/web/
   └─ src/
      ├─ main.tsx, App.tsx   # router
      ├─ styles/tokens.css
      ├─ lib/socket.ts       # one socket.io client, reconnect with token
      ├─ store/              # zustand: session, game, ui
      ├─ routes/
      │  ├─ Join.tsx         # /            and /join?code=KX7Q
      │  ├─ Play.tsx         # /play        lobby → cards → results
      │  └─ Host.tsx         # /host        lobby → live → final
      ├─ components/         # see 02-design-system.md §4
      └─ three/              # Room.tsx, City.tsx, Furniture.tsx, WallScreen.tsx, CameraRig.tsx, quality.ts
```

## 3. Data model (server memory)

```ts
type Room = {
  code: string;               // 4 chars from "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
  hostToken: string;          // nanoid(24); proves host ownership
  status: 'lobby' | 'live' | 'ended';
  deck: string[];             // card ids, from cards.json "defaultDeck"
  createdAt: number; startedAt?: number; endedAt?: number;
  players: Map<string, Player>;   // key: playerId
};

type Player = {
  id: string; token: string;  // token stored on the phone for reconnect
  name: string;               // unique per room, case-insensitive
  socketId?: string; connected: boolean;
  cardIndex: number;          // next card to play (0..deck.length)
  current?: { cardId: string; sentAt: number; extraMs: number; removed: number[] };
  answers: Answer[];
  score: number; streak: number; bestStreak: number;
  powerUps: { plus5: number; fifty: number };   // start at 1 each
  finishedAt?: number;
};

type Answer = { cardId: string; choice: number | null; correct: boolean; points: number; msTaken: number };
```

Limits: 60 players per room, 200 rooms per server.

## 4. Realtime protocol

All payloads are validated with zod on the server; invalid payloads get an `error` event and are ignored. Every ack returns `{ ok: true, ... } | { ok: false, error: string }` with a human-readable error.

### Host → server

| Event | Payload | Ack / effect |
|---|---|---|
| `host:create` | `{}` | `{ ok, code, hostToken }`; host joins socket room `host:<code>` |
| `host:resume` | `{ code, hostToken }` | rejoin after a refresh |
| `host:start` | `{ code, hostToken }` | status → live; broadcast `game:started` |
| `host:end` | `{ code, hostToken }` | status → ended; send `game:ended` to everyone |

### Player → server

| Event | Payload | Ack / effect |
|---|---|---|
| `player:join` | `{ code, name }` | `{ ok, playerId, token, status, playerCount }` |
| `player:resume` | `{ code, token }` | rejoin; returns the current state (lobby, current card, or results) |
| `player:nextCard` | `{}` | `{ ok, card: PublicCard, index, total, timeLimitMs, powerUps }` or `{ ok, done: true }`. Server stores `sentAt`. |
| `player:answer` | `{ cardId, choice }` | `{ ok, result }` (below). Rejected if not the current card or already answered. |
| `player:powerUp` | `{ type: 'plus5' \| 'fifty' }` | plus5 → `{ ok, extraMs: 5000 }`; fifty → `{ ok, removed: number[] }` |
| `player:results` | `{}` | `{ ok, results }` |

`choice` is the option index (`choice`, `verdict`), row index (`tapLine`), word index (`tapWord`), or `null` for a time-out (the client sends it when its timer hits 0; the server also auto-closes a card 1.5 s after its deadline).

`PublicCard` is the card without `answer` and `takeaway`.

```ts
type AnswerResult = {
  correct: boolean; correctChoice: number; points: number;
  streak: number; score: number; takeaway: string; concepts: number[]; timedOut: boolean;
};
type Results = {
  score: number; correctCount: number; total: number; bestStreak: number;
  rank: number; playerCount: number;
  rows: { cardId: string; concepts: number[]; takeaway: string; correct: boolean; points: number }[];
  missedConcepts: number[];
  top5: { name: string; score: number; isMe: boolean }[];
  talk: string;
};
```

### Server → clients (broadcasts)

| Event | To | Payload |
|---|---|---|
| `room:players` | host | `{ count, names: string[] }` on join/leave |
| `game:started` | room | `{ total }` |
| `room:ranking` | room | `{ top5: {name, score}[], finished, playerCount }`, throttled to 1/s |
| `game:ended` | room | players: `{ results }`; host: `{ podium, mostMissed: {concept, pctCorrect}[], talk, playerCount }` |

## 5. Timing and anti-cheat

- The server is the clock. Time left = `timeLimitMs + extraMs − (now − sentAt)`, clamped to 0. Allow 300 ms of grace for network delay. The client timer is only a display.
- Answers arriving after the deadline + grace count as time-outs.
- The answer for a card is only sent after the player answers it.
- Join and answer events are rate limited per socket (10 per second).
- Names: trim, collapse spaces, 1–14 characters, letters, spaces, hyphens and apostrophes only. A small blocklist of offensive words is checked server side.

## 6. Reconnects

The player's `{ code, token }` and the host's `{ code, hostToken }` are kept in `sessionStorage`. On reload or socket reconnect the client sends `player:resume` / `host:resume` and gets back exactly where it was, including the current card and its remaining time.

## 7. Frontend state

- `lib/socket.ts` exports one Socket.IO client with typed `emitWithAck` helpers built from `packages/shared/src/protocol.ts`.
- Zustand stores: `session` (role, code, name, token), `game` (status, card, timer, result, results, ranking), `ui` (panel hidden, quality tier).
- Screens are driven by `game.status` + whether a result is showing. No client-side scoring.
- The 3D scene lives in a `<Canvas>` behind the UI, lazy-loaded with `React.lazy`; the UI renders first.
- Host QR code: `qrcode` npm package, rendered as SVG.

## 8. Config and deploy

- Env: `PORT` (default 3001), `PUBLIC_URL` (used in the join link and QR), `NODE_ENV`.
- `GET /health` returns `{ ok: true, rooms }`.
- Production: `pnpm build && pnpm start`; the server serves `apps/web/dist` and falls back to `index.html` for client routes. Deploy as one service on Render or Railway (WebSockets supported). One instance is enough for a class; no sticky-session setup needed.

## 9. Testing

- `packages/shared`: scoring (correct/wrong/time-out, speed bonus, streak cap, boss × 2), card schema validates `cards.json`, every card in the default deck exists.
- `apps/server`: create → join → start → answer all 12 → results; late answer counts as time-out; double answer rejected; 50/50 never removes the correct option; name uniqueness; reconnect resumes the current card.
- `apps/web`: component tests for `AnswerButton` states and `TimerRing` colour change.
- Playwright smoke: one host page + two player pages; both play the deck; host sees the podium.
