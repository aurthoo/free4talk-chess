import { isGameSnapshot, type GameSnapshot } from '../chess/validation.ts';
import type { Participant } from './protocol';

const STORAGE_KEY = 'free4talk-chess:owner-snapshot:v1';
const MAX_SNAPSHOT_AGE_MS = 30 * 24 * 60 * 60 * 1000;
type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
type StoredOwnerSnapshot = { version: 1; ownerId: string; snapshot: GameSnapshot };

function getBrowserStorage(): StorageLike | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** Persist only room-game state on the current device; never persist participant identities separately. */
export function saveOwnerSnapshot(
  ownerId: string,
  snapshot: GameSnapshot,
  storage: StorageLike | null = getBrowserStorage(),
): boolean {
  if (!storage || !ownerId || snapshot.mode !== 'room' || !isGameSnapshot(snapshot)) return false;
  try {
    const value: StoredOwnerSnapshot = { version: 1, ownerId, snapshot };
    storage.setItem(STORAGE_KEY, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/** Restore only when this exact OWNER and both room players are present in the current host session. */
export function loadOwnerSnapshot(
  ownerId: string,
  participants: readonly Participant[],
  storage: StorageLike | null = getBrowserStorage(),
  now = Date.now(),
): GameSnapshot | null {
  if (!storage || !ownerId || !participants.some(p => p.id === ownerId && p.role === 'OWNER')) return null;
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const stored: unknown = JSON.parse(raw);
    if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return null;
    const value = stored as Partial<StoredOwnerSnapshot>;
    const snapshot = value.snapshot;
    if (value.version !== 1 || value.ownerId !== ownerId || !snapshot ||
        !isGameSnapshot(snapshot) || snapshot.mode !== 'room') return null;
    if (!participants.some(p => p.id === snapshot.whiteId) ||
        !participants.some(p => p.id === snapshot.blackId)) return null;
    if (snapshot.updatedAt > now + 5 * 60 * 1000 || now - snapshot.updatedAt > MAX_SNAPSHOT_AGE_MS) return null;
    return snapshot;
  } catch {
    return null;
  }
}

export function clearOwnerSnapshot(storage: StorageLike | null = getBrowserStorage()): void {
  try {
    storage?.removeItem(STORAGE_KEY);
  } catch {
    // Storage can be disabled or full; recovery remains best-effort.
  }
}
