import test from 'node:test';
import assert from 'node:assert/strict';
import { handleHostMessage } from '../src/free4talk/handlers/hostMessages.ts';
import { handleSyncMessage } from '../src/free4talk/handlers/syncMessages.ts';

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

function createContext({ role = 'GUEST', id = 'guest-1', participants = [], currentSnapshot = null } = {}) {
  const sent = [];
  const notices = [];
  const installed = [];
  const context = {
    bridge: { send: (...args) => sent.push(args) },
    meRef: { current: { id, role } },
    participantsRef: { current: participants },
    snapshotRef: { current: currentSnapshot },
    chatRef: { current: [] },
    handlersRef: { current: { installSnapshot: value => installed.push(value) } },
    setParticipants: value => { context.participantsRef.current = value; },
    setMe: () => {},
    setDisplayMode: () => {},
    setReady: () => {},
    setNotice: value => notices.push(value),
    mergeIncomingChat: () => {},
    mergeChatHistory: () => {},
    setDrawOffer: () => {},
    setDrawOfferFrom: () => {},
    gameRef: { current: {} },
    processedRequests: { current: new Set() },
    processedActions: { current: new Set() },
    drawOfferRef: { current: false },
    drawOfferFromRef: { current: null },
    startGameRef: { current: () => {} },
  };
  return { context, sent, notices, installed };
}

test('guest waits without electing an OWNER when the participant list has none', () => {
  const { context, sent, notices } = createContext();
  assert.equal(handleHostMessage(context, {
    cmd: 'PARTICIPANT_LIST',
    data: [{ id: 'guest-1', role: 'GUEST' }],
  }), true);

  assert.equal(sent.length, 0);
  assert.match(notices.at(-1), /OWNER is unavailable/);
  assert.match(notices.at(-1), /no replacement will be elected/);
});

test('guest requests authoritative recovery and clears the unavailable state when OWNER returns', () => {
  const { context, sent, notices } = createContext({
    currentSnapshot: snapshot(),
  });

  handleHostMessage(context, {
    cmd: 'PARTICIPANT_LIST',
    data: [{ id: 'guest-1', role: 'GUEST' }],
  });
  handleHostMessage(context, {
    cmd: 'PARTICIPANT_LIST',
    data: [
      { id: 'guest-1', role: 'GUEST' },
      { id: 'owner-1', role: 'OWNER' },
    ],
  });

  assert.deepEqual(sent, [[
    'owner-1',
    { app: 'F4T_CHESS', type: 'SYNC_REQUEST', version: 1 },
    'TCP',
  ]]);
  assert.match(notices.at(-1), /OWNER is back/);
  assert.match(notices.at(-1), /Synchronizing the latest game/);
});

test('OWNER answers only known participants with current state and bounded chat history', () => {
  const participants = [
    { id: 'owner-1', role: 'OWNER' },
    { id: 'guest-1', role: 'GUEST' },
  ];
  const { context, sent } = createContext({
    role: 'OWNER',
    id: 'owner-1',
    participants,
    currentSnapshot: snapshot(),
  });
  context.chatRef.current = Array.from({ length: 30 }, (_, index) => ({
    id: `chat-${index}`, from: 'guest-1', text: `message ${index}`, at: index,
  }));

  handleSyncMessage(context, {
    sender: 'unknown-guest',
    data: { app: 'F4T_CHESS', type: 'SYNC_REQUEST', version: 1 },
  });
  assert.equal(sent.length, 0);

  handleSyncMessage(context, {
    sender: 'guest-1',
    data: { app: 'F4T_CHESS', type: 'SYNC_REQUEST', version: 1 },
  });

  assert.equal(sent.length, 2);
  assert.equal(sent[0][0], 'guest-1');
  assert.deepEqual(sent[0][1], {
    app: 'F4T_CHESS', type: 'STATE', snapshot: context.snapshotRef.current,
  });
  assert.equal(sent[1][1].type, 'CHAT_HISTORY');
  assert.equal(sent[1][1].entries.length, 25);
  assert.equal(sent[1][1].entries[0].id, 'chat-5');
});

test('guest installs only a newer snapshot from the currently listed OWNER', () => {
  const { context, installed } = createContext({
    participants: [
      { id: 'owner-1', role: 'OWNER' },
      { id: 'guest-1', role: 'GUEST' },
      { id: 'spectator-1', role: 'GUEST' },
    ],
    currentSnapshot: snapshot(4, 4000),
  });

  const next = snapshot(5, 5000);
  const message = { app: 'F4T_CHESS', type: 'STATE', snapshot: next };
  handleSyncMessage(context, { sender: 'spectator-1', data: message });
  handleSyncMessage(context, { sender: 'owner-1', data: { ...message, snapshot: snapshot(4, 4000) } });
  assert.deepEqual(installed, []);

  handleSyncMessage(context, { sender: 'owner-1', data: message });
  assert.deepEqual(installed, [next]);
});
