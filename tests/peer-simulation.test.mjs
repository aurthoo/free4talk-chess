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


import { Chess } from 'chess.js';
import { authorizeMoveRequest } from '../src/chess/authority.ts';
import { getAssignedPlayerColor, mergeChatEntries, MAX_CHAT_HISTORY } from '../src/free4talk/session.ts';

test('two peers converge after an authorized legal move; stale and replayed requests fail', () => {
  const initial = {
    version: 1, gameId: 'move-game', fen: new Chess().fen(), pgn: '', san: [],
    status: 'White to move', result: null, whiteId: 'owner-1', blackId: 'guest-1',
    mode: 'room', initialSeconds: 300, whiteMs: 300000, blackMs: 300000,
    turnStartedAt: 1000, paused: false, updatedAt: 1000, revision: 0,
  };
  const ownerChess = new Chess(initial.fen);
  let ownerState = initial;
  let guestState = initial;
  const processed = new Set();
  const request = { gameId: initial.gameId, revision: 0, requestId: 'move-e2e4', from: 'e2', to: 'e4' };
  const decision = authorizeMoveRequest({
    request, senderId: 'guest-1', expectedPlayerId: 'guest-1', gameId: initial.gameId,
    revision: 0, gameFinished: false, processedRequestIds: processed,
  });
  assert.deepEqual(decision, { accepted: true });
  const move = ownerChess.move({ from: request.from, to: request.to });
  ownerState = {
    ...initial, fen: ownerChess.fen(), pgn: ownerChess.pgn(), san: ownerChess.history(),
    status: 'Black to move', revision: 1, updatedAt: 2000, turnStartedAt: 2000,
  };
  guestState = { ...ownerState }; // Simulated authoritative TCP STATE delivery.
  assert.equal(move.san, 'e4');
  assert.equal(isGameSnapshot(ownerState), true);
  assert.deepEqual(guestState, ownerState);
  assert.deepEqual(authorizeMoveRequest({
    request, senderId: 'guest-1', expectedPlayerId: 'guest-1', gameId: initial.gameId,
    revision: 0, gameFinished: false, processedRequestIds: processed,
  }), { accepted: false, reason: 'duplicate-request' });
  assert.deepEqual(authorizeMoveRequest({
    request: { ...request, requestId: 'stale-move' }, senderId: 'guest-1',
    expectedPlayerId: 'guest-1', gameId: initial.gameId, revision: 1,
    gameFinished: false, processedRequestIds: processed,
  }), { accepted: false, reason: 'stale-revision' });
});

test('chat live delivery and reconnect history merge without duplicates and stay bounded', () => {
  const live = [
    { id: 'm2', from: 'guest-1', text: 'second', at: 2000 },
    { id: 'm1', from: 'owner-1', text: 'first', at: 1000 },
  ];
  const recovered = [
    { id: 'm1', from: 'owner-1', text: 'first', at: 1000 },
    { id: 'm3', from: 'guest-2', text: 'third', at: 3000 },
  ];
  const merged = mergeChatEntries(live, recovered);
  assert.deepEqual(merged.map(entry => entry.id), ['m1', 'm2', 'm3']);
  assert.equal(mergeChatEntries(merged, recovered).length, 3);
  const many = Array.from({ length: MAX_CHAT_HISTORY + 5 }, (_, i) => ({
    id: `message-${i}`, from: 'owner-1', text: 'message', at: i,
  }));
  assert.equal(mergeChatEntries([], many).length, MAX_CHAT_HISTORY);
  assert.equal(mergeChatEntries([], many)[0].id, 'message-5');
});


test('assigned player color resolves both sides and leaves spectators unassigned', () => {
  assert.equal(getAssignedPlayerColor('owner-1', 'guest-1', 'owner-1'), 'white');
  assert.equal(getAssignedPlayerColor('owner-1', 'guest-1', 'guest-1'), 'black');
  assert.equal(getAssignedPlayerColor('owner-1', 'guest-1', 'spectator-1'), null);
  assert.equal(getAssignedPlayerColor('owner-1', 'guest-1', null), null);
});

