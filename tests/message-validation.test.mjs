import test from 'node:test';
import assert from 'node:assert/strict';
import { isAppMessage, isGameSnapshot } from '../src/chess/validation.ts';

const snapshot = {
  version: 1, gameId: 'game-1', fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  pgn: '', san: [], status: 'White to move', result: null, whiteId: 'owner', blackId: 'guest',
  mode: 'room', initialSeconds: 300, whiteMs: 300000, blackMs: 300000,
  turnStartedAt: 1000, paused: false, updatedAt: 1000, revision: 0
};

test('accepts a valid versioned standard-chess snapshot', () => assert.equal(isGameSnapshot(snapshot), true));
test('rejects malformed FEN and unbounded snapshot data', () => {
  assert.equal(isGameSnapshot({ ...snapshot, fen: 'not-a-position' }), false);
  assert.equal(isGameSnapshot({ ...snapshot, san: Array(2001).fill('e4') }), false);
  assert.equal(isGameSnapshot({ ...snapshot, revision: -1 }), false);
});
test('validates message variants and rejects unknown message types', () => {
  assert.equal(isAppMessage({ app: 'F4T_CHESS', type: 'STATE', snapshot }), true);
  assert.equal(isAppMessage({ app: 'F4T_CHESS', type: 'MOVE_REQUEST', gameId: 'g', from: 'e2', to: 'e4', requestId: 'r1', revision: 0 }), true);
  assert.equal(isAppMessage({ app: 'F4T_CHESS', type: 'MOVE_REQUEST', gameId: 'g', from: 'e2', to: 'e4', promotion: 'king', requestId: 'r1', revision: 0 }), false);
  assert.equal(isAppMessage({ app: 'F4T_CHESS', type: 'NOTICE', gameId: 'g', revision: 0, text: 'Your opponent offers a draw.', offerer: 'guest' }), true);
  assert.equal(isAppMessage({ app: 'F4T_CHESS', type: 'NOTICE', revision: 0, text: 'Draw offer', offerer: 'guest' }), false);
  assert.equal(isAppMessage({ app: 'F4T_CHESS', type: 'NOTICE', gameId: 'g', text: 'Draw offer', offerer: 'guest' }), false);
  assert.equal(isAppMessage({ app: 'F4T_CHESS', type: 'NOTICE', gameId: 'g', revision: -1, text: 'Draw offer', offerer: 'guest' }), false);
  assert.equal(isAppMessage({ app: 'F4T_CHESS', type: 'NOTICE', gameId: 'g', revision: 0, text: 'Draw offer' }), false);
  assert.equal(isAppMessage({ app: 'F4T_CHESS', type: 'ACTION', gameId: 'g', revision: 0, requestId: 'a1', action: 'RESIGN' }), true);
  assert.equal(isAppMessage({ app: 'F4T_CHESS', type: 'ACTION', gameId: 'g', action: 'RESIGN' }), false);
  assert.equal(isAppMessage({ app: 'F4T_CHESS', type: 'UNRECOGNIZED' }), false);
  assert.equal(isAppMessage({ app: 'F4T_CHESS', type: 'CHAT', text: 'x'.repeat(301), messageId: 'm', at: 1 }), false);
});


test('validates bounded chat history sync and rejects malformed entries', () => {
  const entry = { id: 'm1', from: 'owner-1', text: 'Hello', at: 1000 };
  assert.equal(isAppMessage({ app: 'F4T_CHESS', type: 'CHAT_HISTORY', entries: [entry] }), true);
  assert.equal(isAppMessage({ app: 'F4T_CHESS', type: 'CHAT_HISTORY', entries: Array(26).fill(entry) }), false);
  assert.equal(isAppMessage({ app: 'F4T_CHESS', type: 'CHAT_HISTORY', entries: [{ ...entry, text: 'x'.repeat(301) }] }), false);
  assert.equal(isAppMessage({ app: 'F4T_CHESS', type: 'CHAT', text: 'hello', messageId: 'm1', at: -1 }), false);
});
