import test from 'node:test';
import assert from 'node:assert/strict';
import { acceptDraw, canRequestRematch, offerDraw, resignGame } from '../src/chess/transitions.ts';

const snapshot = {
  version: 1, gameId: 'game-1',
  fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  pgn: '', san: [], status: 'White to move', result: null,
  whiteId: 'owner-1', blackId: 'guest-1', mode: 'room',
  initialSeconds: 300, whiteMs: 300000, blackMs: 300000,
  turnStartedAt: 1000, paused: false, updatedAt: 1000, revision: 0,
};

test('resignation is accepted only from a current player in an active game', () => {
  assert.equal(resignGame(snapshot, 'spectator', 2000), null);
  assert.equal(resignGame({ ...snapshot, result: '1-0' }, 'guest-1', 2000), null);
  assert.equal(resignGame(snapshot, 'guest-1', 2000)?.result, '1-0');
  assert.equal(resignGame(snapshot, 'owner-1', 2000)?.result, '0-1');
});

test('draw offer and acceptance require two different players', () => {
  assert.equal(offerDraw(snapshot, 'spectator', null), null);
  assert.equal(offerDraw(snapshot, 'guest-1', 'owner-1'), null);
  assert.equal(offerDraw(snapshot, 'guest-1', null), 'guest-1');
  assert.equal(acceptDraw(snapshot, 'guest-1', null, 2000), null);
  assert.equal(acceptDraw(snapshot, 'guest-1', 'guest-1', 2000), null);
  assert.equal(acceptDraw(snapshot, 'spectator', 'owner-1', 2000), null);
  assert.equal(acceptDraw(snapshot, 'owner-1', 'guest-1', 2000)?.result, '1/2-1/2');
});

test('rematch requests require a finished game and a participating player', () => {
  assert.equal(canRequestRematch(snapshot, 'owner-1'), false);
  assert.equal(canRequestRematch({ ...snapshot, result: '1-0' }, 'spectator'), false);
  assert.equal(canRequestRematch({ ...snapshot, result: '1-0' }, 'guest-1'), true);
});