test('the Black guest can make a legal move after the White owner opens', () => {
  const ownerChess = new Chess();
  const processed = new Set();
  const whiteOpening = ownerChess.move({ from: 'e2', to: 'e4' });
  assert.equal(whiteOpening.san, 'e4');
  assert.equal(ownerChess.turn(), 'b');

  const blackRequest = {
    gameId: 'black-turn-game', revision: 1, requestId: 'black-e7e5', from: 'e7', to: 'e5',
  };
  const decision = authorizeMoveRequest({
    request: blackRequest, senderId: 'guest-1', expectedPlayerId: 'guest-1',
    gameId: 'black-turn-game', revision: 1, gameFinished: false,
    processedRequestIds: processed,
  });
  assert.deepEqual(decision, { accepted: true });

  const blackMove = ownerChess.move({ from: blackRequest.from, to: blackRequest.to });
  assert.equal(blackMove.san, 'e5');
  assert.equal(ownerChess.turn(), 'w');
  const guestChess = new Chess(ownerChess.fen());
  assert.equal(guestChess.fen(), ownerChess.fen());
  assert.deepEqual(ownerChess.history(), ['e4', 'e5']);
  assert.deepEqual(guestChess.history(), []); // A FEN snapshot synchronizes position, not local move history.
});


test('two-peer sequence converges across White and Black turns with replay and spectator rejection', () => {
  const initialChess = new Chess();
  const initial = {
    version: 1, gameId: 'two-ply-game', fen: initialChess.fen(), pgn: '', san: [],
    status: 'White to move', result: null, whiteId: 'owner-1', blackId: 'guest-1',
    mode: 'room', initialSeconds: 300, whiteMs: 300000, blackMs: 300000,
    turnStartedAt: 1000, paused: false, updatedAt: 1000, revision: 0,
  };
  const ownerChess = new Chess(initial.fen);
  let ownerState = initial;
  let guestState = initial;
  const processed = new Set();

  const publishOwnerMove = (from, to, revision, updatedAt) => {
    const move = ownerChess.move({ from, to });
    ownerState = {
      ...ownerState,
      fen: ownerChess.fen(),
      pgn: ownerChess.pgn(),
      san: ownerChess.history(),
      status: ownerChess.turn() === 'w' ? 'White to move' : 'Black to move',
      revision,
      updatedAt,
      turnStartedAt: updatedAt,
    };
    assert.equal(isGameSnapshot(ownerState), true);
    const sync = decideIncomingSnapshot({ senderIsOwner: true, current: guestState, incoming: ownerState });
    assert.deepEqual(sync, { accepted: true });
    guestState = { ...ownerState };
    return move;
  };

  assert.equal(publishOwnerMove('e2', 'e4', 1, 2000).san, 'e4');
  assert.equal(guestState.fen, ownerChess.fen());

  const blackRequest = {
    gameId: initial.gameId, revision: 1, requestId: 'black-e7e5', from: 'e7', to: 'e5',
  };
  assert.deepEqual(authorizeMoveRequest({
    request: blackRequest, senderId: 'guest-1', expectedPlayerId: 'guest-1',
    gameId: initial.gameId, revision: ownerState.revision, gameFinished: false,
    processedRequestIds: processed,
  }), { accepted: true });
  assert.equal(ownerChess.move({ from: blackRequest.from, to: blackRequest.to }).san, 'e5');
  ownerState = {
    ...ownerState, fen: ownerChess.fen(), pgn: ownerChess.pgn(), san: ownerChess.history(),
    status: 'White to move', revision: 2, updatedAt: 3000, turnStartedAt: 3000,
  };
  assert.deepEqual(decideIncomingSnapshot({
    senderIsOwner: true, current: guestState, incoming: ownerState,
  }), { accepted: true });
  guestState = { ...ownerState };

  assert.equal(publishOwnerMove('g1', 'f3', 3, 4000).san, 'Nf3');
  assert.deepEqual(ownerState.san, ['e4', 'e5', 'Nf3']);
  assert.deepEqual(guestState, ownerState);
  assert.equal(guestState.fen, ownerChess.fen());

  assert.deepEqual(authorizeMoveRequest({
    request: blackRequest, senderId: 'guest-1', expectedPlayerId: 'guest-1',
    gameId: initial.gameId, revision: 3, gameFinished: false, processedRequestIds: processed,
  }), { accepted: false, reason: 'duplicate-request' });
  assert.deepEqual(authorizeMoveRequest({
    request: { ...blackRequest, requestId: 'spectator-attempt' },
    senderId: 'spectator-1', expectedPlayerId: 'owner-1', gameId: initial.gameId,
    revision: 3, gameFinished: false, processedRequestIds: processed,
  }), { accepted: false, reason: 'out-of-turn' });
  assert.deepEqual(decideIncomingSnapshot({
    senderIsOwner: false, current: guestState,
    incoming: { ...ownerState, revision: 4, updatedAt: 5000 },
  }), { accepted: false, reason: 'untrusted-sender' });
});
