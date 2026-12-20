import test from 'node:test';
import assert from 'node:assert/strict';
import { authorizeGameAction } from '../src/chess/authority.ts';
import { resignGame } from '../src/chess/transitions.ts';
import { isGameSnapshot } from '../src/chess/validation.ts';

test('owner and guest converge after an authorized guest resignation; replay is rejected', () => {
  const initial = {
    version: 1, gameId: 'peer-game', fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    pgn: '', san: [], status: 'White to move', result: null, whiteId: 'owner-1', blackId: 'guest-1',
    mode: 'room', initialSeconds: 300, whiteMs: 300000, blackMs: 300000,
    turnStartedAt: 1000, paused: false, updatedAt: 1000, revision: 0,
  };
  let ownerState = initial;
  let guestState = initial;
  const processed = new Set();
  const request = { gameId: initial.gameId, revision: 0, requestId: 'resign-1', action: 'RESIGN' };

  const accepted = authorizeGameAction({
    request, senderId: 'guest-1', whiteId: initial.whiteId, blackId: initial.blackId,
    gameId: initial.gameId, revision: 0, gameFinished: false, drawOfferFrom: null,
    processedRequestIds: processed,
  });
  assert.equal(accepted.accepted, true);
  ownerState = resignGame(ownerState, 'guest-1', 2000);
  ownerState = { ...ownerState, revision: 1 };
  guestState = ownerState; // Simulated authoritative TCP STATE delivery.

  const replay = authorizeGameAction({
    request, senderId: 'guest-1', whiteId: initial.whiteId, blackId: initial.blackId,
    gameId: initial.gameId, revision: 0, gameFinished: false, drawOfferFrom: null,
    processedRequestIds: processed,
  });
  assert.deepEqual(replay, { accepted: false, reason: 'duplicate-request' });
  assert.equal(isGameSnapshot(ownerState), true);
  assert.deepEqual(guestState, ownerState);
  assert.equal(guestState.result, '1-0');
  assert.equal(guestState.revision, 1);
});

import { decideIncomingSnapshot } from '../src/free4talk/session.ts';

test('late join accepts the OWNER current snapshot when no local game exists', () => {
  const current = null;
  const incoming = {
    gameId: 'live-game', revision: 7, updatedAt: 7000,
    fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  };
  assert.deepEqual(decideIncomingSnapshot({ senderIsOwner: true, current, incoming }), { accepted: true });
});

test('reconnect accepts a newer revision and rejects duplicate or delayed state', () => {
  const current = { gameId: 'live-game', revision: 8, updatedAt: 8000 };
  assert.deepEqual(decideIncomingSnapshot({
    senderIsOwner: true, current, incoming: { gameId: 'live-game', revision: 9, updatedAt: 9000 },
  }), { accepted: true });
  assert.deepEqual(decideIncomingSnapshot({
    senderIsOwner: true, current, incoming: { gameId: 'live-game', revision: 8, updatedAt: 8000 },
  }), { accepted: false, reason: 'stale-snapshot' });
  assert.deepEqual(decideIncomingSnapshot({
    senderIsOwner: true, current, incoming: { gameId: 'live-game', revision: 7, updatedAt: 7000 },
  }), { accepted: false, reason: 'stale-snapshot' });
});

test('a newer game can replace the previous game, but an old game replay cannot', () => {
  const current = { gameId: 'new-game', revision: 0, updatedAt: 20000 };
  assert.deepEqual(decideIncomingSnapshot({
    senderIsOwner: true, current, incoming: { gameId: 'next-game', revision: 0, updatedAt: 21000 },
  }), { accepted: true });
  assert.deepEqual(decideIncomingSnapshot({
    senderIsOwner: true, current, incoming: { gameId: 'old-game', revision: 99, updatedAt: 19000 },
  }), { accepted: false, reason: 'stale-snapshot' });
});

test('snapshot sync rejects non-OWNER senders and invalid timestamps', () => {
  const current = { gameId: 'live-game', revision: 1, updatedAt: 1000 };
  assert.deepEqual(decideIncomingSnapshot({
    senderIsOwner: false, current, incoming: { gameId: 'live-game', revision: 2, updatedAt: 2000 },
  }), { accepted: false, reason: 'untrusted-sender' });
  assert.deepEqual(decideIncomingSnapshot({
    senderIsOwner: true, current, incoming: { gameId: 'live-game', revision: 2, updatedAt: Number.NaN },
  }), { accepted: false, reason: 'invalid-timestamp' });
});
