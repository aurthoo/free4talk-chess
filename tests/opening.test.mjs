import test from 'node:test';
import assert from 'node:assert/strict';
import { recognizeOpening } from '../src/chess/opening.ts';

test('recognizes common opening prefixes', () => {
  assert.equal(recognizeOpening(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5']), 'Ruy López');
  assert.equal(recognizeOpening(['e4', 'c5']), 'Sicilian Defence');
  assert.equal(recognizeOpening(['d4', 'd5', 'c4']), "Queen's Gambit");
});

test('handles incomplete and unrecognized opening lines', () => {
  assert.equal(recognizeOpening([]), 'Waiting for the first moves');
  assert.equal(recognizeOpening(['h4']), 'Opening not identified yet');
});
