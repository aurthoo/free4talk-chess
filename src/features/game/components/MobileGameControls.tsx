import { useState } from 'react';
import type { GameSnapshot } from '../../../chess/validation';

type GameAction = 'RESIGN' | 'DRAW_OFFER' | 'DRAW_ACCEPT' | 'REMATCH';

interface MobileGameControlsProps {
  snapshot: GameSnapshot | null;
  meId: string | null;
  drawOffer: boolean;
  drawOfferFrom: string | null;
  isOwner: boolean;
  onAction: (action: GameAction) => void;
  onUndo: () => void;
}

/** Compact, thumb-friendly action drawer for the embedded mobile game surface. */
export default function MobileGameControls({
  snapshot,
  meId,
  drawOffer,
  drawOfferFrom,
  isOwner,
  onAction,
  onUndo,
}: MobileGameControlsProps) {
  const [open, setOpen] = useState(false);
  const [confirmResign, setConfirmResign] = useState(false);

  if (!snapshot) return null;

  const finished = Boolean(snapshot.result);

  return (
    <section className="mobile-game-controls" aria-label="Mobile game controls">
      <button
        className="mobile-controls-trigger"
        type="button"
        aria-expanded={open}
        aria-controls="mobile-game-actions"
        onClick={() => { setOpen(value => !value); setConfirmResign(false); }}
      >
        <span>{finished ? 'Game finished' : 'Game actions'}</span>
        <span aria-hidden="true">{open ? '⌄' : '⌃'}</span>
      </button>
      {open && (
        <div className="mobile-controls-sheet" id="mobile-game-actions">
          {finished ? (
            <button className="mobile-action-primary" type="button" onClick={() => onAction('REMATCH')}>
              {isOwner ? 'Start rematch' : 'Request rematch'}
            </button>
          ) : (
            <>
              {drawOffer && drawOfferFrom !== meId && (
                <button className="mobile-action-primary" type="button" onClick={() => onAction('DRAW_ACCEPT')}>
                  Accept draw offer
                </button>
              )}
              <div className="mobile-action-grid">
                <button type="button" onClick={() => onAction('DRAW_OFFER')}>Offer draw</button>
                <button type="button" disabled={!isOwner || !snapshot.san.length} onClick={onUndo}>Undo move</button>
              </div>
              {confirmResign ? (
                <div className="mobile-resign-confirm" role="group" aria-label="Confirm resignation">
                  <span>Resign this game?</span>
                  <button type="button" onClick={() => setConfirmResign(false)}>Keep playing</button>
                  <button className="danger-action" type="button" onClick={() => { onAction('RESIGN'); setConfirmResign(false); setOpen(false); }}>Resign</button>
                </div>
              ) : (
                <button className="mobile-resign-trigger" type="button" onClick={() => setConfirmResign(true)}>Resign</button>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
