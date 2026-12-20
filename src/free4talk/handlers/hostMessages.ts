import { MAX_CHAT_HISTORY } from '../session';
import type { RouterContext } from './types';
import type { Participant, Role } from '../protocol';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isParticipant = (value: unknown): value is Participant =>
  isRecord(value) && typeof value.id === 'string' &&
  (value.role === 'OWNER' || value.role === 'GUEST');

export function handleHostMessage(context: RouterContext, message: { cmd: string; data?: unknown }): boolean {
  const { bridge, meRef, participantsRef, snapshotRef, chatRef } = context;
  if (message.cmd === 'ME' && isRecord(message.data) && typeof message.data.id === 'string' &&
      (message.data.role === 'OWNER' || message.data.role === 'GUEST')) {
    const identity = { id: message.data.id, role: message.data.role as Role };
    meRef.current = identity;
    context.setMe(identity);
  } else if (message.cmd === 'PARTICIPANT_LIST' && Array.isArray(message.data)) {
    const list = message.data.filter(isParticipant);
    participantsRef.current = list;
    context.setParticipants(list);
    if (meRef.current?.role === 'OWNER') {
      const recipients = list.filter(p => p.id !== meRef.current?.id).map(p => p.id);
      if (recipients.length && snapshotRef.current)
        bridge.send(recipients, { app: 'F4T_CHESS', type: 'STATE', snapshot: snapshotRef.current }, 'TCP');
      if (recipients.length)
        bridge.send(recipients, { app: 'F4T_CHESS', type: 'CHAT_HISTORY', entries: chatRef.current.slice(-MAX_CHAT_HISTORY) }, 'TCP');
    } else if (meRef.current?.role === 'GUEST') {
      const owner = list.find(p => p.role === 'OWNER');
      if (owner) {
        context.setNotice(snapshotRef.current
          ? 'The session OWNER is back. Synchronizing the latest game…'
          : 'The session OWNER is back. Waiting for a game update…');
        bridge.send(owner.id, { app: 'F4T_CHESS', type: 'SYNC_REQUEST', version: 1 }, 'TCP');
      } else {
        context.setNotice('The session OWNER is unavailable. Waiting for the OWNER to return; no replacement will be elected.');
      }
    }
  } else if (message.cmd === 'DISPLAY_MODE') {
    context.setDisplayMode(message.data === 'MINIMIZED' ? 'MINIMIZED' : 'NORMAL');
  } else if (message.cmd === 'READY') {
    context.setReady(true);
    context.setNotice('Connected to Free4Talk. Waiting for a game.');
    bridge.send(participantsRef.current.filter(p => p.id !== meRef.current?.id).map(p => p.id),
      { app: 'F4T_CHESS', type: 'HELLO', version: 1 }, 'TCP');
  } else return false;
  return true;
}
