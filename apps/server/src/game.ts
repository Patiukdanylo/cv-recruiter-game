import {
  AUTO_CLOSE_MS,
  GRACE_MS,
  PLUS5_MS,
  answerCount,
  dressMultiplier,
  fiftyAllowed,
  roundOffsets,
  scoreAnswer,
  timeFor,
  toPublicCard,
  type AnswerResult,
  type Avatar,
  type Card,
  type CandidateFace,
  type DeskState,
  type CardFile,
  type CardPayload,
  type HardestCard,
  type HostFinal,
  type HostRoundBoard,
  type LeaderRow,
  type MostMissed,
  type NextCardAck,
  type PlayerState,
  type PowerUpAck,
  type PowerUpType,
  type Ranking,
  type Results,
  type RoomPlayers,
  type RoundInfo,
  type RoundSummary,
  type Table,
} from '@cv/shared';
import type { Answer, Current, Player, Room } from './rooms';

/** An error whose message is shown to the user as-is. */
export class GameError extends Error {}

/** A disconnected player stops holding up the round after this long. */
export const STRAGGLER_GRACE_MS = 20_000;

const pct = (part: number, whole: number) => (whole ? Math.round((100 * part) / whole) : 0);
const sameOrder = (a: number[] | undefined, b: number[] | undefined) =>
  !!a && !!b && a.length === b.length && a.every((v, i) => v === b[i]);

export class Game {
  readonly cards: Map<string, Card>;
  private conceptNames: Map<number, string>;
  /** Deck index where each round starts, plus the deck length: [0, 8, 16, …]. */
  private offsets: number[];

  constructor(
    readonly content: CardFile,
    private random: () => number = Math.random,
  ) {
    this.cards = new Map(content.cards.map((c) => [c.id, c]));
    this.conceptNames = new Map(content.concepts.map((c) => [c.id, c.name]));
    this.offsets = roundOffsets(content);
  }

  get rounds() {
    return this.content.rounds.length;
  }

  card(id: string): Card {
    const card = this.cards.get(id);
    if (!card) throw new Error(`Unknown card ${id}`);
    return card;
  }

  conceptName(ids: number[]): string {
    return ids.map((id) => this.conceptNames.get(id) ?? `Concept ${id}`).join(' · ');
  }

  // ---------- rounds ----------

  roundStart = (r: number) => this.offsets[r] ?? this.offsets.at(-1)!;
  roundEnd = (r: number) => this.offsets[r + 1] ?? this.offsets.at(-1)!;
  roundSize = (r: number) => this.roundEnd(r) - this.roundStart(r);
  roundOf = (index: number) => {
    let r = 0;
    while (r < this.rounds - 1 && index >= this.offsets[r + 1]!) r += 1;
    return r;
  };

  roundInfo(r: number): RoundInfo {
    const round = this.content.rounds[r]!;
    return {
      round: r,
      rounds: this.rounds,
      title: round.title,
      subtitle: round.subtitle,
      cardsInRound: this.roundSize(r),
      startIndex: this.roundStart(r),
      boss: round.boss,
    };
  }

  /** Done with the current round: every card of it played or skipped. */
  roundDone(room: Room, player: Player): boolean {
    return !player.current && player.cardIndex >= this.roundEnd(room.round);
  }

  /** Everyone still playing is done; a player gone for 20 s doesn't hold the room up. */
  allRoundDone(room: Room, now: number): boolean {
    if (room.status !== 'round') return false;
    const players = [...room.players.values()];
    const holding = players.some(
      (p) =>
        !this.roundDone(room, p) &&
        (p.connected || now - (p.disconnectedAt ?? now) < STRAGGLER_GRACE_MS),
    );
    return players.some((p) => this.roundDone(room, p)) && !holding;
  }

  private snapshotRanks(room: Room) {
    room.roundRanks = new Map(this.ranked(room).map((p, i) => [p.id, i + 1]));
    room.roundScores = new Map([...room.players.values()].map((p) => [p.id, p.score]));
  }

