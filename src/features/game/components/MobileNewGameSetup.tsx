import { useMemo, useState } from 'react';
import type { GameMode } from '../../../chess/validation';
import type { Participant } from '../../../free4talk/protocol';

interface MobileNewGameSetupProps {
  mode: GameMode;
  clockMinutes: number;
  isOwner: boolean;
  ready: boolean;
  meId: string | null;
  participants: Participant[];
  onModeChange: (mode: GameMode) => void;
  onClockMinutesChange: (minutes: number) => void;
  onStartGame: (opponentId?: string) => void;
}

/** Compact setup sheet for starting a match without pushing the board out of view. */
export default function MobileNewGameSetup({
  mode,
  clockMinutes,
  isOwner,
  ready,
  meId,
  participants,
  onModeChange,
  onClockMinutesChange,
  onStartGame,
}: MobileNewGameSetupProps) {
  const opponents = useMemo(
    () => participants.filter(participant => participant.role === 'GUEST' && participant.id !== meId),
    [participants, meId],
  );
  const [selectedOpponentId, setSelectedOpponentId] = useState<string | null>(null);
  const [open, setOpen] = useState(true);
  const selectedOpponent = opponents.find(participant => participant.id === selectedOpponentId);
  const opponentId = selectedOpponent?.id ?? opponents[0]?.id;

  return (
    <section className="mobile-new-game" aria-label="New game setup">
      <button
        className="mobile-new-game-trigger"
        type="button"
        aria-expanded={open}
        aria-controls="mobile-new-game-sheet"
        onClick={() => setOpen(value => !value)}
      >
        <span>{open ? 'Match setup' : 'Set up a match'}</span>
        <span aria-hidden="true">{open ? '−' : '+'}</span>
      </button>
      {open && (
        <div className="mobile-new-game-sheet" id="mobile-new-game-sheet">
          <div className="mobile-setup-modes" role="group" aria-label="Opponent type">
            <button type="button" className={mode === 'room' ? 'selected' : ''} aria-pressed={mode === 'room'} onClick={() => onModeChange('room')}>Room player</button>
            <button type="button" className={mode === 'computer' ? 'selected' : ''} aria-pressed={mode === 'computer'} onClick={() => onModeChange('computer')}>Computer</button>
          </div>

          <label className="mobile-setup-label" htmlFor="mobile-clock-control">Time control</label>
          <select id="mobile-clock-control" value={clockMinutes} onChange={event => onClockMinutesChange(Number(event.target.value))}>
            <option value={1}>1 minute · Bullet</option>
            <option value={3}>3 minutes · Blitz</option>
            <option value={5}>5 minutes · Blitz</option>
            <option value={10}>10 minutes · Rapid</option>
            <option value={15}>15 minutes · Rapid</option>
          </select>

          {mode === 'room' && (
            <div className="mobile-opponent-list" role="group" aria-label="Choose room opponent">
              {opponents.length ? opponents.map((participant, index) => (
                <button
                  key={participant.id}
                  type="button"
                  className={(selectedOpponent?.id ?? opponents[0]?.id) === participant.id ? 'selected' : ''}
                  aria-pressed={(selectedOpponent?.id ?? opponents[0]?.id) === participant.id}
                  onClick={() => setSelectedOpponentId(participant.id)}
                >
                  <span className="mobile-opponent-avatar" aria-hidden="true">♟</span>
                  <span>Room player {index + 1}</span>
                  <span className="mobile-opponent-check" aria-hidden="true">{(selectedOpponent?.id ?? opponents[0]?.id) === participant.id ? '✓' : ''}</span>
                </button>
              )) : <p className="muted">Waiting for another player to open Chess in this room.</p>}
            </div>
          )}

          <button
            className="mobile-new-game-start"
            type="button"
            disabled={!ready || !isOwner || (mode === 'room' && !opponentId)}
            onClick={() => onStartGame(mode === 'room' ? opponentId : undefined)}
          >
            {mode === 'computer' ? 'Start vs Stockfish' : 'Start room match'}
          </button>
          {!isOwner && <p className="muted">Only the session OWNER can start a match.</p>}
        </div>
      )}
    </section>
  );
}
