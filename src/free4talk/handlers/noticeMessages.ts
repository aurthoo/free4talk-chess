import type { RouterContext, SenderMessage } from './types';

export function handleNoticeMessage(context: RouterContext, { sender, data }: SenderMessage): boolean {
  if (data.type === 'REJECT') {
    const current = context.snapshotRef.current;
    if (context.participantsRef.current.find(p => p.id === sender)?.role === 'OWNER' &&
        current && data.gameId === current.gameId) {
      context.setNotice(`Request rejected: ${data.reason.replace(/-/g, ' ')}. Please sync and try again.`);
    }
    return true;
  }
  if (data.type === 'NOTICE') {
    const current = context.snapshotRef.current;
    const senderRole = context.participantsRef.current.find(p => p.id === sender)?.role;
    const validOfferer = !!current && (data.offerer === current.whiteId || data.offerer === current.blackId);
    if (senderRole === 'OWNER' && current && data.gameId === current.gameId &&
        data.revision === (current.revision || 0) && validOfferer) {
      context.drawOfferRef.current = true;
      context.drawOfferFromRef.current = data.offerer;
      context.setDrawOffer(true);
      context.setDrawOfferFrom(data.offerer);
      context.setNotice(data.text);
    }
    return true;
  }
  return false;
}
