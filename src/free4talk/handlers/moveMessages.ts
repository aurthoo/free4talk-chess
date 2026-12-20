import { authorizeMoveRequest } from '../../chess/authority';
import type { RouterContext, SenderMessage } from './types';

export function handleMoveMessage(context: RouterContext, { sender, data }: SenderMessage): boolean {
  if (data.type !== 'MOVE_REQUEST' || context.meRef.current?.role !== 'OWNER') return false;
  const current = context.snapshotRef.current;
  if (!current) return true;
  const revision = current.revision || 0;
  const expectedPlayer = context.gameRef.current.turn() === 'w' ? current.whiteId : current.blackId;
  const decision = authorizeMoveRequest({ request: data, senderId: sender, expectedPlayerId: expectedPlayer,
    gameId: current.gameId, revision, gameFinished: !!current.result,
    processedRequestIds: context.processedRequests.current });
  if (!decision.accepted) {
    context.bridge.send(sender, { app: 'F4T_CHESS', type: 'REJECT', gameId: current.gameId,
      requestId: data.requestId, reason: decision.reason, revision }, 'TCP');
    return true;
  }
  const historyLength = context.gameRef.current.history().length;
  try {
    const move = context.gameRef.current.move({ from: data.from, to: data.to,
      ...(data.promotion ? { promotion: data.promotion } : {}) });
    if (move && context.gameRef.current.history().length === historyLength + 1) {
      context.handlersRef.current.updateAfterMove(move);
    } else {
      context.bridge.send(sender, { app: 'F4T_CHESS', type: 'REJECT', gameId: current.gameId,
        requestId: data.requestId, reason: 'illegal-move', revision }, 'TCP');
    }
  } catch {
    context.bridge.send(sender, { app: 'F4T_CHESS', type: 'REJECT', gameId: current.gameId,
      requestId: data.requestId, reason: 'illegal-move', revision }, 'TCP');
  }
  return true;
}
