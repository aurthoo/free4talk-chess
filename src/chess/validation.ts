import { Chess } from 'chess.js';

export type GameMode = 'room' | 'computer';
export type GameSnapshot = {
  version: 1; gameId: string; fen: string; pgn: string; san: string[]; status: string;
  result: string | null; whiteId: string; blackId: string | 'STOCKFISH'; mode: GameMode;
  initialSeconds: number; whiteMs: number; blackMs: number; turnStartedAt: number | null;
  paused: boolean; updatedAt: number; revision?: number;
};
export type ChatEntry = { id: string; from: string; text: string; at: number };
export type AppMessage =
  | { app: 'F4T_CHESS'; type: 'HELLO' | 'SYNC_REQUEST'; version: 1 }
  | { app: 'F4T_CHESS'; type: 'START' | 'STATE'; snapshot: GameSnapshot }
  | { app: 'F4T_CHESS'; type: 'MOVE_REQUEST'; gameId: string; revision: number; from: string; to: string; promotion?: string; requestId: string }
  | { app: 'F4T_CHESS'; type: 'REJECT'; gameId: string; requestId: string; reason: string; revision: number }
  | { app: 'F4T_CHESS'; type: 'ACTION'; gameId: string; revision: number; requestId: string; action: 'RESIGN' | 'DRAW_OFFER' | 'DRAW_ACCEPT' | 'REMATCH' }
  | { app: 'F4T_CHESS'; type: 'NOTICE'; gameId: string; revision: number; text: string; offerer: string }
  | { app: 'F4T_CHESS'; type: 'CHAT'; text: string; messageId: string; at: number }
  | { app: 'F4T_CHESS'; type: 'CHAT_HISTORY'; entries: ChatEntry[]; hasActiveGame?: boolean };

const record = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown, max = 256): v is string => typeof v === 'string' && v.length > 0 && v.length <= max;
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

export function isGameSnapshot(v: unknown): v is GameSnapshot {
  if (!record(v)) return false;
  if (v.version !== 1 || !str(v.gameId, 80) || !str(v.fen, 120) ||
      !(typeof v.pgn === 'string' && v.pgn.length <= 1_000_000) || !Array.isArray(v.san) ||
      v.san.length > 2000 || !v.san.every(move => str(move, 32)) || !str(v.status, 160) ||
      !(v.result === null || ['1-0', '0-1', '1/2-1/2'].includes(String(v.result))) ||
      !str(v.whiteId, 128) || !(str(v.blackId, 128) || v.blackId === 'STOCKFISH') ||
      !['room', 'computer'].includes(String(v.mode)) || !num(v.initialSeconds) || v.initialSeconds < 1 || v.initialSeconds > 86400 ||
      !num(v.whiteMs) || !num(v.blackMs) || v.whiteMs < 0 || v.blackMs < 0 ||
      !(v.turnStartedAt === null || num(v.turnStartedAt)) || typeof v.paused !== 'boolean' || !num(v.updatedAt) ||
      (v.revision !== undefined && (!Number.isSafeInteger(v.revision) || Number(v.revision) < 0))) return false;
  try { return new Chess(v.fen).fen() === v.fen; } catch { return false; }
}

export function isAppMessage(v: unknown): v is AppMessage {
  if (!record(v) || v.app !== 'F4T_CHESS' || typeof v.type !== 'string') return false;
  switch (v.type) {
    case 'HELLO': case 'SYNC_REQUEST': return v.version === 1;
    case 'START': case 'STATE': return isGameSnapshot(v.snapshot);
    case 'MOVE_REQUEST': return str(v.gameId, 80) && Number.isSafeInteger(v.revision) && Number(v.revision) >= 0 && str(v.from, 2) && str(v.to, 2) && str(v.requestId, 80) &&
      (v.promotion === undefined || ['q', 'r', 'b', 'n'].includes(String(v.promotion)));
    case 'ACTION': return str(v.gameId, 80) && Number.isSafeInteger(v.revision) && Number(v.revision) >= 0 && str(v.requestId, 80) && ['RESIGN', 'DRAW_OFFER', 'DRAW_ACCEPT', 'REMATCH'].includes(String(v.action));
    case 'REJECT': return str(v.gameId, 80) && str(v.requestId, 80) && str(v.reason, 80) && Number.isSafeInteger(v.revision) && Number(v.revision) >= 0;
    case 'NOTICE': return str(v.gameId, 80) && Number.isSafeInteger(v.revision) && Number(v.revision) >= 0 && str(v.text, 300) && str(v.offerer, 128);
    case 'CHAT': return str(v.text, 300) && str(v.messageId, 80) && num(v.at) && Number(v.at) >= 0;
    case 'CHAT_HISTORY': return (v.hasActiveGame === undefined || typeof v.hasActiveGame === 'boolean') && Array.isArray(v.entries) && v.entries.length <= 25 && v.entries.every(entry =>
      record(entry) && str(entry.id, 80) && str(entry.from, 128) && str(entry.text, 300) && num(entry.at) && Number(entry.at) >= 0
    );
    default: return false;
  }
}
