import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const app = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8');
const board = await readFile(new URL('../src/features/game/components/GameBoard.tsx', import.meta.url), 'utf8');

test('application delegates Chessground rendering to the game feature', () => {
  assert.match(app, /from '\.\/features\/game\/components\/GameBoard'/);
  assert.doesNotMatch(app, /from ['"]@lichess-org\/chessground/);
  assert.doesNotMatch(app, /Chessground\(/);
});

test('game board owns and disposes its Chessground instance', () => {
  assert.match(board, /Chessground\(elementRef\.current, config\)/);
  assert.match(board, /boardRef\.current\.set\(config\)/);
  assert.match(board, /boardRef\.current\?\.destroy\(\)/);
});

test('manual orientation does not change the assigned player's movable color', () => {
  assert.match(board, /orientation,\s*playerColor/);
  assert.match(board, /color:\s*canMove\s*\?\s*playerColor\s*\|\|\s*undefined/);
});
