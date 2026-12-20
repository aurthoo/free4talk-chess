import type { Move } from 'chess.js';
import type { MutableRefObject } from 'react';
import type { AppMessage, GameSnapshot } from '../chess/validation';

/** Narrow callback contract shared by the Free4Talk session and React app. */
export interface SessionHandlers {
  installSnapshot: (snapshot: GameSnapshot) => void;
  publishState: (snapshot: GameSnapshot) => void;
  updateAfterMove: (move: Move) => void;
  broadcast: (message: AppMessage) => void;
}

export type SessionHandlersRef = MutableRefObject<SessionHandlers>;

export function createSessionHandlers(): SessionHandlers {
  return {
    installSnapshot: () => {},
    publishState: () => {},
    updateAfterMove: () => {},
    broadcast: () => {},
  };
}
