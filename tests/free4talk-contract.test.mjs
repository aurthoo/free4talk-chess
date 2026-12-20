import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const bridge = await readFile(new URL('../src/free4talk/protocol.ts', import.meta.url), 'utf8');
const session = await readFile(new URL('../src/free4talk/useFree4TalkSession.ts', import.meta.url), 'utf8');
const router = await readFile(new URL('../src/free4talk/messageRouter.ts', import.meta.url), 'utf8');
const gameSession = await readFile(new URL('../src/features/game/hooks/useGameSession.ts', import.meta.url), 'utf8');
const hostMessages = await readFile(new URL('../src/free4talk/handlers/hostMessages.ts', import.meta.url), 'utf8');
const syncMessages = await readFile(new URL('../src/free4talk/handlers/syncMessages.ts', import.meta.url), 'utf8');
const moveMessages = await readFile(new URL('../src/free4talk/handlers/moveMessages.ts', import.meta.url), 'utf8');
const gameActionMessages = await readFile(new URL('../src/free4talk/handlers/gameActionMessages.ts', import.meta.url), 'utf8');
const chatMessages = await readFile(new URL('../src/free4talk/handlers/chatMessages.ts', import.meta.url), 'utf8');
const ownerSnapshotStorage = await readFile(new URL('../src/free4talk/ownerSnapshotStorage.ts', import.meta.url), 'utf8');
const noticeMessages = await readFile(new URL('../src/free4talk/handlers/noticeMessages.ts', import.meta.url), 'utf8');

test('bridge pins the documented Free4Talk parent origin', () => {
  assert.match(bridge, /PARENT_ORIGIN\s*=\s*'https:\/\/www\.free4talk\.com'/);
});

test('bridge validates both parent window and exact origin', () => {
  assert.match(bridge, /event\.source\s*!==\s*this\.hostWindow\.parent/);
  assert.match(bridge, /event\.origin\s*!==\s*PARENT_ORIGIN/);
});

test('bridge sends READY once and targets the documented origin', () => {
  assert.match(bridge, /if\s*\(this\.readySent\)\s*return/);
  assert.match(bridge, /postMessage\(\{\s*cmd:\s*'READY'\s*\},\s*PARENT_ORIGIN\)/);
});

test('application gates its connected state on host READY', () => {
  assert.match(hostMessages, /message\.cmd === 'READY'/);
  assert.match(hostMessages, /setReady\(true\)/);
});

test('bridge sends MESSAGE with TCP by default and uses recipient IDs', () => {
  assert.match(bridge, /send\(to:\s*string\s*\|\s*string\[\],\s*data:\s*unknown,\s*protocol:\s*'TCP'\s*\|\s*'UDP'\s*=\s*'TCP'\)/);
  assert.match(bridge, /cmd:\s*'MESSAGE'/);
  assert.match(bridge, /to:\s*recipients/);
});

test('application identifies forwarded senders from message.from', () => {
  assert.match(router, /message\.from/);
  assert.match(router, /typeof message\.from === 'string'/);
});

test('application suppresses sound while the app is minimized', () => {
  assert.match(gameSession, /displayMode\s*!==\s*'MINIMIZED'/);
});

test('host bridge lifecycle is separate from inbound message routing', () => {
  assert.match(session, /createFree4TalkMessageHandler/);
  assert.doesNotMatch(session, /authorizeMoveRequest|authorizeGameAction|isAppMessage/);
  assert.match(router, /handleHostMessage/);
  assert.match(router, /handleSyncMessage/);
  assert.match(router, /handleMoveMessage/);
  assert.match(router, /handleGameActionMessage/);
  assert.match(router, /handleChatMessage/);
  assert.match(syncMessages, /decideIncomingSnapshot/);
  assert.match(syncMessages, /participantsRef\.current\.some/);
  assert.match(syncMessages, /createOwnerSyncResponse/);
  assert.match(hostMessages, /getGuestSyncRecovery/);
  assert.match(moveMessages, /authorizeMoveRequest/);
  assert.match(moveMessages, /senderId: sender/);
  assert.match(gameActionMessages, /authorizeGameAction/);
  assert.match(chatMessages, /participantsRef\.current\.some/);
  assert.match(chatMessages, /participantsRef\.current\.find/);
  assert.match(noticeMessages, /senderRole === 'OWNER'/);
  assert.match(noticeMessages, /data\.revision === \(current\.revision \|\| 0\)/);
  assert.match(noticeMessages, /validOfferer/);
});

test('OWNER snapshot recovery is local, room-scoped and bounded', () => {
  assert.match(ownerSnapshotStorage, /snapshot\.mode !== 'room'/);
  assert.match(ownerSnapshotStorage, /value\.ownerId !== ownerId/);
  assert.match(ownerSnapshotStorage, /MAX_SNAPSHOT_AGE_MS/);
  assert.match(gameSession, /loadOwnerSnapshot/);
  assert.match(gameSession, /restoreOwnerSnapshot/);
  assert.match(hostMessages, /restoreOwnerSnapshot/);
});
