import type { GameMode, GameSnapshot, ChatEntry } from '../../../chess/validation';
import type { Participant } from '../../../free4talk/protocol';
import { getParticipantNameUrl } from '../../../free4talk/participantName';

type GameAction = 'RESIGN' | 'DRAW_OFFER' | 'DRAW_ACCEPT' | 'REMATCH';

interface GameHistoryItem {
  id: string;
  result: string;
  mode: string;
  moves: number;
  date: string;
}

interface GameStats {
  wins: number;
  losses: number;
  draws: number;
  games: GameHistoryItem[];
}

interface GameSidebarProps {
  snapshot: GameSnapshot | null;
  mode: GameMode;
  clockMinutes: number;
  isOwner: boolean;
  ready: boolean;
  meId: string | null;
  participants: Participant[];
  ownerAvailable: boolean;
  notice: string;
  drawOffer: boolean;
  drawOfferFrom: string | null;
  engineStatus: string;
  chat: ChatEntry[];
  chatDraft: string;
  rating: number;
  record: GameStats;
  recognizedOpening: string;
  onModeChange: (mode: GameMode) => void;
  onClockMinutesChange: (minutes: number) => void;
  onStartGame: (opponentId?: string) => void;
  onAction: (action: GameAction) => void;
  onUndo: () => void;
  onExportPgn: () => void;
  onCopyPgn: () => void;
  onChatDraftChange: (draft: string) => void;
  onSendChat: () => void;
}

