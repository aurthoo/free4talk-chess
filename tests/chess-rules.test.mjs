import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';

test('standard game starts from the orthodox initial position', () => {
  const chess = new Chess();
  assert.equal(chess.turn(), 'w');
  assert.equal(chess.moves().length, 20);
  assert.equal(chess.isGameOver(), false);
});

test('rejects illegal moves and preserves the position', () => {
  const chess = new Chess();
  const before = chess.fen();
  assert.throws(() => chess.move({ from: 'e2', to: 'e5' }));
  assert.equal(chess.fen(), before);
});

test('supports captures and updates captured-piece material on the board', () => {
  const chess = new Chess();
  for (const move of ['e4', 'd5', 'exd5']) chess.move(move);
  assert.equal(chess.get('d5').type, 'p');
  assert.equal(chess.get('d5').color, 'w');
  assert.equal(chess.history().at(-1), 'exd5');
});

test('supports kingside castling when the path is clear and safe', () => {
  const chess = new Chess();
  for (const move of ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'O-O']) chess.move(move);
  assert.equal(chess.get('g1').type, 'k');
  assert.equal(chess.get('f1').type, 'r');
});

test('supports en passant capture', () => {
  const chess = new Chess();
  for (const move of ['e4', 'a6', 'e5', 'd5', 'exd6']) chess.move(move);
  assert.equal(chess.get('d5'), undefined);
  assert.equal(chess.get('d6').color, 'w');
});

test('supports explicit pawn promotion', () => {
  const chess = new Chess('7k/P7/8/8/8/8/8/7K w - - 0 1');
  const move = chess.move({ from: 'a7', to: 'a8', promotion: 'q' });
  assert.equal(move.promotion, 'q');
  assert.equal(chess.get('a8').type, 'q');
});

test('detects checkmate and records the winner', () => {
  const chess = new Chess();
  for (const move of ['f3', 'e5', 'g4', 'Qh4#']) chess.move(move);
  assert.equal(chess.isCheckmate(), true);
  assert.equal(chess.isGameOver(), true);
  assert.equal(chess.turn(), 'w');
});

test('detects stalemate', () => {
  const chess = new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
  assert.equal(chess.isStalemate(), true);
  assert.equal(chess.isDraw(), true);
});

test('detects insufficient material', () => {
  const chess = new Chess('8/8/8/8/8/8/4K3/6k1 w - - 0 1');
  assert.equal(chess.isInsufficientMaterial(), true);
  assert.equal(chess.isDraw(), true);
});
