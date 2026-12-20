import test from 'node:test';
import assert from 'node:assert/strict';
import { isSessionOwnerAvailable } from '../src/free4talk/session.ts';

test('the local OWNER remains authoritative even if the participant list is late', () => {
  assert.equal(isSessionOwnerAvailable('OWNER', []), true);
});

test('guests can act only while the original OWNER is present', () => {
  assert.equal(isSessionOwnerAvailable('GUEST', [{ id: 'owner-1', role: 'OWNER' }]), true);
  assert.equal(isSessionOwnerAvailable('GUEST', [{ id: 'guest-1', role: 'GUEST' }]), false);
  assert.equal(isSessionOwnerAvailable(null, []), false);
});
