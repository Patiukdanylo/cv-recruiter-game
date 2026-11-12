import type { AddressInfo } from 'node:net';
import { io as connect, type Socket } from 'socket.io-client';
import { createApp } from './app';
import { loadContent } from './content';

/** A real server on a random port with a controllable clock. */
export async function startTestServer() {
  const content = loadContent();
  const clock = { t: 1_000_000 };
  const server = createApp({ content, now: () => clock.t, publicUrl: 'http://class.test',
    rateLimit: 1000,
  });
  await new Promise<void>((resolve) => server.httpServer.listen(0, resolve));
  const url = `http://localhost:${(server.httpServer.address() as AddressInfo).port}`;
  const sockets: Socket[] = [];

  const client = async () => {
    const s = connect(url, { transports: ['websocket'], forceNew: true });
    sockets.push(s);
    await new Promise<void>((resolve) => s.on('connect', () => resolve()));
    return s;
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const call = <T = any>(s: Socket, event: string, payload: object = {}): Promise<T> =>
    s.timeout(2000).emitWithAck(event, payload);

  const answerOf = (cardId: string) => {
    const card = content.cards.find((c) => c.id === cardId);
    if (!card) throw new Error(cardId);
    return card.answer;
  };

  /** The payload of a right (or wrong) answer to a card, for any card kind. */
  const answerFor = (cardId: string, right = true) => {
    const card = content.cards.find((c) => c.id === cardId)!;
    if (card.kind === 'order') {
      const order = [...card.order!];
      if (!right) order.reverse();
      return { cardId, choice: null, order };
    }
    return { cardId, choice: right ? card.answer : card.answer === 0 ? 1 : 0 };
  };

  const stop = () => {
    sockets.forEach((s) => s.disconnect());
    server.close();
    server.httpServer.close();
  };

  return { url, clock, content, client, call, answerOf, answerFor, stop, server };
}

export function waitFor<T>(s: Socket, event: string): Promise<T> {
  return new Promise((resolve) => s.once(event, resolve));
}
