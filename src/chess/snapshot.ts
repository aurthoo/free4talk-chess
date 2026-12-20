import { Chess } from 'chess.js';
import type { GameMode, GameSnapshot } from './validation';

export function createGameSnapshot(
  mode: GameMode,
  whiteId: string,
  blackId: string | 'STOCKFISH',
  seconds: number,
): GameSnapshot {
  const chess = new Chess();
  const now = Date.now();
  return {
    version: 1,
    gameId: crypto.randomUUID(),
    fen: chess.fen(),
    pgn: '',
    san: [],
    status: 'White to move',
    result: null,
    whiteId,
    blackId,
    mode,
    initialSeconds: seconds,
    whiteMs: seconds * 1000,
    blackMs: seconds * 1000,
    turnStartedAt: now,
    paused: false,
    updatedAt: now,
  };
}
