import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createOwnerSyncResponse,
  decideIncomingSnapshot,
  getGuestSyncRecovery,
  getOwnerSyncStatusNotice,
  MAX_CHAT_HISTORY,
} from '../src/free4talk/session.ts';

const participants = [
  { id: 'owner-1', role: 'OWNER' },
  { id: 'guest-1', role: 'GUEST' },
];

const snapshot = (revision = 4, updatedAt = 4000) => ({
  version: 1,
  gameId: 'recovery-game',
  fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  pgn: '',
  san: [],
  status: 'White to move',
  result: null,
  whiteId: 'owner-1',
  blackId: 'guest-1',
  mode: 'room',
  initialSeconds: 300,
  whiteMs: 300000,
  blackMs: 300000,
  turnStartedAt: updatedAt,
  paused: false,
  updatedAt,
  revision,
});

test('guest waits without electing a replacement when the original OWNER is absent', () => {
  const recovery = getGuestSyncRecovery([
    { id: 'guest-1', role: 'GUEST' },
    { id: 'spectator-1', role: 'GUEST' },
  ], true);

  assert.equal(recovery.ownerId, null);
  assert.match(recovery.notice, /OWNER is unavailable/);
  assert.match(recovery.notice, /no replacement will be elected/);
});

test('guest requests authoritative recovery and shows synchronization when the original OWNER returns', () => {
  const recovery = getGuestSyncRecovery(participants, true);

  assert.equal(recovery.ownerId, 'owner-1');
  assert.match(recovery.notice, /OWNER is back/);
  assert.match(recovery.notice, /Synchronizing the latest game/);
});

test('guest returning before a game exists waits for the OWNER game update', () => {
  const recovery = getGuestSyncRecovery(participants, false);

  assert.equal(recovery.ownerId, 'owner-1');
  assert.match(recovery.notice, /Waiting for a game update/);
});

test('OWNER sync response is restricted to current participants and includes current state', () => {
  const current = snapshot();
  const chatHistory = Array.from({ length: MAX_CHAT_HISTORY + 5 }, (_, index) => ({
    id: `chat-${index}`,
    from: 'guest-1',
    text: `message ${index}`,
    at: index,
  }));

  assert.deepEqual(createOwnerSyncResponse({
    senderId: 'unknown-guest',
    participants,
    snapshot: current,
    chatHistory,
  }), []);

  const response = createOwnerSyncResponse({
    senderId: 'guest-1',
    participants,
    snapshot: current,
    chatHistory,
  });

  assert.equal(response.length, 2);
  assert.deepEqual(response[0], {
    recipient: 'guest-1',
    message: { app: 'F4T_CHESS', type: 'STATE', snapshot: current },
  });
  assert.equal(response[1].recipient, 'guest-1');
  assert.equal(response[1].message.type, 'CHAT_HISTORY');
  assert.equal(response[1].message.entries.length, MAX_CHAT_HISTORY);
  assert.equal(response[1].message.entries[0].id, 'chat-5');
  assert.equal(response[1].message.hasActiveGame, true);
});

test('OWNER can recover bounded chat history when no game snapshot exists', () => {
  const response = createOwnerSyncResponse({
    senderId: 'guest-1',
    participants,
    snapshot: null,
    chatHistory: [],
  });

  assert.equal(response.length, 1);
  assert.deepEqual(response[0].message, {
    app: 'F4T_CHESS',
    type: 'CHAT_HISTORY',
    entries: [],
    hasActiveGame: false,
  });
  assert.match(getOwnerSyncStatusNotice(false), /no active game was restored/);
  assert.equal(getOwnerSyncStatusNotice(true), null);
});

test('reconnected guest installs only newer snapshots from the current OWNER', () => {
  const current = snapshot(4, 4000);
  assert.deepEqual(decideIncomingSnapshot({
    senderIsOwner: false,
    current,
    incoming: snapshot(5, 5000),
  }), { accepted: false, reason: 'untrusted-sender' });
  assert.deepEqual(decideIncomingSnapshot({
    senderIsOwner: true,
    current,
    incoming: snapshot(4, 4000),
  }), { accepted: false, reason: 'stale-snapshot' });
  assert.deepEqual(decideIncomingSnapshot({
    senderIsOwner: true,
    current,
    incoming: snapshot(5, 5000),
  }), { accepted: true });
});

test('OWNER restart without a snapshot reports no active game without clearing guest state', () => {
  const lastKnownGuestSnapshot = snapshot(7, 7000);
  const response = createOwnerSyncResponse({
    senderId: 'guest-1',
    participants,
    snapshot: null,
    chatHistory: [],
  });

  assert.equal(response[0].message.hasActiveGame, false);
  assert.equal(lastKnownGuestSnapshot.revision, 7);
  assert.match(getOwnerSyncStatusNotice(response[0].message.hasActiveGame), /last received board is kept locally/);
});