  /** Photos only live as long as the game: gone once it ends. */
  private dropPhotos(room: Room) {
    for (const p of room.players.values()) p.photo = undefined;
  }

  start(room: Room, now: number) {
    if (room.status !== 'lobby') throw new GameError('The game has already started.');
    if (room.players.size < 1) throw new GameError('Wait for at least one player.');
    room.status = 'round';
    room.round = 0;
    room.startedAt = now;
    room.roundStartedAt = now;
    this.snapshotRanks(room);
  }

  nextRound(room: Room, now: number) {
    if (room.status !== 'break') throw new GameError('Finish this round first.');
    room.round += 1;
    room.status = 'round';
    room.roundStartedAt = now;
    this.snapshotRanks(room);
  }

  /** Ends the round: open cards time out, unplayed cards are skipped. Returns true if the game is over. */
  closeRound(room: Room, now: number): boolean {
    if (room.status !== 'round') return room.status === 'ended';
    const end = this.roundEnd(room.round);
    for (const p of room.players.values()) {
      if (p.current) this.record(room, p, null, undefined, now);
      this.skipTo(room, p, end);
    }
    if (room.round >= this.rounds - 1) {
      room.status = 'ended';
      room.endedAt = now;
      this.dropPhotos(room);
      return true;
    }
    room.status = 'break';
    return false;
  }

  /** Marks cards up to `index` as not played (late join, round closed early). */
  private skipTo(room: Room, p: Player, index: number) {
    while (p.cardIndex < index) {
      p.answers.push({
        cardId: room.deck[p.cardIndex]!,
        round: this.roundOf(p.cardIndex),
        choice: null,
        correct: false,
        points: 0,
        msTaken: 0,
        timedOut: true,
        skipped: true,
      });
      p.cardIndex += 1;
      p.streak = 0;
    }
  }

  /** A player who joins after the start begins at the current round (or the next one, in a break). */
  placeLateJoiner(room: Room, player: Player) {
    if (room.status === 'round') this.skipTo(room, player, this.roundStart(room.round));
    if (room.status === 'break') this.skipTo(room, player, this.roundEnd(room.round));
  }

  /** Finishes the game for everyone now: open cards become time-outs. */
  end(room: Room, now: number) {
    if (room.status === 'ended') return;
    for (const p of room.players.values()) if (p.current) this.record(room, p, null, undefined, now);
    room.status = 'ended';
    room.endedAt = now;
    this.dropPhotos(room);
  }

  // ---------- characters and the table ----------

  setAvatar(room: Room, player: Player, avatar: Avatar, sit: boolean) {
    // Once you sit down in a running game the outfit (and its score multiplier) is locked.
    if (player.seated && room.status !== 'lobby') throw new GameError('Your outfit is locked once the game has started.');
    player.avatar = { ...avatar };
    if (sit) player.seated = true;
  }

  setPhoto(room: Room, player: Player, photo: string | null) {
    if (room.status === 'ended') throw new GameError('The game has ended.');
    player.photo = photo ?? undefined;
  }

  /** What each laptop at the table shows: thinking on card n, or the pick once answered. */
  desk(room: Room, p: Player): DeskState {
    if (room.status !== 'round') return { cardIndex: p.cardIndex, state: 'idle' };
    if (p.current) return { cardIndex: p.cardIndex, state: 'thinking' };
    const a = p.answers.at(-1);
    if (a && !a.skipped && p.cardIndex > this.roundStart(room.round))
      return { cardIndex: p.cardIndex - 1, state: 'answered', pick: a.choice };
    return { cardIndex: p.cardIndex, state: 'idle' };
  }

  table(room: Room): Table {
    return {
      seats: [...room.players.values()]
        .sort((a, b) => a.seat - b.seat)
        .map((p) => ({
          seat: p.seat,
          name: p.name,
          avatar: p.avatar,
          seated: p.seated,
          score: p.score,
          streak: p.streak,
          connected: p.connected,
          desk: this.desk(room, p),
        })),
    };
  }

