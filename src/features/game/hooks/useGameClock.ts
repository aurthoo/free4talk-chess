import { useEffect, useState } from 'react';
import type { GameSnapshot } from '../../../chess/validation';

interface UseGameClockOptions {
  snapshot: GameSnapshot | null;
  isOwner: boolean;
  clockMinutes: number;
  publishState: (snapshot: GameSnapshot) => void;
}

export function useGameClock({ snapshot, isOwner, clockMinutes, publishState }: UseGameClockOptions) {
  const [tick, setTick] = useState(() => Date.now());
  const sideToMove = snapshot?.fen.split(' ')[1] || 'w';

  useEffect(() => {
    const timer = window.setInterval(() => setTick(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!snapshot || snapshot.result || snapshot.paused || !isOwner || !snapshot.turnStartedAt) return;
    const elapsed = Math.max(0, tick - snapshot.turnStartedAt);
    const whiteTurn = sideToMove === 'w';
    const remaining = (whiteTurn ? snapshot.whiteMs : snapshot.blackMs) - elapsed;
    if (remaining <= 0) {
      publishState({
        ...snapshot,
        whiteMs: whiteTurn ? 0 : snapshot.whiteMs,
        blackMs: whiteTurn ? snapshot.blackMs : 0,
        result: whiteTurn ? '0-1' : '1-0',
        status: whiteTurn ? 'White flagged — Black wins' : 'Black flagged — White wins',
        turnStartedAt: null,
        updatedAt: Date.now(),
      });
    }
  }, [tick, snapshot, sideToMove, isOwner, publishState]);

  const displayedWhite = snapshot
    ? Math.max(0, snapshot.whiteMs - (sideToMove === 'w' && snapshot.turnStartedAt ? tick - snapshot.turnStartedAt : 0))
    : clockMinutes * 60000;
  const displayedBlack = snapshot
    ? Math.max(0, snapshot.blackMs - (sideToMove === 'b' && snapshot.turnStartedAt ? tick - snapshot.turnStartedAt : 0))
    : clockMinutes * 60000;

  return { sideToMove, displayedWhite, displayedBlack };
}
