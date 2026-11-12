import { io } from 'socket.io-client';
import type { Ack } from '@cv/shared';

/** The one Socket.IO client. Same origin: Vite proxies /socket.io to the server in dev. */
export const socket = io({ autoConnect: false, transports: ['websocket', 'polling'] });

/** Emits with an ack and never throws: a timeout becomes a readable error. */
export async function request<T extends object = object>(event: string, payload: object = {}): Promise<Ack<T>> {
  try {
    return await socket.timeout(6000).emitWithAck(event, payload);
  } catch {
    return { ok: false, error: 'No answer from the server. Check your connection.' };
  }
}