  /** A classmate's face for a hire card: someone with a badge photo first, not yourself, not twice. */
  private pickFace(room: Room, player: Player): string {
    const others = [...room.players.values()].filter((p) => p !== player);
    const pool = (xs: Player[]) => {
      const fresh = xs.filter((p) => !player.facesSeen.includes(p.id));
      return fresh.length ? fresh : xs;
    };
    const withPhoto = pool(others.filter((p) => p.photo));
    const choices = withPhoto.length ? withPhoto : pool(others);
    const pick = choices.length ? choices[Math.floor(this.random() * choices.length)]! : player;
    player.facesSeen.push(pick.id);
    return pick.id;
  }

  private face(room: Room, cur: Current): CandidateFace | undefined {
    if (!cur.faceOf) return undefined;
    const p = room.players.get(cur.faceOf);
    if (!p) return undefined;
    return { photo: p.photo, avatar: p.avatar };
  }

  // ---------- cards and timing ----------

  deadline(cur: Current): number {
    return cur.sentAt + timeFor(this.card(cur.cardId).kind) + cur.extraMs;
  }

  payload(room: Room, player: Player, cur: Current, now: number, index = player.cardIndex): CardPayload {
    const card = this.card(cur.cardId);
    const round = this.roundOf(index);
    return {
      card: toPublicCard(card),
      index,
      total: room.deck.length,
      roundIndex: index - this.roundStart(round),
      roundSize: this.roundSize(round),
      round,
      face: this.face(room, cur),
      boss: index === this.roundEnd(round) - 1,
      timeLimitMs: timeFor(card.kind),
      msLeft: Math.max(0, this.deadline(cur) - now),
      extraMs: cur.extraMs,
      removed: [...cur.removed],
      powerUps: { ...player.powerUps },
    };
  }

  /** The server's auto-close: an unanswered card 1.5 s past its deadline becomes a time-out. */
  closeIfExpired(room: Room, player: Player, now: number): AnswerResult | undefined {
    const cur = player.current;
    if (cur && now > this.deadline(cur) + AUTO_CLOSE_MS) return this.record(room, player, null, undefined, now);
    return undefined;
  }

  nextCard(room: Room, player: Player, now: number): NextCardAck {
    if (room.status === 'lobby') throw new GameError("The game hasn't started yet.");
    // Ended (by the host, or after the last round): the client goes to its results.
    if (room.status === 'ended') return { done: true };
    if (room.status === 'round') this.closeIfExpired(room, player, now);
    player.awaitingNext = false;
    if (player.current) return this.payload(room, player, player.current, now);
    if (room.status === 'break' || player.cardIndex >= this.roundEnd(room.round))
      return { waiting: true, summary: this.summary(room, player) };
    const cardId = room.deck[player.cardIndex]!;
    player.current = { cardId, sentAt: now, extraMs: 0, removed: [] };
    if (this.card(cardId).kind === 'hire') player.current.faceOf = this.pickFace(room, player);
    return this.payload(room, player, player.current, now);
  }

  answer(
    room: Room,
    player: Player,
    cardId: string,
    choice: number | null,
    order: number[] | undefined,
    now: number,
  ): AnswerResult {
    if (room.status !== 'round') throw new GameError('This round is over.');
    const cur = player.current;
    if (!cur || cur.cardId !== cardId) throw new GameError('This card is already answered.');
    const card = this.card(cardId);
    if (card.kind === 'order') {
      if (order !== undefined) {
        const n = card.rows.length;
        const valid = order.length === n && new Set(order).size === n && order.every((i) => i < n);
        if (!valid) throw new GameError('Put every item in order first.');
      }
    } else if (choice !== null && (choice >= answerCount(card) || cur.removed.includes(choice))) {
      throw new GameError('That answer is not available.');
    }
    return this.record(room, player, choice, order, now);
  }

