import { authorizeGameAction } from '../../chess/authority';
import { acceptDraw, canRequestRematch, offerDraw, resignGame } from '../../chess/transitions';
import type { RouterContext, SenderMessage } from './types';

export function handleGameActionMessage(context: RouterContext, { sender, data }: SenderMessage): boolean {
  if (data.type !== 'ACTION' || context.meRef.current?.role !== 'OWNER' || !context.snapshotRef.current) return false;
  const current = context.snapshotRef.current;
  const revision = current.revision || 0;
  const decision = authorizeGameAction({ request: data, senderId: sender, whiteId: current.whiteId,
    blackId: current.blackId, gameId: current.gameId, revision, gameFinished: !!current.result,
    drawOfferFrom: context.drawOfferFromRef.current, processedRequestIds: context.processedActions.current });
  if (!decision.accepted) {
    context.bridge.send(sender, { app: 'F4T_CHESS', type: 'REJECT', gameId: current.gameId,
      requestId: data.requestId, reason: decision.reason, revision }, 'TCP');
    return true;
  }
  if (data.action === 'RESIGN') {
    const next = resignGame(current, sender, Date.now());
    if (next) context.handlersRef.current.publishState(next);
  } else if (data.action === 'DRAW_OFFER') {
    const offerer = offerDraw(current, sender, context.drawOfferFromRef.current);
    if (!offerer) return true;
    context.drawOfferRef.current = true;
    context.drawOfferFromRef.current = offerer;
    context.setDrawOffer(true);
    context.setDrawOfferFrom(offerer);
    context.handlersRef.current.broadcast({ app: 'F4T_CHESS', type: 'NOTICE', gameId: current.gameId,
      revision, text: 'Your opponent offers a draw.', offerer });
  } else if (data.action === 'DRAW_ACCEPT') {
    const next = acceptDraw(current, sender, context.drawOfferFromRef.current, Date.now());
    if (next) context.handlersRef.current.publishState(next);
  } else if (data.action === 'REMATCH' && canRequestRematch(current, sender)) {
    context.startGameRef.current(current.mode === 'room' ? current.blackId as string : undefined);
  }
  return true;
}
