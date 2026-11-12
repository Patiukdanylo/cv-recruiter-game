import {
  AUTO_CLOSE_MS,
  GRACE_MS,
  PLUS5_MS,
  TIME_PER_CARD_MS,
  answerCount,
  scoreAnswer,
  type AnswerResult,
  type Card,
  type CardFile,
  type CardPayload,
  type HostFinal,
  type LeaderRow,
  type MostMissed,
  type PlayerState,
  type PowerUpAck,
  type PowerUpType,
  type PublicCard,
  type Ranking,
  type Results,
  type RoomPlayers,
} from '@cv/shared';
import type { Current, Player, Room } from './rooms';

/** An error whose message is shown to the user as-is. */
export class GameError extends Error {}

export class Game {
  readonly cards: Map<string, Card>;
  private conceptNames: Map<number, string>;

  constructor(
    readonly content: CardFile,
    private random: () => number = Math.random,
  ) {
    this.cards = new Map(content.cards.map((c) => [c.id, c]));
    this.conceptNames = new Map(content.concepts.map((c) => [c.id, c.name]));
  }

  card(id: string): Card {
    const card = this.cards.get(id);
    if (!card) throw new Error(`Unknown card ${id}`);
    return card;
  }

  conceptName(ids: number[]): string {
    return ids.map((id) => this.conceptNames.get(id) ?? `Concept ${id}`).join(' · ');
  }

  // ---------- cards and timing ----------

  publicCard(card: Card): PublicCard {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { answer, takeaway, fix, ...rest } = card;
    return rest;
  }

  deadline(cur: Current): number {
    return cur.sentAt + TIME_PER_CARD_MS + cur.extraMs;
  }

  payload(room: Room, player: Player, cur: Current, now: number, index = player.cardIndex): CardPayload {
    return {
      card: this.publicCard(this.card(cur.cardId)),
      index,
      total: room.deck.length,
      timeLimitMs: TIME_PER_CARD_MS,
      msLeft: Math.max(0, this.deadline(cur) - now),
      extraMs: cur.extraMs,
      removed: [...cur.removed],
      powerUps: { ...player.powerUps },
    };
  }

  /** The server's auto-close: an unanswered card 1.5 s past its deadline becomes a time-out. */
  closeIfExpired(room: Room, player: Player, now: number): AnswerResult | undefined {
    const cur = player.current;
    if (cur && now > this.deadline(cur) + AUTO_CLOSE_MS) return this.record(room, player, null, now);
    return undefined;
  }

  nextCard(room: Room, player: Player, now: number): CardPayload | { done: true } {
    if (room.status === 'lobby') throw new GameError("The game hasn't started yet.");
    // Ended (by the host, or because everyone finished): the client goes to its results.
    if (room.status === 'ended') return { done: true };
    this.closeIfExpired(room, player, now);
    player.awaitingNext = false;
    if (player.current) return this.payload(room, player, player.current, now);
    if (player.cardIndex >= room.deck.length) return { done: true };
    const cardId = room.deck[player.cardIndex]!;
    player.current = { cardId, sentAt: now, extraMs: 0, removed: [] };
    return this.payload(room, player, player.current, now);
  }

  answer(room: Room, player: Player, cardId: string, choice: number | null, now: number): AnswerResult {
    if (room.status !== 'live') throw new GameError('The game is not running.');
    const cur = player.current;
    if (!cur || cur.cardId !== cardId) throw new GameError('This card is already answered.');
    if (choice !== null) {
      const count = answerCount(this.card(cardId));
      if (choice >= count || cur.removed.includes(choice)) throw new GameError('That answer is not available.');
    }
    return this.record(room, player, choice, now);
  }

  private record(room: Room, player: Player, choice: number | null, now: number): AnswerResult {
    const cur = player.current!;
    const card = this.card(cur.cardId);
    const deadline = this.deadline(cur);
    const timedOut = choice === null || now > deadline + GRACE_MS;
    const correct = !timedOut && choice === card.answer;
    const boss = player.cardIndex === room.deck.length - 1;
    const { points, streak } = scoreAnswer({
      correct,
      msLeft: deadline - now,
      streakBefore: player.streak,
      boss,
    });

    player.answers.push({
      cardId: card.id,
      choice: timedOut ? null : choice,
      correct,
      points,
      msTaken: now - cur.sentAt,
      timedOut,
    });
    player.score += points;
    player.streak = streak;
    player.bestStreak = Math.max(player.bestStreak, streak);
    player.cardIndex += 1;
    player.current = undefined;
    player.awaitingNext = true;
    const last = player.cardIndex >= room.deck.length;
    if (last) player.finishedAt = now;

    return this.result(player, card, timedOut ? null : choice, correct, points, timedOut, last);
  }

  private result(
    player: Player,
    card: Card,
    choice: number | null,
    correct: boolean,
    points: number,
    timedOut: boolean,
    last: boolean,
  ): AnswerResult {
    return {
      cardId: card.id,
      choice,
      correct,
      correctChoice: card.answer,
      points,
      streak: player.streak,
      score: player.score,
      takeaway: card.takeaway,
      concepts: card.concepts,
      conceptName: this.conceptName(card.concepts),
      timedOut,
      fix: card.fix,
      last,
    };
  }