  private record(room: Room, player: Player, choice: number | null, order: number[] | undefined, now: number) {
    const cur = player.current!;
    const card = this.card(cur.cardId);
    const deadline = this.deadline(cur);
    const isOrder = card.kind === 'order';
    const gave = isOrder ? order !== undefined : choice !== null;
    const timedOut = !gave || now > deadline + GRACE_MS;
    const correct = !timedOut && (isOrder ? sameOrder(order, card.order) : choice === card.answer);
    const index = player.cardIndex;
    const round = this.roundOf(index);
    const { points, streak } = scoreAnswer({
      correct,
      msLeft: deadline - now,
      streakBefore: player.streak,
      boss: index === this.roundEnd(round) - 1,
      limitMs: timeFor(card.kind),
      dress: dressMultiplier(player.avatar),
    });

    const answer: Answer = {
      cardId: card.id,
      round,
      choice: timedOut || isOrder ? null : choice,
      order: !timedOut && isOrder ? order : undefined,
      correct,
      points,
      msTaken: now - cur.sentAt,
      timedOut,
    };
    player.answers.push(answer);
    player.score += points;
    player.streak = streak;
    player.bestStreak = Math.max(player.bestStreak, streak);
    player.cardIndex += 1;
    player.current = undefined;
    player.awaitingNext = true;
    if (player.cardIndex >= room.deck.length) player.finishedAt = now;
    return this.result(room, player, answer, index);
  }

  private result(room: Room, player: Player, a: Answer, index: number): AnswerResult {
    const card = this.card(a.cardId);
    return {
      cardId: card.id,
      choice: a.choice,
      correct: a.correct,
      correctChoice: card.answer,
      order: a.order,
      correctOrder: card.order,
      flags: card.kind === 'count' ? card.rows.flatMap((r, i) => (r.flag ? [i] : [])) : undefined,
      points: a.points,
      streak: player.streak,
      score: player.score,
      takeaway: card.takeaway,
      concepts: card.concepts,
      conceptName: this.conceptName(card.concepts),
      timedOut: a.timedOut,
      fix: card.fix,
      roundLast: index === this.roundEnd(this.roundOf(index)) - 1,
      last: index === room.deck.length - 1,
    };
  }

  // ---------- power-ups ----------

  powerUp(room: Room, player: Player, type: PowerUpType, now: number): PowerUpAck {
    if (room.status !== 'round') throw new GameError('This round is over.');
    this.closeIfExpired(room, player, now);
    const cur = player.current;
    if (!cur) throw new GameError('Power-ups only work before you answer.');
    if (player.powerUps[type] < 1) throw new GameError('You already used this power-up.');

    if (type === 'plus5') {
      if (now > this.deadline(cur) + GRACE_MS) throw new GameError("Time's already up.");
      cur.extraMs += PLUS5_MS;
      player.powerUps.plus5 -= 1;
      return { extraMs: cur.extraMs, powerUps: { ...player.powerUps } };
    }

    const card = this.card(cur.cardId);
    if (!fiftyAllowed(card) || cur.removed.length > 0) throw new GameError('50/50 does not work on this card.');
    const count = answerCount(card);
    const wrong = Array.from({ length: count }, (_, i) => i).filter((i) => i !== card.answer);
    // Fisher–Yates, then remove wrong options until 2 remain.
    for (let i = wrong.length - 1; i > 0; i--) {
      const j = Math.floor(this.random() * (i + 1));
      [wrong[i], wrong[j]] = [wrong[j]!, wrong[i]!];
    }
    cur.removed = wrong.slice(0, count - 2).sort((a, b) => a - b);
    player.powerUps.fifty -= 1;
    return { removed: [...cur.removed], powerUps: { ...player.powerUps } };
  }

  // ---------- ranking, summaries, results, stats ----------

  ranked(room: Room): Player[] {
    return [...room.players.values()].sort(
      (a, b) =>
        b.score - a.score ||
        (a.finishedAt ?? Infinity) - (b.finishedAt ?? Infinity) ||
        a.joinedAt - b.joinedAt,
    );
  }

