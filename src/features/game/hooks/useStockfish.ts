import { useCallback, useEffect, useRef, useState } from 'react';
import { StockfishEngine } from '../../../chess/engine';
import type { GameSnapshot } from '../../../chess/validation';

interface UseStockfishOptions {
  onBestMove: (uci: string) => void;
}

export function useStockfish({ onBestMove }: UseStockfishOptions) {
  const engineRef = useRef<StockfishEngine | null>(null);
  const [engineStatus, setEngineStatus] = useState('Stockfish ready when requested');
  const [analysis, setAnalysis] = useState('Run analysis to evaluate the current position.');
  const [analysisBestMove, setAnalysisBestMove] = useState('');
  const [skillLevel, setSkillLevel] = useState(8);

  useEffect(() => () => {
    engineRef.current?.dispose();
    engineRef.current = null;
  }, []);

  const ensureEngine = useCallback(async () => {
    if (!engineRef.current) engineRef.current = new StockfishEngine();
    await engineRef.current.start();
    return engineRef.current;
  }, []);

  const playBestMove = useCallback(async (snapshot: GameSnapshot | null) => {
    if (!snapshot || snapshot.mode !== 'computer' || snapshot.result) return;

    try {
      setEngineStatus('Starting Stockfish…');
      const engine = await ensureEngine();
      setEngineStatus('Stockfish is analyzing…');
      let unsubscribe = () => {};
      unsubscribe = engine.onLine(line => {
        if (!line.bestMove) return;
        unsubscribe();
        onBestMove(line.bestMove);
        setEngineStatus('Stockfish played.');
      });
      engine.command(`setoption name Skill Level value ${skillLevel}`);
      engine.command(`position fen ${snapshot.fen}`);
      engine.command(`go depth ${Math.max(5, Math.round(7 + skillLevel * 0.9))}`);
    } catch (error) {
      setEngineStatus('Could not start Stockfish. Check browser worker/WASM loading.');
      console.error(error);
    }
  }, [ensureEngine, onBestMove, skillLevel]);

  const analyzePosition = useCallback(async (fen: string) => {
    try {
      setAnalysis('Starting Stockfish analysis…');
      setAnalysisBestMove('');
      engineRef.current?.stop();
      const engine = await ensureEngine();
      let stopListening = () => {};
      stopListening = engine.onLine(line => {
        if (line.info.startsWith('info') && line.info.includes(' score ')) {
          const score = line.info.match(/score (cp|mate) (-?\d+)/);
          if (score) {
            const value = score[1] === 'mate' ? `Mate in ${score[2]}` : `${(Number(score[2]) / 100).toFixed(2)} pawns`;
            setAnalysis(`Engine evaluation: ${value} · ${line.info.match(/depth (\d+)/)?.[1] || '?'} ply depth`);
          }
        }
        if (line.bestMove) {
          setAnalysisBestMove(line.bestMove);
          stopListening();
        }
      });
      engine.command(`position fen ${fen}`);
      engine.command('go depth 15');
    } catch {
      setAnalysis('Stockfish could not start. Check the deployed engine worker and WASM files.');
    }
  }, [ensureEngine]);

  return {
    engineStatus,
    analysis,
    analysisBestMove,
    skillLevel,
    setSkillLevel,
    playBestMove,
    analyzePosition,
  };
}
