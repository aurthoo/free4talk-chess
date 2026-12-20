import { useCallback, type MutableRefObject } from 'react';
import { Chess } from 'chess.js';
import { createGameSnapshot } from '../../../chess/snapshot';
import { acceptDraw, canRequestRematch, offerDraw, resignGame } from '../../../chess/transitions';
import type { AppMessage, GameMode, GameSnapshot } from '../../../chess/validation';
import type { Participant } from '../../../free4talk/protocol';

type Identity = { id: string; role: 'OWNER' | 'GUEST' };
interface UseGameActionsOptions {
  snapshotRef: MutableRefObject<GameSnapshot | null>;
  gameRef: MutableRefObject<Chess>;
  participantsRef: MutableRefObject<Participant[]>;
  drawOfferRef: MutableRefObject<boolean>;
  drawOfferFromRef: MutableRefObject<string | null>;
  handlersRef: MutableRefObject<any>;
  me: Identity | null;
  isOwner: boolean;
  ready: boolean;
  mode: GameMode;
  clockMinutes: number;
  publishState: (snapshot: GameSnapshot) => void;
  sendToOwner: (message: AppMessage) => void;
  setNotice: (notice: string) => void;
  setDrawOffer: (offered: boolean) => void;
  setDrawOfferFrom: (id: string | null) => void;
}
/** Owns user-triggered game lifecycle actions while preserving OWNER authority. */
export function useGameActions(options: UseGameActionsOptions) {
  const { snapshotRef, gameRef, participantsRef, drawOfferRef, drawOfferFromRef, handlersRef,
    me, isOwner, ready, mode, clockMinutes, publishState, sendToOwner, setNotice, setDrawOffer, setDrawOfferFrom } = options;

  const startGame = useCallback((opponentId?: string) => {
    if (!ready || !isOwner || !me) return;
    const blackId = mode === 'computer' ? 'STOCKFISH' : opponentId;
    if (!blackId) { setNotice('Ask another participant to open Free4Talk Chess first.'); return; }
    if (mode === 'room' && !participantsRef.current.some(p => p.id === blackId && p.role === 'GUEST')) {
      setNotice('That opponent is no longer available. Choose someone currently in the app.');
      return;
    }
    gameRef.current = new Chess();
    publishState(createGameSnapshot(mode, me.id, blackId, clockMinutes * 60));
    setNotice(mode === 'computer' ? 'Game started against Stockfish.' : 'Game started. You are White.');
  }, [ready, isOwner, me, mode, clockMinutes, publishState, participantsRef, gameRef, setNotice]);

  const sendAction = useCallback((action: 'RESIGN' | 'DRAW_OFFER' | 'DRAW_ACCEPT' | 'REMATCH') => {
    const snapshot = snapshotRef.current;
    if (!snapshot) return;
    if (!ready || (!isOwner && !participantsRef.current.some(p => p.role === 'OWNER'))) {
      setNotice('The session OWNER is unavailable. This action has not been sent.');
      return;
    }
    if (isOwner) {
      if (!me) return;
      if (action === 'RESIGN') {
        const next = resignGame(snapshot, me.id, Date.now());
        if (next) publishState(next);
      } else if (action === 'DRAW_OFFER') {
        const offerer = offerDraw(snapshot, me.id, drawOfferFromRef.current);
        if (!offerer) return;
        drawOfferRef.current = true;
        drawOfferFromRef.current = offerer;
        setDrawOffer(true);
        setDrawOfferFrom(offerer);
        handlersRef.current.broadcast({ app: 'F4T_CHESS', type: 'NOTICE', gameId: snapshot.gameId,
          revision: snapshot.revision || 0, text: 'Your opponent offers a draw.', offerer });
        setNotice('Draw offer sent.');
      } else if (action === 'DRAW_ACCEPT') {
        const next = acceptDraw(snapshot, me.id, drawOfferFromRef.current, Date.now());
        if (next) handlersRef.current.publishState(next);
      } else if (action === 'REMATCH' && canRequestRematch(snapshot, me.id)) {
        startGame(snapshot.mode === 'room' ? snapshot.blackId : undefined);
      }
    } else {
      sendToOwner({ app: 'F4T_CHESS', type: 'ACTION', gameId: snapshot.gameId,
        revision: snapshot.revision || 0, requestId: crypto.randomUUID(), action });
    }
  }, [ready, isOwner, me, participantsRef, snapshotRef, setNotice, publishState, drawOfferFromRef,
    drawOfferRef, setDrawOffer, setDrawOfferFrom, handlersRef, startGame, sendToOwner]);

  const undo = useCallback(() => {
    const snapshot = snapshotRef.current;
    if (!isOwner || !snapshot || snapshot.result) return;
    gameRef.current.undo();
    const chess = gameRef.current;
    publishState({ ...snapshot, fen: chess.fen(), pgn: chess.pgn(), san: chess.history(),
      status: `${chess.turn() === 'w' ? 'White' : 'Black'} to move`,
      turnStartedAt: Date.now(), updatedAt: Date.now() });
  }, [isOwner, snapshotRef, gameRef, publishState]);

  const exportPgn = useCallback(() => {
    const snapshot = snapshotRef.current;
    if (!snapshot?.pgn) return;
    const blob = new Blob([snapshot.pgn + '\\n'], { type: 'application/x-chess-pgn;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `free4talk-chess-${snapshot.gameId || 'game'}.pgn`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }, [snapshotRef]);

  return { startGame, sendAction, undo, exportPgn };
}
