import test from 'node:test';
import assert from 'node:assert/strict';
import { authorizeGameAction, authorizeMoveRequest } from '../src/chess/authority.ts';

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


function actionInput(overrides = {}) {
  return {
    request: { gameId: 'g1', revision: 4, requestId: 'a1', action: 'RESIGN' },
    senderId: 'guest-1', whiteId: 'owner-1', blackId: 'guest-1',
    gameId: 'g1', revision: 4, gameFinished: false, drawOfferFrom: null,
    processedRequestIds: new Set(), ...overrides,
  };
}

test('authorizes a player resignation and rejects non-players', () => {
  assert.deepEqual(authorizeGameAction(actionInput()), { accepted: true });
  assert.equal(authorizeGameAction(actionInput({ senderId: 'spectator' })).reason, 'unknown-player');
});

test('rejects stale, cross-game and replayed game actions', () => {
  assert.equal(authorizeGameAction(actionInput({ revision: 5 })).reason, 'stale-revision');
  assert.equal(authorizeGameAction(actionInput({ gameId: 'other' })).reason, 'wrong-game');
  const ids = new Set(['a1']);
  assert.equal(authorizeGameAction(actionInput({ processedRequestIds: ids })).reason, 'duplicate-request');
});

test('draw offers and acceptances follow a valid offer lifecycle', () => {
  const offer = { gameId: 'g1', revision: 4, requestId: 'offer', action: 'DRAW_OFFER' };
  assert.deepEqual(authorizeGameAction(actionInput({ request: offer })), { accepted: true });
  assert.equal(authorizeGameAction(actionInput({ request: offer, processedRequestIds: new Set(), drawOfferFrom: 'owner-1' })).reason, 'draw-already-pending');
  const accept = { gameId: 'g1', revision: 4, requestId: 'accept', action: 'DRAW_ACCEPT' };
  assert.equal(authorizeGameAction(actionInput({ request: accept })).reason, 'no-opponent-draw-offer');
  assert.deepEqual(authorizeGameAction(actionInput({ request: accept, drawOfferFrom: 'owner-1' })), { accepted: true });
  assert.equal(authorizeGameAction(actionInput({ request: accept, drawOfferFrom: 'guest-1' })).reason, 'no-opponent-draw-offer');
});

test('resignation cannot occur after completion and rematch requires a finished game', () => {
  assert.equal(authorizeGameAction(actionInput({ gameFinished: true })).reason, 'game-already-finished');
  const rematch = { gameId: 'g1', revision: 4, requestId: 'rematch', action: 'REMATCH' };
  assert.equal(authorizeGameAction(actionInput({ request: rematch })).reason, 'game-not-finished');
  assert.deepEqual(authorizeGameAction(actionInput({ request: rematch, gameFinished: true })), { accepted: true });
});
