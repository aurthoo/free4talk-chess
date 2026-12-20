import { useEffect, useRef, useState } from 'react';
import type { GameSnapshot } from '../../../chess/validation';

interface LocalGameRecord {
  id: string;
  result: string;
  mode: string;
  moves: number;
  date: string;
}

interface LocalGameStats {
  wins: number;
  losses: number;
  draws: number;
  games: LocalGameRecord[];
}

const DEFAULT_STATS: LocalGameStats = { wins: 0, losses: 0, draws: 0, games: [] };

function readStats(): LocalGameStats {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem('f4t-chess-record') || 'null');
    if (!parsed || typeof parsed !== 'object') return DEFAULT_STATS;
    const value = parsed as Partial<LocalGameStats>;
    const count = (candidate: unknown) =>
      Number.isSafeInteger(candidate) && Number(candidate) >= 0 ? Number(candidate) : 0;
    return {
      wins: count(value.wins),
      losses: count(value.losses),
      draws: count(value.draws),
      games: Array.isArray(value.games) ? value.games.filter(game =>
        !!game && typeof game.id === 'string' && typeof game.result === 'string'
        && typeof game.mode === 'string' && Number.isSafeInteger(game.moves)
        && typeof game.date === 'string'
      ).slice(0, 50) : [],
    };
  } catch {
    return DEFAULT_STATS;
  }
}

function readRating() {
  try {
    const value = Number(localStorage.getItem('f4t-chess-rating') || 1200);
    return Number.isFinite(value) ? Math.max(100, value) : 1200;
  } catch {
    return 1200;
  }
}

export function useLocalGameStats(snapshot: GameSnapshot | null, playerId: string | undefined) {
  const [rating, setRating] = useState(readRating);
  const [record, setRecord] = useState<LocalGameStats>(readStats);
  const recordedGames = useRef(new Set<string>());

  useEffect(() => {
    if (!snapshot?.result || recordedGames.current.has(snapshot.gameId)) return;
    recordedGames.current.add(snapshot.gameId);

    const myColor = snapshot.whiteId === playerId ? 'white' : snapshot.blackId === playerId ? 'black' : null;
    const outcome = snapshot.result === '1/2-1/2' ? 'draw' : snapshot.result === '1-0' ? 'white' : 'black';
    const mine = myColor ? (outcome === 'draw' ? 'draw' : outcome === myColor ? 'win' : 'loss') : 'spectated';
    if (mine === 'spectated') return;

    const resultKey = mine === 'win' ? 'wins' : mine === 'loss' ? 'losses' : 'draws';
    const nextRecord: LocalGameStats = {
      ...record,
      [resultKey]: record[resultKey] + 1,
      games: [{
        id: snapshot.gameId,
        result: snapshot.result,
        mode: snapshot.mode,
        moves: snapshot.san.length,
        date: new Date().toISOString(),
      }, ...record.games].slice(0, 50),
    };
    const nextRating = Math.max(100, rating + (mine === 'win' ? 12 : mine === 'loss' ? -12 : 0));

    // eslint-disable-next-line react-hooks/set-state-in-effect -- completed-game results update local statistics.
    setRecord(nextRecord);
    setRating(nextRating);
    try {
      localStorage.setItem('f4t-chess-record', JSON.stringify(nextRecord));
      localStorage.setItem('f4t-chess-rating', String(nextRating));
    } catch {
      // Local statistics are best-effort and must never interrupt a game.
    }
  }, [snapshot, playerId, record, rating]);

  return { rating, record };
}
