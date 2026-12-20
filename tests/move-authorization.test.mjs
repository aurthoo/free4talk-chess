import test from 'node:test';
import assert from 'node:assert/strict';
import { authorizeMoveRequest } from '../src/chess/authority.ts';

function input(overrides = {}) {
  return {
    request: { gameId: 'g1', revision: 4, requestId: 'r1' },
    senderId: 'guest-1',
    expectedPlayerId: 'guest-1',
    gameId: 'g1',
    revision: 4,
    gameFinished: false,
    processedRequestIds: new Set(),
    ...overrides,
  };
}

test('accepts an authorized current-turn request and records its id', () => {
  const ids = new Set();
  assert.deepEqual(authorizeMoveRequest(input({ processedRequestIds: ids })), { accepted: true });
  assert.equal(ids.has('r1'), true);
});

test('rejects a request from a participant who is not the side to move', () => {
  assert.deepEqual(authorizeMoveRequest(input({ senderId: 'intruder' })), { accepted: false, reason: 'out-of-turn' });
});

test('rejects stale revisions, wrong games and finished games', () => {
  assert.equal(authorizeMoveRequest(input({ revision: 5 })).reason, 'stale-revision');
  assert.equal(authorizeMoveRequest(input({ gameId: 'other' })).reason, 'wrong-game');
  assert.equal(authorizeMoveRequest(input({ gameFinished: true })).reason, 'game-finished');
});

test('rejects duplicate requests and bounds the replay cache', () => {
  const ids = new Set(['r1']);
  assert.equal(authorizeMoveRequest(input({ processedRequestIds: ids })).reason, 'duplicate-request');
  const bounded = new Set(['old']);
  const result = authorizeMoveRequest(input({ processedRequestIds: bounded, maxRememberedRequests: 1 }));
  assert.deepEqual(result, { accepted: true });
  assert.deepEqual([...bounded], ['r1']);
});

test('does not allow the engine pseudo-player to submit a room move', () => {
  assert.equal(authorizeMoveRequest(input({ expectedPlayerId: 'STOCKFISH', senderId: 'STOCKFISH' })).reason, 'out-of-turn');
});
