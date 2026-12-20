import test from 'node:test';
import assert from 'node:assert/strict';
import { loadOwnerSnapshot, saveOwnerSnapshot, clearOwnerSnapshot } from '../src/free4talk/ownerSnapshotStorage.ts';

const owner = { id: 'owner-1', role: 'OWNER' };
const guest = { id: 'guest-1', role: 'GUEST' };
const snapshot = {
  version: 1, gameId: 'persisted-game', fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  pgn: '', san: [], status: 'White to move', result: null, whiteId: 'owner-1', blackId: 'guest-1',
  mode: 'room', initialSeconds: 300, whiteMs: 300000, blackMs: 300000,
  turnStartedAt: 1000, paused: false, updatedAt: 1000, revision: 3,
};
function memoryStorage() {
  const values = new Map();
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key),
  };
}

test('OWNER snapshot round-trips only for the same OWNER and both current room players', () => {
  const storage = memoryStorage();
  assert.equal(saveOwnerSnapshot(owner.id, snapshot, storage), true);
  assert.deepEqual(loadOwnerSnapshot(owner.id, [owner, guest], storage, 2000), snapshot);
  assert.equal(loadOwnerSnapshot('other-owner', [owner, guest], storage, 2000), null);
  assert.equal(loadOwnerSnapshot(owner.id, [owner], storage, 2000), null);
  assert.equal(loadOwnerSnapshot(owner.id, [{ ...owner, role: 'GUEST' }, guest], storage, 2000), null);
});

test('storage rejects stale, future-dated, malformed and non-room snapshots', () => {
  const storage = memoryStorage();
  saveOwnerSnapshot(owner.id, snapshot, storage);
  assert.equal(loadOwnerSnapshot(owner.id, [owner, guest], storage, 1000 + 31 * 24 * 60 * 60 * 1000), null);
  const futureStorage = memoryStorage();
  saveOwnerSnapshot(owner.id, { ...snapshot, updatedAt: 9999999999999 }, futureStorage);
  assert.equal(loadOwnerSnapshot(owner.id, [owner, guest], futureStorage, 2000), null);
  assert.equal(saveOwnerSnapshot(owner.id, { ...snapshot, mode: 'computer' }, storage), false);
  storage.setItem('free4talk-chess:owner-snapshot:v1', '{broken');
  assert.equal(loadOwnerSnapshot(owner.id, [owner, guest], storage, 2000), null);
});

test('clear removes the single local OWNER recovery record', () => {
  const storage = memoryStorage();
  saveOwnerSnapshot(owner.id, snapshot, storage);
  clearOwnerSnapshot(storage);
  assert.equal(loadOwnerSnapshot(owner.id, [owner, guest], storage, 2000), null);
});
