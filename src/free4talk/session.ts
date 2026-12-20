
import type { ChatEntry } from '../chess/validation';

export const MAX_CHAT_HISTORY = 25;

/** Merge chat delivered live and during reconnect without duplicating messages. */
export function mergeChatEntries(existing: readonly ChatEntry[], incoming: readonly ChatEntry[]): ChatEntry[] {
  const byId = new Map<string, ChatEntry>();
  for (const entry of [...existing, ...incoming]) {
    if (!byId.has(entry.id)) byId.set(entry.id, entry);
  }
  return [...byId.values()]
    .sort((a, b) => a.at - b.at)
    .slice(-MAX_CHAT_HISTORY);
}

export type SyncSnapshotMeta = { gameId: string; revision?: number; updatedAt: number };
export type SnapshotSyncDecision =
  | { accepted: true }
  | { accepted: false; reason: 'untrusted-sender' | 'stale-snapshot' | 'invalid-timestamp' };

/**
 * Gate snapshots at the peer boundary. A reconnect may install a newer
 * revision of the same game, or a genuinely newer game; delayed/replayed
 * snapshots must never roll the client backwards.
 */
export function decideIncomingSnapshot<T extends SyncSnapshotMeta>(input: {
  senderIsOwner: boolean;
  current: T | null;
  incoming: T;
}): SnapshotSyncDecision {
  const { senderIsOwner, current, incoming } = input;
  if (!senderIsOwner) return { accepted: false, reason: 'untrusted-sender' };
  if (!Number.isFinite(incoming.updatedAt) || incoming.updatedAt < 0) {
    return { accepted: false, reason: 'invalid-timestamp' };
  }
  if (!current) return { accepted: true };
  if (!Number.isFinite(current.updatedAt) || current.updatedAt < 0) {
    return { accepted: false, reason: 'invalid-timestamp' };
  }
  if (incoming.gameId === current.gameId) {
    const nextRevision = incoming.revision ?? 0;
    const currentRevision = current.revision ?? 0;
    return nextRevision > currentRevision
      ? { accepted: true }
      : { accepted: false, reason: 'stale-snapshot' };
  }
  return incoming.updatedAt > current.updatedAt
    ? { accepted: true }
    : { accepted: false, reason: 'stale-snapshot' };
}

export type SessionRole = 'OWNER' | 'GUEST';
export type SessionParticipant = { id: string; role: SessionRole };

/** Guests must wait for the original OWNER; this app never elects a replacement. */
export function isSessionOwnerAvailable(
  currentRole: SessionRole | null,
  participants: readonly SessionParticipant[],
): boolean {
  return currentRole === 'OWNER' || participants.some((participant) => participant.role === 'OWNER');
}

export type PlayerColor = 'white' | 'black';

/** Resolve a participant's assigned side; spectators have no player color. */
export function getAssignedPlayerColor(
  whiteId: string,
  blackId: string,
  participantId: string | null | undefined,
): PlayerColor | null {
  if (!participantId) return null;
  if (participantId === whiteId) return 'white';
  if (participantId === blackId) return 'black';
  return null;
}
