import type { GameSnapshot } from './validation';

export function resignGame(
  snapshot: GameSnapshot,
  senderId: string,
  now: number,
): GameSnapshot | null {
  if (snapshot.result || (senderId !== snapshot.whiteId && senderId !== snapshot.blackId)) return null;
  const whiteResigns = senderId === snapshot.whiteId;
  return {
    ...snapshot,
    result: whiteResigns ? '0-1' : '1-0',
    status: whiteResigns ? 'White resigned — Black wins' : 'Black resigned — White wins',
    turnStartedAt: null,
    updatedAt: now,
  };
}

export function offerDraw(
  snapshot: GameSnapshot,
  senderId: string,
  existingOfferer: string | null,
): string | null {
  if (snapshot.result || existingOfferer !== null) return null;
  if (senderId !== snapshot.whiteId && senderId !== snapshot.blackId) return null;
  return senderId;
}

export function acceptDraw(
  snapshot: GameSnapshot,
  senderId: string,
  offererId: string | null,
  now: number,
): GameSnapshot | null {
  if (snapshot.result || !offererId || offererId === senderId) return null;
  if (senderId !== snapshot.whiteId && senderId !== snapshot.blackId) return null;
  return {
    ...snapshot,
    result: '1/2-1/2',
    status: 'Draw agreed',
    turnStartedAt: null,
    updatedAt: now,
  };
}

export function canRequestRematch(snapshot: GameSnapshot, senderId: string): boolean {
  return !!snapshot.result && (senderId === snapshot.whiteId || senderId === snapshot.blackId);
}
