export type SessionRole = 'OWNER' | 'GUEST';
export type SessionParticipant = { id: string; role: SessionRole };

/** Guests must wait for the original OWNER; this app never elects a replacement. */
export function isSessionOwnerAvailable(
  currentRole: SessionRole | null,
  participants: readonly SessionParticipant[],
): boolean {
  return currentRole === 'OWNER' || participants.some((participant) => participant.role === 'OWNER');
}