  ranking(room: Room): Ranking {
    const ranked = this.ranked(room);
    const finished =
      room.status === 'lobby'
        ? 0
        : room.status === 'round'
          ? ranked.filter((p) => this.roundDone(room, p)).length
          : ranked.length;
    return {
      top5: ranked.slice(0, 5).map((p) => ({ name: p.name, score: p.score, avatar: p.avatar })),
      finished,
      playerCount: ranked.length,
      round: room.round,
    };
  }

  roomPlayers(room: Room): RoomPlayers {
    const players = [...room.players.values()].sort((a, b) => b.joinedAt - a.joinedAt);
    return { count: players.length, names: players.map((p) => p.name) };
  }

  /** Leaderboard rows with "▲ n" relative to the start of the round. */
  private leaders(room: Room, player?: Player) {
    const ranked = this.ranked(room);
    const rows: LeaderRow[] = ranked.map((p, i) => ({
      name: p.name,
      score: p.score,
      isMe: p === player,
      rank: i + 1,
      delta: (room.roundRanks.get(p.id) ?? i + 1) - (i + 1),
      avatar: p.avatar,
    }));
    const top5 = rows.slice(0, 5);
    const mine = player ? rows[ranked.indexOf(player)] : undefined;
    return { rows, top5, mine, me: mine && mine.rank > 5 ? mine : undefined };
  }

  summary(room: Room, player: Player): RoundSummary {
    const r = room.round;
    const played = player.answers.filter((a) => a.round === r);
    const { rows, top5, mine, me } = this.leaders(room, player);
    return {
      round: r,
      rounds: this.rounds,
      title: this.content.rounds[r]!.title,
      roundScore: played.reduce((s, a) => s + a.points, 0),
      roundCorrect: played.filter((a) => a.correct).length,
      roundTotal: this.roundSize(r),
      score: player.score,
      rank: mine?.rank ?? rows.length,
      delta: mine?.delta ?? 0,
      playerCount: rows.length,
      top5,
      me,
      nextTitle: this.content.rounds[r + 1]?.title,
    };
  }

  /** Per card: right answers among the players who actually played it. */
  private cardStats(room: Room, ids: string[]) {
    return ids.map((cardId) => {
      let right = 0;
      let seen = 0;
      for (const p of room.players.values()) {
        const a = p.answers.find((x) => x.cardId === cardId);
        if (!a || a.skipped) continue;
        seen += 1;
        if (a.correct) right += 1;
      }
      return { cardId, right, seen };
    });
  }

  board(room: Room): HostRoundBoard {
    const r = room.round;
    const stats = this.cardStats(room, room.deck.slice(this.roundStart(r), this.roundEnd(r)));
    const right = stats.reduce((s, c) => s + c.right, 0);
    const seen = stats.reduce((s, c) => s + c.seen, 0);
    const worst = stats
      .filter((c) => c.seen > 0)
      .sort((a, b) => a.right / a.seen - b.right / b.seen)[0];
    let hardest: HardestCard | undefined;
    if (worst) {
      const card = this.card(worst.cardId);
      hardest = {
        cardId: card.id,
        candidate: card.candidate.name,
        prompt: card.prompt,
        conceptName: this.conceptName(card.concepts),
        takeaway: card.takeaway,
        pctCorrect: pct(worst.right, worst.seen),
      };
    }
    const ranked = this.ranked(room);
    const { rows } = this.leaders(room);
    const climber = rows.reduce<LeaderRow | undefined>(
      (best, row) => ((row.delta ?? 0) > (best?.delta ?? 0) ? row : best),
      undefined,
    );
    return {
      round: r,
      rounds: this.rounds,
      title: this.content.rounds[r]!.title,
      nextTitle: this.content.rounds[r + 1]?.title,
      leaders: rows.slice(0, 10).map(({ name, score, rank, delta, avatar }, i) => ({
        name,
        score,
        rank,
        delta: delta ?? 0,
        avatar,
        prevScore: room.roundScores.get(ranked[i]!.id) ?? 0,
        prevRank: room.roundRanks.get(ranked[i]!.id) ?? rank,
        streak: ranked[i]!.streak,
      })),
      accuracy: pct(right, seen),
      hardest,
      climber: climber ? { name: climber.name, delta: climber.delta ?? 0 } : undefined,
      playerCount: rows.length,
    };
  }