  // ---------- power-ups ----------

  powerUp(room: Room, player: Player, type: PowerUpType, now: number): PowerUpAck {
    if (room.status !== 'live') throw new GameError('The game is not running.');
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
    const count = answerCount(card);
    const fiftyAllowed = (card.kind === 'choice' && count >= 3) || card.kind === 'tapLine';
    if (!fiftyAllowed || cur.removed.length > 0) throw new GameError('50/50 does not work on this card.');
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

  // ---------- ranking, results, stats ----------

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
    return {
      top5: ranked.slice(0, 5).map((p) => ({ name: p.name, score: p.score })),
      finished: ranked.filter((p) => p.cardIndex >= room.deck.length).length,
      playerCount: ranked.length,
    };
  }

  roomPlayers(room: Room): RoomPlayers {
    const players = [...room.players.values()].sort((a, b) => b.joinedAt - a.joinedAt);
    return { count: players.length, names: players.map((p) => p.name) };
  }

  allFinished(room: Room): boolean {
    const players = [...room.players.values()];
    return players.length > 0 && players.every((p) => p.cardIndex >= room.deck.length);
  }

  results(room: Room, player: Player): Results {
    const ranked = this.ranked(room);
    const rankOf = (p: Player) => ranked.indexOf(p) + 1;
    const row = (p: Player): LeaderRow => ({
      name: p.name,
      score: p.score,
      isMe: p === player,
      rank: rankOf(p),
    });
    const top5 = ranked.slice(0, 5).map(row);
    const answers = new Map(player.answers.map((a) => [a.cardId, a]));
    const rows = room.deck.map((id) => {
      const card = this.card(id);
      const a = answers.get(id);
      return {
        cardId: id,
        concepts: card.concepts,
        conceptName: this.conceptName(card.concepts),
        takeaway: card.takeaway,
        correct: a?.correct ?? false,
        answered: a !== undefined,
        points: a?.points ?? 0,
      };
    });
    const missed: string[] = [];
    for (const r of rows) {
      if (r.correct) continue;
      for (const c of r.concepts) {
        const name = this.conceptName([c]);
        if (!missed.includes(name)) missed.push(name);
      }
    }
    return {
      score: player.score,
      correctCount: player.answers.filter((a) => a.correct).length,
      total: room.deck.length,
      bestStreak: player.bestStreak,
      rank: rankOf(player),
      playerCount: ranked.length,
      rows,
      missedConcepts: missed,
      top5,
      me: top5.some((r) => r.isMe) ? undefined : row(player),
      talk: this.content.talk,
    };
  }

  hostFinal(room: Room): HostFinal {
    const ranked = this.ranked(room);
    const playing = ranked.filter((p) => p.answers.length > 0);
    const stats = new Map<number, { right: number; seen: number }>();
    for (const id of room.deck) {
      const card = this.card(id);
      for (const p of playing) {
        const a = p.answers.find((x) => x.cardId === id);
        for (const c of card.concepts) {
          const s = stats.get(c) ?? { right: 0, seen: 0 };
          s.seen += 1;
          if (a?.correct) s.right += 1;
          stats.set(c, s);
        }
      }
    }
    const mostMissed: MostMissed[] = [...stats.entries()]
      .map(([concept, s]) => ({
        concept,
        name: this.conceptName([concept]),
        pctCorrect: s.seen ? Math.round((100 * s.right) / s.seen) : 0,
      }))
      .sort((a, b) => a.pctCorrect - b.pctCorrect || a.concept - b.concept)
      .slice(0, 3);
    return {
      podium: ranked.slice(0, 3).map((p) => ({ name: p.name, score: p.score })),
      mostMissed,
      talk: this.content.talk,
      playerCount: ranked.length,
    };
  }

  /** Finishes the game for everyone: open cards become time-outs. */
  end(room: Room, now: number) {
    if (room.status === 'ended') return;
    for (const p of room.players.values()) if (p.current) this.record(room, p, null, now);
    room.status = 'ended';
    room.endedAt = now;
  }

  playerState(room: Room, player: Player, now: number): PlayerState {
    if (room.status === 'live') this.closeIfExpired(room, player, now);
    const state: PlayerState = {
      status: room.status,
      name: player.name,
      playerCount: room.players.size,
      total: room.deck.length,
      score: player.score,
      streak: player.streak,
      history: player.answers.map((a) => a.correct),
      powerUps: { ...player.powerUps },
      ranking: this.ranking(room),
    };
    if (room.status === 'ended') {
      state.results = this.results(room, player);
    } else if (player.current) {
      state.current = this.payload(room, player, player.current, now);
    } else if (player.awaitingNext && player.answers.length > 0) {
      const a = player.answers[player.answers.length - 1]!;
      const card = this.card(a.cardId);
      const index = player.cardIndex - 1;
      state.lastCard = {
        ...this.payload(room, player, { cardId: a.cardId, sentAt: now, extraMs: 0, removed: [] }, now, index),
        msLeft: 0,
      };
      state.lastResult = this.result(
        player,
        card,
        a.choice,
        a.correct,
        a.points,
        a.timedOut,
        player.cardIndex >= room.deck.length,
      );
    }
    return state;
  }
}
