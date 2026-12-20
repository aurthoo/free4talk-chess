import { createOwnerSyncResponse, decideIncomingSnapshot } from '../session';
import type { RouterContext, SenderMessage } from './types';

export function handleSyncMessage(context: RouterContext, { sender, data }: SenderMessage): boolean {
  if (data.type === 'HELLO' || data.type === 'SYNC_REQUEST') {
    if (!context.participantsRef.current.some(participant => participant.id === sender)) return true;
    if (context.meRef.current?.role === 'OWNER') {
      const responses = createOwnerSyncResponse({
        senderId: sender,
        participants: context.participantsRef.current,
        snapshot: context.snapshotRef.current,
        chatHistory: context.chatRef.current,
      });
      responses.forEach(response => context.bridge.send(response.recipient, response.message, 'TCP'));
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