  results(room: Room, player: Player): Results {
    const { top5, mine, me } = this.leaders(room, player);
    const answers = new Map(player.answers.map((a) => [a.cardId, a]));
    const rows = room.deck.map((id, i) => {
      const card = this.card(id);
      const a = answers.get(id);
      return {
        cardId: id,
        round: this.roundOf(i),
        concepts: card.concepts,
        conceptName: this.conceptName(card.concepts),
        takeaway: card.takeaway,
        correct: a?.correct ?? false,
        answered: !!a && !a.skipped,
        points: a?.points ?? 0,
      };
    });
    const missed: string[] = [];
    for (const r of rows) {
      if (r.correct || !r.answered) continue;
      for (const c of r.concepts) {
        const name = this.conceptName([c]);
        if (!missed.includes(name)) missed.push(name);
      }
    }
    const fastest = player.answers.filter((a) => a.correct).map((a) => a.msTaken);
    return {
      score: player.score,
      correctCount: player.answers.filter((a) => a.correct).length,
      total: room.deck.length,
      bestStreak: player.bestStreak,
      rank: mine?.rank ?? room.players.size,
      playerCount: room.players.size,
      rows,
      missedConcepts: missed,
      top5,
      me,
      talk: this.content.talk,
      fastestMs: fastest.length ? Math.min(...fastest) : undefined,
    };
  }

  hostFinal(room: Room): HostFinal {
    const stats = new Map<number, { right: number; seen: number }>();
    let right = 0;
    let seen = 0;
    for (const c of this.cardStats(room, room.deck)) {
      right += c.right;
      seen += c.seen;
      for (const concept of this.card(c.cardId).concepts) {
        const s = stats.get(concept) ?? { right: 0, seen: 0 };
        s.right += c.right;
        s.seen += c.seen;
        stats.set(concept, s);
      }
    }
    const mostMissed: MostMissed[] = [...stats.entries()]
      .filter(([, s]) => s.seen > 0)
      .map(([concept, s]) => ({ concept, name: this.conceptName([concept]), pctCorrect: pct(s.right, s.seen) }))
      .sort((a, b) => a.pctCorrect - b.pctCorrect || a.concept - b.concept)
      .slice(0, 3);
    return {
      podium: this.ranked(room)
        .slice(0, 3)
        .map((p) => ({ name: p.name, score: p.score, avatar: p.avatar })),
      mostMissed,
      talk: this.content.talk,
      playerCount: room.players.size,
      accuracy: pct(right, seen),
      answers: seen,
    };
  }

  playerState(room: Room, player: Player, now: number): PlayerState {
    if (room.status === 'round') this.closeIfExpired(room, player, now);
    const state: PlayerState = {
      status: room.status,
      name: player.name,
      playerCount: room.players.size,
      total: room.deck.length,
      roundInfo: room.status === 'lobby' ? undefined : this.roundInfo(room.round),
      seat: player.seat,
      avatar: player.avatar,
      seated: player.seated,
      hasPhoto: !!player.photo,
      score: player.score,
      streak: player.streak,
      history: player.answers.map((a) => a.correct),
      powerUps: { ...player.powerUps },
      ranking: this.ranking(room),
    };
    if (room.status === 'ended') {
      state.results = this.results(room, player);
      return state;
    }
    if (room.status === 'lobby') return state;
    if (player.current) {
      state.current = this.payload(room, player, player.current, now);
      return state;
    }
    const a = player.answers.at(-1);
    if (player.awaitingNext && a && !a.skipped) {
      const index = player.cardIndex - 1;
      state.lastCard = {
        ...this.payload(room, player, { cardId: a.cardId, sentAt: now, extraMs: 0, removed: [] }, now, index),
        msLeft: 0,
      };
      state.lastResult = this.result(room, player, a, index);
    }
    if (room.status === 'break' || this.roundDone(room, player)) state.summary = this.summary(room, player);
    return state;
  }
}