export default function GameSidebar({
  snapshot,
  mode,
  clockMinutes,
  isOwner,
  ready,
  meId,
  participants,
  ownerAvailable,
  notice,
  drawOffer,
  drawOfferFrom,
  engineStatus,
  chat,
  chatDraft,
  rating,
  record,
  recognizedOpening,
  onModeChange,
  onClockMinutesChange,
  onStartGame,
  onAction,
  onUndo,
  onExportPgn,
  onCopyPgn,
  onChatDraftChange,
  onSendChat,
}: GameSidebarProps) {
  const roomGuests = participants.filter(participant => participant.role === 'GUEST');

  return (
    <aside className="side-panel">
      {!snapshot || snapshot.result ? (
        <section className="panel-card setup-card">
          <span className="eyebrow">NEW MATCH</span><h2>Start a game</h2>
          <div className="segmented">
            <button className={mode === 'room' ? 'selected' : ''} onClick={() => onModeChange('room')}>Room player</button>
            <button className={mode === 'computer' ? 'selected' : ''} onClick={() => onModeChange('computer')}>vs Computer</button>
          </div>
          <label className="field-label">Time control</label>
          <select value={clockMinutes} onChange={event => onClockMinutesChange(Number(event.target.value))}>
            <option value={1}>Bullet · 1 minute</option><option value={3}>Blitz · 3 minutes</option><option value={5}>Blitz · 5 minutes</option><option value={10}>Rapid · 10 minutes</option><option value={15}>Rapid · 15 minutes</option>
          </select>
          {mode === 'room' ? (
            <div className="participant-picker">
              <label className="field-label">Available app participants</label>
              {roomGuests.length ? roomGuests.map(participant => <button className="participant-option" key={participant.id} disabled={!isOwner || !ready} onClick={() => onStartGame(participant.id)}><span className="avatar small">♟</span><span>{participant.id === meId ? 'You' : 'Room participant'}</span><b>Challenge →</b></button>) : <p className="muted">Ask your opponent to open Free4Talk Chess. They will appear here after connecting.</p>}
              {!isOwner && <p className="muted">The OWNER starts room matches.</p>}
            </div>
          ) : <button className="primary-button" disabled={!isOwner || !ready} onClick={() => onStartGame()}>Start vs Stockfish <span>→</span></button>}
          {snapshot?.result && <button className="primary-button" disabled={!ready} onClick={() => onAction('REMATCH')}>{isOwner ? 'Start rematch' : 'Request rematch'} <span>→</span></button>}
          {!isOwner && <p className="muted">Only the session OWNER can start a match.</p>}
        </section>
      ) : (
        <section className="panel-card">
          <div className="panel-heading"><div><span className="eyebrow">MATCH CONTROLS</span><h2>Game actions</h2></div><span className="live-dot" /></div>
          {drawOffer && drawOfferFrom !== meId && <button className="primary-button accept-draw" onClick={() => onAction('DRAW_ACCEPT')}>Accept draw offer</button>}
          <div className="action-grid">
            <button onClick={() => onAction('DRAW_OFFER')}>Offer draw</button>
            <button onClick={() => onAction('RESIGN')}>Resign</button>
            <button onClick={onUndo} disabled={!isOwner || !snapshot.san.length}>Undo move</button>
          </div>
          {snapshot.mode === 'computer' && <div className="engine-card"><div className="engine-icon">♟</div><div><b>Stockfish engine</b><small>{engineStatus}</small></div></div>}
        </section>
      )}

      <section className="panel-card moves-card">
        <div className="panel-heading"><div><span className="eyebrow">GAME RECORD</span><h2>Move history</h2></div><span className="move-count">{snapshot?.san.length || 0} plies</span></div>
        {snapshot?.san.length ? <div className="move-list">{Array.from({ length: Math.ceil(snapshot.san.length / 2) }, (_, index) => <div className="move-row" key={index}><span>{index + 1}.</span><b>{snapshot.san[index * 2]}</b><b>{snapshot.san[index * 2 + 1] || '…'}</b></div>)}</div> : <p className="muted empty-moves">Moves will appear here once the game begins.</p>}
        {snapshot?.pgn && <div className="pgn-actions"><button className="text-button" onClick={onCopyPgn}>Copy PGN ↗</button><button className="text-button" onClick={onExportPgn}>Download PGN ↓</button></div>}
        {snapshot?.san.length ? <p className="muted tiny">Opening: {recognizedOpening}</p> : null}
      </section>

      <section className="panel-card room-card">
        <div className="panel-heading"><div><span className="eyebrow">FREE4TALK SESSION</span><h2>Players in app</h2></div><span className="move-count">{participants.length}</span></div>
        {participants.map(participant => <div className="room-player" key={participant.id}><iframe title="Participant name" src={getParticipantNameUrl(participant.id)} /><span className={participant.role === 'OWNER' ? 'role-owner' : ''}>{participant.role}</span></div>)}
        <p className="muted tiny">{ownerAvailable ? 'Session OWNER available.' : 'Session OWNER unavailable — waiting for the original OWNER. No automatic transfer.'}</p><p className="muted tiny">{notice}</p>
      </section>

      <section className="panel-card chat-card">
        <div className="panel-heading"><div><span className="eyebrow">ROOM CHAT</span><h2>Chess table</h2></div><span className="move-count">{chat.length}</span></div>
        <div className="chat-messages" aria-live="polite">
          {chat.length ? chat.slice(-30).map(item => <div className="chat-message" key={item.id}><b>{item.from === meId ? 'You' : item.from === participants.find(participant => participant.role === 'OWNER')?.id ? 'Host' : 'Player'}</b><span>{item.text}</span></div>) : <p className="muted">Say hello to the players in this app session.</p>}
        </div>
        <form className="chat-compose" onSubmit={event => { event.preventDefault(); onSendChat(); }}>
          <input value={chatDraft} onChange={event => onChatDraftChange(event.target.value)} maxLength={300} placeholder="Message the room…" disabled={!ready}/>
          <button type="submit" disabled={!ready || !chatDraft.trim()}>Send</button>
        </form>
        <p className="muted tiny">Messages use Free4Talk TCP and are visible to participants who have opened this app.</p>
      </section>

      <section className="panel-card stats-card">
        <div className="panel-heading"><div><span className="eyebrow">YOUR PROGRESS</span><h2>Chess statistics</h2></div></div>
        <div className="stats-grid"><div><b>{rating}</b><span>Local rating</span></div><div><b>{record.wins}</b><span>Wins</span></div><div><b>{record.losses}</b><span>Losses</span></div><div><b>{record.draws}</b><span>Draws</span></div></div>
        <h3>Recent games</h3>
        {record.games.length ? record.games.slice(0, 8).map(game => <div className="training-row" key={game.id}><b>{game.result}</b><span>{game.mode === 'computer' ? 'vs Stockfish' : 'Room game'} · {game.moves} moves · {new Date(game.date).toLocaleDateString()}</span></div>) : <p className="muted">Completed games will be recorded on this device.</p>}
        <p className="muted">Statistics and rating are stored locally in this browser, not as a Free4Talk account ranking.</p>
      </section>
    </aside>
  );
}
