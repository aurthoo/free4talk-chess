import { useCallback } from 'react';
import { Chess, type Move } from 'chess.js';
import type { MutableRefObject } from 'react';
import { isGameSnapshot, type AppMessage, type GameSnapshot } from '../../../chess/validation';
import { playMoveSound } from '../utils/playMoveSound';
import { loadOwnerSnapshot, saveOwnerSnapshot } from '../../../free4talk/ownerSnapshotStorage';
import type { Participant } from '../../../free4talk/protocol';

interface UseGameSessionOptions {
  snapshotRef: MutableRefObject<GameSnapshot | null>;
  gameRef: MutableRefObject<Chess>;
  setSnapshot: (snapshot: GameSnapshot | null) => void;
  setNotice: (notice: string) => void;
  drawOfferRef: MutableRefObject<boolean>;
  drawOfferFromRef: MutableRefObject<string | null>;
  setDrawOffer: (offered: boolean) => void;
  setDrawOfferFrom: (id: string | null) => void;
  isOwner: boolean;
  soundEnabled: boolean;
  displayMode: 'NORMAL' | 'MINIMIZED';
  broadcast: (message: AppMessage) => void;
  ownerId: string | null;
}

/** Owns local game-session snapshots and OWNER-authoritative state transitions. */
export function useGameSession(options: UseGameSessionOptions) {
  const {
    snapshotRef, gameRef, setSnapshot, setNotice, drawOfferRef, drawOfferFromRef,
    setDrawOffer, setDrawOfferFrom, isOwner, soundEnabled, displayMode, broadcast, ownerId,
  } = options;

  const installSnapshot = useCallback((next: GameSnapshot) => {
    if (!isGameSnapshot(next)) return;
    if (snapshotRef.current && next.gameId === snapshotRef.current.gameId &&
        (next.revision || 0) <= (snapshotRef.current.revision || 0)) return;
    try {
      const chess = new Chess(next.fen);
      if (chess.fen() !== next.fen) return;
      gameRef.current = chess;
      snapshotRef.current = next;
      if (isOwner && ownerId && next.mode === 'room') saveOwnerSnapshot(ownerId, next);
      setSnapshot(next);
      drawOfferRef.current = false;
      drawOfferFromRef.current = null;
      setDrawOffer(false);
      setDrawOfferFrom(null);
      setNotice(next.result || next.status);
    } catch {
      // Ignore malformed or untrusted remote state.
    }
  }, [snapshotRef, gameRef, setSnapshot, drawOfferRef, drawOfferFromRef, setDrawOffer, setDrawOfferFrom, setNotice, isOwner, ownerId]);

  const restoreOwnerSnapshot = useCallback((currentOwnerId: string, participants: Participant[]) => {
    if (!currentOwnerId || snapshotRef.current) return false;
    const stored = loadOwnerSnapshot(currentOwnerId, participants);
    if (!stored) return false;
    const now = Date.now();
    const restored: GameSnapshot = { ...stored, revision: (stored.revision || 0) + 1,
      turnStartedAt: stored.paused || stored.result ? null : now, updatedAt: now };
    installSnapshot(restored);
    // The snapshot was validated by loadOwnerSnapshot and the owner guard above.
    // Avoid reading the mutable ref here: TypeScript narrows it to null across this callback.
    saveOwnerSnapshot(currentOwnerId, restored);
    setNotice('Your last room game was restored on this device. The clock resumes from its saved remaining time.');
    return true;
  }, [snapshotRef, installSnapshot, setNotice]);

  const publishState = useCallback((next: GameSnapshot) => {
    if (!isOwner) return;
    const currentRevision = snapshotRef.current?.revision || 0;
    const authoritative = {
      ...next,
      revision: Math.max(next.revision || 0, currentRevision + 1),
    };
    installSnapshot(authoritative);
    broadcast({ app: 'F4T_CHESS', type: 'STATE', snapshot: authoritative });
  }, [isOwner, snapshotRef, installSnapshot, broadcast]);

  const updateAfterMove = useCallback((move: Move) => {
    if (!isOwner || !snapshotRef.current) return;
    const current = snapshotRef.current;
    const chess = gameRef.current;
    const elapsed = current.turnStartedAt ? Math.max(0, Date.now() - current.turnStartedAt) : 0;
    const activeRemaining = move.color === 'w' ? current.whiteMs : current.blackMs;
    if (elapsed >= activeRemaining) {
      chess.undo();
      const winner = move.color === 'w' ? 'Black' : 'White';
      publishState({
        ...current,
        fen: chess.fen(),
        pgn: chess.pgn(),
        san: chess.history(),
        whiteMs: move.color === 'w' ? 0 : current.whiteMs,
        blackMs: move.color === 'b' ? 0 : current.blackMs,
        result: move.color === 'w' ? '0-1' : '1-0',
        status: `${move.color === 'w' ? 'White' : 'Black'} flagged — ${winner} wins`,
        turnStartedAt: null,
        updatedAt: Date.now(),
      });
      return;
    }
    const now = Date.now();
    const next: GameSnapshot = {
      ...current,
      revision: (current.revision || 0) + 1,
      whiteMs: move.color === 'w' ? Math.max(0, current.whiteMs - elapsed) : current.whiteMs,
      blackMs: move.color === 'b' ? Math.max(0, current.blackMs - elapsed) : current.blackMs,
      fen: chess.fen(),
      pgn: chess.pgn(),
      san: chess.history(),
      status: chess.isCheckmate() ? `Checkmate — ${chess.turn() === 'w' ? 'Black' : 'White'} wins` :
        chess.isStalemate() ? 'Draw — stalemate' : chess.isDraw() ? 'Draw' :
        chess.isCheck() ? `${chess.turn() === 'w' ? 'White' : 'Black'} in check` :
        `${chess.turn() === 'w' ? 'White' : 'Black'} to move`,
      result: chess.isCheckmate() ? (chess.turn() === 'w' ? '0-1' : '1-0') :
        chess.isDraw() ? '1/2-1/2' : null,
      turnStartedAt: now,
      updatedAt: now,
    };
    publishState(next);
    playMoveSound(soundEnabled && displayMode !== 'MINIMIZED',
      move.captured ? 'capture' : chess.isCheck() ? 'check' : 'move');
    setNotice(`${move.san} played`);
  }, [isOwner, snapshotRef, gameRef, publishState, soundEnabled, displayMode, setNotice]);

  const commitMove = useCallback((from: string, to: string, promotion?: string) => {
    if (!snapshotRef.current || !isOwner) return;
    const chess = gameRef.current;
    try {
      const move = chess.move({ from, to, ...(promotion ? { promotion } : {}) });
      if (move) updateAfterMove(move);
    } catch {
      setNotice('That move is not legal.');
    }
  }, [snapshotRef, gameRef, isOwner, updateAfterMove, setNotice]);

  const handleEngineMove = useCallback((uci: string) => {
    commitMove(uci.slice(0, 2), uci.slice(2, 4), uci[4]);
  }, [commitMove]);

  return { installSnapshot, publishState, updateAfterMove, commitMove, handleEngineMove, restoreOwnerSnapshot };
}
