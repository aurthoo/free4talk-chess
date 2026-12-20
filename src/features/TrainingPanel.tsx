import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Square, type Move } from 'chess.js';
import { Chessground } from '@lichess-org/chessground';
import type { Api } from '@lichess-org/chessground/api';
import type { Config } from '@lichess-org/chessground/config';

const PUZZLE_FEN = 'k7/2Q5/2K5/8/8/8/8/8 w - - 0 1';
const SOLUTION = 'c7b7';

export default function TrainingPanel() {
  const element = useRef<HTMLDivElement>(null);
  const board = useRef<Api | null>(null);
  const game = useRef(new Chess(PUZZLE_FEN));
  const [fen, setFen] = useState(PUZZLE_FEN);
  const [message, setMessage] = useState('White to move: find checkmate in one.');
  const [solved, setSolved] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [attempts, setAttempts] = useState(0);

  const dests = useMemo(() => {
    const position = new Chess(fen);
    const map = new Map<Square, Square[]>();
    position.board().forEach((row, r) => row.forEach((piece, c) => {
      if (!piece || piece.color !== position.turn()) return;
      const from = `${'abcdefgh'[c]}${8-r}` as Square;
      const moves = position.moves({ square: from, verbose: true }) as Move[];
      if (moves.length) map.set(from, moves.map(move => move.to));
    }));
    return map;
  }, [fen]);

  useEffect(() => {
    if (!element.current) return;
    const config: Config = {
      fen, orientation: 'white', coordinates: true,
      animation: { enabled: true, duration: 180 },
      movable: {
        free: false, color: solved ? undefined : 'white', dests,
        showDests: true,
        events: { after: (from, to) => {
          if (solved) return;
          setAttempts(value => value + 1);
          try {
            const move = game.current.move({ from, to, promotion: 'q' });
            if (!move) return;
            setFen(game.current.fen());
            if (`${move.from}${move.to}${move.promotion || ''}` === SOLUTION && game.current.isCheckmate()) {
              setSolved(true); setMessage('Solved! Qb7# is checkmate.');
            } else {
              game.current = new Chess(PUZZLE_FEN); setFen(PUZZLE_FEN);
              setMessage('Not quite. The puzzle has been reset — look for a forcing check.');
            }
          } catch {
            setMessage('That move is not legal. Try another move.');
          }
        } }
      }
    };
    if (!board.current) board.current = Chessground(element.current, config);
    else board.current.set(config);
  }, [fen, dests, solved]);

  useEffect(() => () => board.current?.destroy(), []);

  const reset = () => {
    game.current = new Chess(PUZZLE_FEN);
    setFen(PUZZLE_FEN); setMessage('White to move: find checkmate in one.');
    setSolved(false); setShowHint(false);
  };

  return <div className="training-content">
    <div className="puzzle-heading"><div><span className="eyebrow">TACTICS PRACTICE</span><h2>Mate in one</h2><p>White to move. Find the forced checkmate.</p></div><span className="puzzle-rating">Beginner</span></div>
    <div className="puzzle-board"><div ref={element} /></div>
    <div className={`puzzle-message ${solved ? 'success' : ''}`}>{message}</div>
    <div className="puzzle-actions"><button onClick={() => setShowHint(true)} disabled={solved}>Hint</button><button onClick={reset}>Try again</button></div>
    {showHint && !solved && <p className="muted">Hint: move the queen from c7 to b7, protected by your king.</p>}
    <div className="puzzle-meta"><span>Attempts: {attempts}</span><span>{solved ? 'Completed' : 'In progress'}</span></div>
    <div className="training-library"><h3>Opening & endgame study</h3>
      <div className="training-row"><b>Italian Game</b><span>1. e4 e5 2. Nf3 Nc6 3. Bc4 — rapid development and central control.</span></div>
      <div className="training-row"><b>Ruy López</b><span>1. e4 e5 2. Nf3 Nc6 3. Bb5 — pressure on the c6 knight.</span></div>
      <div className="training-row"><b>Queen’s Gambit</b><span>1. d4 d5 2. c4 — challenge Black’s central pawn.</span></div>
      <div className="training-row"><b>King and pawn endings</b><span>Practice opposition, king activity and promoting a passed pawn against Stockfish.</span></div>
    </div>
  </div>;
}
