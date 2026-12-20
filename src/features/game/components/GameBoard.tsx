import { useEffect, useRef } from 'react';
import { Chessground } from '@lichess-org/chessground';
import type { Api } from '@lichess-org/chessground/api';
import type { Config } from '@lichess-org/chessground/config';
import type { Square } from 'chess.js';

interface GameBoardProps {
  fen: string;
  orientation: 'white' | 'black';
  playerColor: 'white' | 'black' | null;
  legalDests: Map<Square, Square[]>;
  canMove: boolean;
  boardTheme: 'classic' | 'blue' | 'mono';
  onMove: (from: string, to: string) => void;
}

export default function GameBoard({
  fen,
  orientation,
  playerColor,
  legalDests,
  canMove,
  boardTheme,
  onMove,
}: GameBoardProps) {
  const elementRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<Api | null>(null);

  useEffect(() => {
    if (!elementRef.current) return;

    const config: Config = {
      fen,
      orientation,
      coordinates: true,
      animation: { enabled: true, duration: 180 },
      movable: {
        free: false,
        color: canMove ? playerColor || undefined : undefined,
        dests: legalDests,
        showDests: true,
      },
      events: { move: onMove },
    };

    if (!boardRef.current) {
      boardRef.current = Chessground(elementRef.current, config);
    } else {
      boardRef.current.set(config);
    }

    elementRef.current.dataset.theme = boardTheme;
  }, [fen, orientation, playerColor, legalDests, canMove, boardTheme, onMove]);

  useEffect(() => () => {
    boardRef.current?.destroy();
    boardRef.current = null;
  }, []);

  return <div className="board" ref={elementRef} />;
}
