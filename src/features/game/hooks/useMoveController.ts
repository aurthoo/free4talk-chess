import { useCallback, useMemo, useState, type MutableRefObject } from 'react';
import { Chess, type Move, type Square } from 'chess.js';
import { START_FEN } from '../../../chess/constants';
import type { AppMessage, GameSnapshot } from '../../../chess/validation';

interface UseMoveControllerOptions {
  snapshot: GameSnapshot | null;
  snapshotRef: MutableRefObject<GameSnapshot | null>;
  localColor: 'white' | 'black' | null;
  ready: boolean;
  ownerAvailable: boolean;
  isOwner: boolean;
  commitMove: (from: string, to: string, promotion?: string) => void;
  sendToOwner: (message: AppMessage) => void;
  setNotice: (notice: string) => void;
}

/** Coordinates legal move selection, promotion and OWNER-routed move requests. */
export function useMoveController({
  snapshot, snapshotRef, localColor, ready, ownerAvailable, isOwner,
  commitMove, sendToOwner, setNotice,
}: UseMoveControllerOptions) {
  const [promotionRequest, setPromotionRequest] = useState<{
    from: string;
    to: string;
    gameId: string;
    revision: number;
  } | null>(null);
  const pendingPromotion = promotionRequest
    && promotionRequest.gameId === snapshot?.gameId
    && promotionRequest.revision === (snapshot?.revision || 0)
    ? { from: promotionRequest.from, to: promotionRequest.to }
    : null;

  const legalDests = useMemo(() => {
    const chess = new Chess(snapshot?.fen || START_FEN);
    const destinations = new Map<Square, Square[]>();
    chess.board().forEach((row, rank) => row.forEach((piece, file) => {
      if (!piece) return;
      const square = `${'abcdefgh'[file]}${8 - rank}` as Square;
      const moves = chess.moves({ square, verbose: true }) as Move[];
      if (moves.length) destinations.set(square, moves.map(move => move.to));
    }));
    return destinations;
  }, [snapshot?.fen]);

  const requestMove = useCallback((from: string, to: string) => {
    if (!ready || !ownerAvailable) {
      setNotice('The session OWNER is unavailable. Your move has not been sent.');
      return;
    }
    const current = snapshotRef.current;
    if (!current || current.result) return;
    const chess = new Chess(current.fen);
    const turnColor = chess.turn() === 'w' ? 'white' : 'black';
    if (!localColor || localColor !== turnColor) {
      setNotice(`It is ${turnColor === 'white' ? 'White' : 'Black'}'s turn. You are ${localColor || 'spectating'}.`);
      return;
    }
    const choices = (chess.moves({ square: from as Square, verbose: true }) as Move[])
      .filter(move => move.to === to);
    if (!choices.length) {
      setNotice('That move is not legal in the current position.');
      return;
    }
    if (choices.some(move => move.promotion)) {
      setPromotionRequest({ from, to, gameId: current.gameId, revision: current.revision || 0 });
      return;
    }
    if (isOwner) commitMove(from, to);
    else sendToOwner({
      app: 'F4T_CHESS', type: 'MOVE_REQUEST', gameId: current.gameId,
      revision: current.revision || 0, from, to, requestId: crypto.randomUUID(),
    });
  }, [ready, ownerAvailable, snapshotRef, localColor, isOwner, commitMove, sendToOwner, setNotice]);

  const choosePromotion = useCallback((piece: string) => {
    if (!ready || !ownerAvailable) {
      setPromotionRequest(null);
      setNotice('The session OWNER is unavailable. Your move has not been sent.');
      return;
    }
    const current = snapshotRef.current;
    if (!pendingPromotion || !current) return;
    const { from, to } = promotionRequest || pendingPromotion;
    setPromotionRequest(null);
    if (isOwner) commitMove(from, to, piece);
    else sendToOwner({
      app: 'F4T_CHESS', type: 'MOVE_REQUEST', gameId: current.gameId,
      revision: current.revision || 0, from, to, promotion: piece, requestId: crypto.randomUUID(),
    });
  }, [ready, ownerAvailable, promotionRequest, snapshotRef, isOwner, commitMove, sendToOwner, setNotice]);

  return { legalDests, pendingPromotion, requestMove, choosePromotion };
}
