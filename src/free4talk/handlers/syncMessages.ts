import { decideIncomingSnapshot, MAX_CHAT_HISTORY } from '../session';
import type { RouterContext, SenderMessage } from './types';

export function handleSyncMessage(context: RouterContext, { sender, data }: SenderMessage): boolean {
  if (data.type === 'HELLO' || data.type === 'SYNC_REQUEST') {
    if (!context.participantsRef.current.some(participant => participant.id === sender)) return true;
    if (context.meRef.current?.role === 'OWNER') {
      if (context.snapshotRef.current)
        context.bridge.send(sender, { app: 'F4T_CHESS', type: 'STATE', snapshot: context.snapshotRef.current }, 'TCP');
      context.bridge.send(sender, { app: 'F4T_CHESS', type: 'CHAT_HISTORY',
        entries: context.chatRef.current.slice(-MAX_CHAT_HISTORY) }, 'TCP');
    }
    return true;
  }
  if (data.type === 'START' || data.type === 'STATE') {
    if (context.participantsRef.current.find(p => p.id === sender)?.role !== 'OWNER') return true;
    const decision = decideIncomingSnapshot({ senderIsOwner: true, current: context.snapshotRef.current, incoming: data.snapshot });
    if (decision.accepted) context.handlersRef.current.installSnapshot(data.snapshot);
    return true;
  }
  return false;
}
