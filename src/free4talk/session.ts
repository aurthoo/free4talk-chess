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

/** Gate snapshots so delayed/replayed state cannot roll a client backwards. */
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

export type GuestSyncRecovery = { ownerId: string | null; notice: string };

/** Resolve guest recovery feedback without ever substituting another participant for the OWNER. */
export function getGuestSyncRecovery(
  participants: readonly SessionParticipant[],
  hasLocalSnapshot: boolean,
): GuestSyncRecovery {
  const owner = participants.find(participant => participant.role === 'OWNER');
  if (!owner) {
    return {
      ownerId: null,
      notice: 'The session OWNER is unavailable. Waiting for the OWNER to return; no replacement will be elected.',
    };
  }
  return {
    ownerId: owner.id,
    notice: hasLocalSnapshot
      ? 'The session OWNER is back. Synchronizing the latest game…'
      : 'The session OWNER is back. Waiting for a game update…',
  };
}

/** Explain an OWNER restart that has no in-memory game to restore; keep the guest snapshot untouched. */
export function getOwnerSyncStatusNotice(hasActiveGame: boolean): string | null {
  return hasActiveGame
    ? null
    : 'The OWNER has reconnected, but no active game was restored. Your last received board is kept locally; wait for the OWNER to start a new game.';
}

/** Build a bounded, participant-authorized OWNER response to a late-join/reconnect request. */
export function createOwnerSyncResponse(input: {
  senderId: string;
  participants: readonly SessionParticipant[];
  snapshot: import('../chess/validation').GameSnapshot | null;
  chatHistory: readonly ChatEntry[];
}): Array<{ recipient: string; message: import('../chess/validation').AppMessage }> {
  const { senderId, participants, snapshot, chatHistory } = input;
  if (!participants.some(participant => participant.id === senderId)) return [];
  const responses: Array<{ recipient: string; message: import('../chess/validation').AppMessage }> = [];
  if (snapshot) {
    responses.push({
      recipient: senderId,
      message: { app: 'F4T_CHESS', type: 'STATE', snapshot },
    });
  }
  responses.push({
    recipient: senderId,
    message: {
      app: 'F4T_CHESS',
      type: 'CHAT_HISTORY',
      entries: chatHistory.slice(-MAX_CHAT_HISTORY),
      hasActiveGame: snapshot !== null,
    },
  });
  return responses;
}
