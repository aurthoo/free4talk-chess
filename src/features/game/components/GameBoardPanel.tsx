import type { Square } from 'chess.js';
import { START_FEN } from '../../../chess/constants';
import type { GameSnapshot } from '../../../chess/validation';
import GameBoard from './GameBoard';

export type BoardTheme = 'classic' | 'blue' | 'mono';

interface GameBoardPanelProps {
  snapshot: GameSnapshot | null;
  whiteName: string;
  blackName: string;
  displayedWhite: number;
  displayedBlack: number;
  sideToMove: 'w' | 'b';
  orientation: 'white' | 'black';
  playerColor: 'white' | 'black' | null;
  legalDests: Map<Square, Square[]>;
  ready: boolean;
  ownerAvailable: boolean;
  boardTheme: BoardTheme;
  soundEnabled: boolean;
  notice: string;
  onMove: (from: string, to: string) => void;
  onFlip: () => void;
  onBoardThemeChange: (theme: BoardTheme) => void;
  onToggleSound: () => void;
}

function formatClock(milliseconds: number) {
  const seconds = Math.max(0, Math.ceil(milliseconds / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export default function GameBoardPanel({
  snapshot,
  whiteName,
  blackName,
  displayedWhite,
  displayedBlack,
  sideToMove,
  orientation,
  playerColor,
  legalDests,
  ready,
  ownerAvailable,
  boardTheme,
  soundEnabled,
  notice,
  onMove,
  onFlip,
  onBoardThemeChange,
  onToggleSound,
}: GameBoardPanelProps) {
  const canMove = !!snapshot
    && !!playerColor
    && playerColor === (sideToMove === 'w' ? 'white' : 'black')
    && !snapshot.result
    && ready
    && ownerAvailable;

  return (
    <>
      <div className="board-column">
        <div className="player-strip">
          <div className="player-ident">
            <div className="avatar">♟</div>
            <div><strong>{blackName}</strong><small>{snapshot?.blackId === 'STOCKFISH' ? 'Computer opponent' : 'Black'}</small></div>
          </div>
          <div className={`clock ${snapshot && sideToMove === 'b' && !snapshot.result ? 'active' : ''}`}>{formatClock(displayedBlack)}</div>
        </div>
        <div className="board-frame">
          <GameBoard
            fen={snapshot?.fen || START_FEN}
            orientation={orientation}
            playerColor={playerColor}
            legalDests={legalDests}
            canMove={canMove}
            boardTheme={boardTheme}
            onMove={onMove}
          />
        </div>
        <div className="player-strip">
          <div className="player-ident">
            <div className="avatar white-avatar">♙</div>
            <div><strong>{whiteName}</strong><small>White</small></div>
          </div>
          <div className={`clock ${snapshot && sideToMove === 'w' && !snapshot.result ? 'active' : ''}`}>{formatClock(displayedWhite)}</div>
        </div>
      </div>
      <div className="below-board">
        <span className="turn-label">{snapshot?.status || notice}</span>
        <div className="board-options">
          <button className="subtle-button" onClick={onFlip}>⇅ Flip board</button>
          <select aria-label="Board theme" value={boardTheme} onChange={event => onBoardThemeChange(event.target.value as BoardTheme)}>
            <option value="classic">Classic</option>
            <option value="blue">Ocean</option>
            <option value="mono">Monochrome</option>
          </select>
          <button className="subtle-button" onClick={onToggleSound}>{soundEnabled ? 'Sound on' : 'Sound off'}</button>
        </div>
      </div>
    </>
  );
}
