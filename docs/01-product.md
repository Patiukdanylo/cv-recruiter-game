# 01 · Product

## 1. Context

**The session.** A 90-minute flipped classroom for final-year HBO-ICT students:

| # | Part | Time |
|---|---|---|
| 1 | Video intro: "we come from a big corporate company" | 2 min |
| 2 | First part: CV and cover letters (3 presenters × 5 key points) | ~30 min |
| 3 | **CV Recruiter game (this product)** | **~8 min** |
| 4 | Second part: interviews | ~30 min |
| 5 | Interview simulation | ~8 min |

The game checks and anchors what part 2 just taught. It covers **CV and cover letters only**, never interviews.

**The story.** The intro video says the presenters come from a big corporate company. The game continues that story: students sit in **Kestrel Labs'** meeting room on a high floor and review real-looking applications for the Talent team.

**Audience.** Students aged 20–25, playing on their own phones, in one room, at the same time. They are used to Instagram, TikTok, Spotify Wrapped and Kahoot. The tone is a confident, modern workplace, not a children's game.

**Host.** The teacher or a presenter, on a laptop connected to the projector.

## 2. Goals

1. Every student practises the 16 key concepts (see `05-content.md`) in about 5 minutes of play.
2. Each answer teaches one rule in one line, right after the student answers.
3. The class ends with something to discuss: the concepts the room missed most, and a 30-second pair challenge.
4. Joining takes under 30 seconds: no account, no app install.

Non-goals: accounts, saved history, teacher dashboards across sessions, card editor UI, interview content, translations (English only in v1).

## 3. Roles and devices

| Role | Device | Sees |
|---|---|---|
| Host | Laptop on a projector, 16:9 | 3D room full screen; room code + QR; live ranking on the wall screen; end-of-game podium and concept stats |
| Player | Phone (also works on a laptop) | 3D room behind a glass panel; join, cards, feedback, results |

## 4. Flow and timing (8 minutes)

1. **Join (≈1 min).** Host opens `/host`, a room is created, the projector shows the code (4 characters, e.g. `KX7Q`), a QR code and the join URL. Students scan, enter code (prefilled from QR) and first name, tap **Join**.
2. **Lobby.** Players see "You're in" with the number of players. The host sees names appear, then clicks **Start**.
3. **Play (≈5 min).** Every player gets the same 12 cards in the same order and plays at their own pace. Each card has a 20-second timer. After each answer, a feedback sheet shows the result and the rule. The host screen shows the live ranking and how many players have finished.
4. **Results (≈2 min).** A player sees their results as soon as they finish card 12. When all players finish, or the host clicks **End game**, the host screen shows the podium, the 3 most-missed concepts and the "Talk it out" pair challenge for discussion.

## 5. Screens

### Player (phone)

**P1 · Join**: inputs: Room code (4 chars, uppercase, letters/digits, prefilled from `?code=`), First name (1–14 chars). One button: **Join**. Errors in plain words under the field: "No room with this code. Check the projector." / "That name is taken in this room. Add your last initial."

**P2 · Lobby**: "You're in, Mila." Player count ("23 players joined"). Line: "The game starts when your teacher clicks Start." No other content.

**P3 · Card** (the main screen)
- Top HUD: circular timer (12–20 s, turns red under 5 s), progress steps (12 segments: done-correct, done-wrong, current, upcoming), score, streak chip when streak ≥ 2.
- The document: a white "paper" card showing a CV or cover letter excerpt: document type and section, candidate name, "Applying for: …", 1–4 rows. For `choice` cards the problem area is highlighted; for `tapLine` and `tapWord` it is not, because finding it is the task.
- The question text.
- Answers (depends on card kind, see section 6).
- Power-ups: **+5 s** and **50/50**, each with uses left ("1 left").

