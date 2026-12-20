export type MoveRequest = {
  gameId: string;
  revision: number;
  requestId: string;
};

export type MoveRequestRejection =
  | 'unknown-sender'
  | 'wrong-game'
  | 'game-finished'
  | 'stale-revision'
  | 'out-of-turn'
  | 'duplicate-request';

export type MoveRequestDecision =
  | { accepted: true }
  | { accepted: false; reason: MoveRequestRejection };

/**
 * Enforces the multiplayer authorization boundary before chess.js is asked to
 * apply a guest move. Chess legality remains the responsibility of the OWNER.
 */
export function authorizeMoveRequest(input: {
  request: MoveRequest;
  senderId: string;
  expectedPlayerId: string;
  gameId: string;
  revision: number;
  gameFinished: boolean;
  processedRequestIds: Set<string>;
  maxRememberedRequests?: number;
}): MoveRequestDecision {
  const {
    request,
    senderId,
    expectedPlayerId,
    gameId,
    revision,
    gameFinished,
    processedRequestIds,
    maxRememberedRequests = 1000,
  } = input;

  if (!senderId || senderId !== expectedPlayerId || expectedPlayerId === 'STOCKFISH') {
    return { accepted: false, reason: 'out-of-turn' };
  }
  if (!request.gameId || request.gameId !== gameId) {
    return { accepted: false, reason: 'wrong-game' };
  }
  if (gameFinished) {
    return { accepted: false, reason: 'game-finished' };
  }
  if (!Number.isSafeInteger(request.revision) || request.revision !== revision) {
    return { accepted: false, reason: 'stale-revision' };
  }
  if (!request.requestId || processedRequestIds.has(request.requestId)) {
    return { accepted: false, reason: 'duplicate-request' };
  }

  processedRequestIds.add(request.requestId);
  while (processedRequestIds.size > maxRememberedRequests) {
    const oldest = processedRequestIds.values().next().value;
    if (oldest === undefined) break;
    processedRequestIds.delete(oldest);
  }
  return { accepted: true };
}
