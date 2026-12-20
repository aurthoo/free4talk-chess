import { getOwnerSyncStatusNotice } from '../session';
import type { RouterContext, SenderMessage } from './types';

export function handleChatMessage(context: RouterContext, { sender, data }: SenderMessage): boolean {
  if (data.type === 'CHAT') {
    if (context.participantsRef.current.some(p => p.id === sender))
      context.mergeIncomingChat({ id: data.messageId, from: sender, text: data.text, at: data.at });
    return true;
  }
  if (data.type === 'CHAT_HISTORY') {
    if (context.participantsRef.current.find(p => p.id === sender)?.role === 'OWNER') {
      context.mergeChatHistory(data.entries);
      if (data.hasActiveGame === false) {
        const notice = getOwnerSyncStatusNotice(false);
        if (notice) context.setNotice(notice);
      }
    }
    return true;
  }
  return false;
}
