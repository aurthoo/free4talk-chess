import { Chess } from 'chess.js';
import type { GameSnapshot } from '../../../chess/validation';
import TrainingPanel from '../../TrainingPanel';

export type FeatureTab = 'game' | 'analysis' | 'training' | 'stats';

interface LocalGameRecord {
  id: string;
  result: string;
  mode: string;
  moves: number;
  date: string;
}

interface FeatureTabsProps {
  activeTab: Exclude<FeatureTab, 'game'>;
  snapshot: GameSnapshot | null;
  analysis: string;
  analysisBestMove: string;
  skillLevel: number;
  onAnalyze: (fen: string) => void;
  onSkillLevelChange: (level: number) => void;
  recognizedOpening: string;
  rating: number;
  record: {
    wins: number;
    losses: number;
    draws: number;
    games: LocalGameRecord[];
  };
}

/** Presents the analysis, training and device-local progress feature tabs. */
export default function FeatureTabs({
  activeTab,
  snapshot,
  analysis,
  analysisBestMove,
  skillLevel,
  onAnalyze,
  onSkillLevelChange,
  recognizedOpening,
  rating,
  record,
}: FeatureTabsProps) {
  if (activeTab === 'analysis') {
    return (
      <section className="feature-panel">
        <span className="eyebrow">STOCKFISH LAB</span>
        <h2>Position analysis</h2>
        <p>Analyze the current board position with the local Stockfish engine.</p>
        <button className="primary-button" onClick={() => onAnalyze(snapshot?.fen || new Chess().fen())}>
          Analyze position
        </button>
        <div className="analysis-result">{analysis}</div>
        {analysisBestMove && <div className="analysis-result"><b>Best move (UCI):</b> {analysisBestMove}</div>}
        <label className="field-label">AI strength · {skillLevel}/20</label>
        <input
          type="range"
          min="0"
          max="20"
          value={skillLevel}
          onChange={event => onSkillLevelChange(Number(event.target.value))}
        />
        <p className="muted">The strength setting is used for new Stockfish turns. Analysis runs locally in your browser.</p>
      </section>
    );
  }

  if (activeTab === 'training') {
    return (
      <section className="feature-panel">
        <TrainingPanel />
        <div className="training-row">
          <b>Opening detected in current match</b>
          <span>{recognizedOpening}</span>
        </div>
      </section>
    );
  }

  return (
    <section className="feature-panel">
      <span className="eyebrow">YOUR PROGRESS</span>
      <h2>Chess statistics</h2>
      <div className="stats-grid">
        <div><b>{rating}</b><span>Local rating</span></div>
        <div><b>{record.wins}</b><span>Wins</span></div>
        <div><b>{record.losses}</b><span>Losses</span></div>
        <div><b>{record.draws}</b><span>Draws</span></div>
      </div>
      <h3>Recent games</h3>
      {record.games.length ? record.games.slice(0, 8).map(game => (
        <div className="training-row" key={game.id}>
          <b>{game.result}</b>
          <span>
            {game.mode === 'computer' ? 'vs Stockfish' : 'Room game'} · {game.moves} moves · {new Date(game.date).toLocaleDateString()}
          </span>
        </div>
      )) : <p className="muted">Completed games will be recorded on this device.</p>}
      <p className="muted">Statistics and rating are stored locally in this browser, not as a Free4Talk account ranking.</p>
    </section>
  );
}