**P4 · Feedback sheet**: slides up over the card after answering or when time runs out. Contents: ✓ or ✕ icon, title ("Good call" / "Not this one" / "Time's up"), concept name, points earned (+137), streak (×3), one-line takeaway, button **Next candidate** (on the last card: **See my results**). The card behind shows the correct answer marked green and a wrong pick marked red.

**P5 · Results**
- Hero: total points (count-up animation), "9 of 12 right", best streak, rank ("#4 of 28").
- **What to remember**: one row per card: ✓/✕, concept name, takeaway, points.
- **Revisit before you apply**: names of the concepts this player missed (hidden if none).
- **Talk it out**: the pair challenge text (same for all players) with a **Start 30 s** button that runs a visible countdown.
- Top 5 leaderboard with the player's own row highlighted; if they are not in the top 5, their row is shown below it.

### Host (projector)

**H1 · Lobby**: 3D room, camera on the wall screen. Overlay: join URL, QR code, big room code, player count, player names as they join (newest first, max 40 visible + "and 12 more"), button **Start** (enabled at ≥ 1 player).

**H2 · Live**: the wall screen in the 3D room shows the live top 5 (updates at most once a second). Overlay: "18 of 28 finished", **End game** button, elapsed time.

**H3 · Final**: podium (top 3 with scores), "Most missed" (3 concepts with % of the room correct, lowest first), and the "Talk it out" challenge in large text. Button **New game** (new room code).

## 6. Card kinds

All card text comes from `content/cards.json`.

| Kind | What the player does | Answer UI |
|---|---|---|
| `choice` | Reads a highlighted line, picks the best option | 2–4 buttons labelled A–D |
| `tapLine` | Taps the weakest row in the document | The document rows become buttons, numbered 1–4 |
| `tapWord` | Taps the misspelled word | Each word of the marked row becomes a button |
| `verdict` | Decides on a whole mini application | Two buttons **Reject** (left) / **Invite** (right); also swipe the paper left or right |

The last card of the deck is the **boss card** (points ×2). In the default deck it is a `verdict` card.

## 7. Rules and scoring

All numbers live in `packages/shared/src/config.ts`.

- Timer: 12–20 s per card depending on the kind (`TIME_BY_KIND`). The server starts it when it sends the card. A whole game is at most 8 minutes (`MAX_GAME_MS`, enforced by a test).
- Correct answer: `100 + round(50 × secondsLeft / 20) + streakBonus`, where `streakBonus = 10 × min(streak − 1, 5)` and `streak` already includes this answer. Boss card: × 2.
- Wrong answer or time out: 0 points, streak resets to 0.
- **+5 s**: one use per game. Adds 5 s to the current card's timer (server side). Not usable after answering.
- **50/50**: one use per game. Only on `choice` cards with ≥ 3 options and `tapLine` cards. Removes wrong options until 2 remain (server picks which, randomly).
- A player can't go back to an earlier card or answer twice.
- Late joiners (after Start) can join and play the deck from card 1 until the host ends the game.
- When the host ends the game, unfinished players get their results for the cards they answered; the remaining cards count as "not answered".

Example: correct with 14.8 s left, streak 3 → 100 + 37 + 20 = 157.

## 8. Content rules

- Real-looking but fictional people and companies. Sample candidates: Mei Tanaka, Omar Siddiqui, Sofia Marín, Kwame Mensah, Liam O'Connor, Yuna Park, Daan de Vries, Lucas Ferreira, Aisha Bello, Elena Popescu. Companies: Kestrel Labs (us), Northdesk, Brightwell Insurance, Rivet Systems.
- Each takeaway is one sentence, max ~110 characters, a rule the student can apply to their own CV.
- Each card maps to 1–2 of the 16 key concepts.

## 9. Success criteria for the session

- 90 % of students join within 60 seconds of the code appearing.
- The deck is finished by most of the class within 5 minutes of Start.
- The host's "Most missed" view gives the presenter something specific to discuss.
- Works on iOS Safari 16+ and Android Chrome 110+ over the school Wi-Fi with 40 players.
