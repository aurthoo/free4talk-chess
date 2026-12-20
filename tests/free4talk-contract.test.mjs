import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const bridge = await readFile(new URL('../src/free4talk/protocol.ts', import.meta.url), 'utf8');
const session = await readFile(new URL('../src/free4talk/useFree4TalkSession.ts', import.meta.url), 'utf8');
const app = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8');

test('bridge pins the documented Free4Talk parent origin', () => {
  assert.match(bridge, /PARENT_ORIGIN\s*=\s*'https:\/\/www\.free4talk\.com'/);
});

test('bridge validates both parent window and exact origin', () => {
  assert.match(bridge, /event\.source\s*!==\s*window\.parent/);
  assert.match(bridge, /event\.origin\s*!==\s*PARENT_ORIGIN/);
});

test('bridge sends READY once and targets the documented origin', () => {
  assert.match(bridge, /if\s*\(this\.readySent\)\s*return/);
  assert.match(bridge, /postMessage\(\{\s*cmd:\s*'READY'\s*\},\s*PARENT_ORIGIN\)/);
});

test('application gates its connected state on host READY', () => {
  assert.match(session, /message\.cmd\s*===\s*'READY'/);
  assert.match(session, /setReady\(true\)/);
});

test('bridge sends MESSAGE with TCP by default and uses recipient IDs', () => {
  assert.match(bridge, /send\(to:\s*string\s*\|\s*string\[\],\s*data:\s*unknown,\s*protocol:\s*'TCP'\s*\|\s*'UDP'\s*=\s*'TCP'\)/);
  assert.match(bridge, /cmd:\s*'MESSAGE'/);
  assert.match(bridge, /to:\s*recipients/);
});

test('application identifies forwarded senders from message.from', () => {
  assert.match(session, /message\.from/);
});

test('application suppresses sound while the app is minimized', () => {
  assert.match(app, /displayMode\s*!==\s*'MINIMIZED'/);
});
