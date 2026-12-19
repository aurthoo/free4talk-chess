import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Square, type Move } from 'chess.js';
import { Chessground } from '@lichess-org/chessground';
import type { Api } from '@lichess-org/chessground/api';
import type { Config } from '@lichess-org/chessground/config';
import { Free4TalkBridge, type Participant, type Role, type DisplayMode } from './free4talk/protocol';
import { StockfishEngine } from './chess/engine';

type GameMode = 'room' | 'computer';
type GameSnapshot = {
  version: 1;
  gameId: string;
  fen: string;
  pgn: string;
  san: string[];
  status: string;
  result: string | null;
  whiteId: string;
  blackId: string | 'STOCKFISH';
  mode: GameMode;
  initialSeconds: number;
  whiteMs: number;
  blackMs: number;
  turnStartedAt: number | null;
  paused: boolean;
  updatedAt: number;
};
type AppMessage =
  | { app: 'F4T_CHESS'; type: 'HELLO'; version: 1 }
  | { app: 'F4T_CHESS'; type: 'SYNC_REQUEST'; version: 1 }
  | { app: 'F4T_CHESS'; type: 'START'; snapshot: GameSnapshot }
  | { app: 'F4T_CHESS'; type: 'MOVE_REQUEST'; gameId: string; from: string; to: string; promotion?: string; requestId: string }
  | { app: 'F4T_CHESS'; type: 'ACTION'; gameId: string; action: 'RESIGN' | 'DRAW_OFFER' | 'DRAW_ACCEPT' | 'REMATCH' }
  | { app: 'F4T_CHESS'; type: 'STATE'; snapshot: GameSnapshot }
  | { app: 'F4T_CHESS'; type: 'NOTICE'; text: string };

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const isAppMessage = (value: any): value is AppMessage =>
  value && value.app === 'F4T_CHESS' && typeof value.type === 'string';

function makeSnapshot(mode: GameMode, whiteId: string, blackId: string | 'STOCKFISH', seconds: number): GameSnapshot {
  const chess = new Chess();
  return {
    version: 1, gameId: crypto.randomUUID(), fen: chess.fen(), pgn: '', san: [],
    status: 'White to move', result: null, whiteId, blackId, mode,
    initialSeconds: seconds, whiteMs: seconds * 1000, blackMs: seconds * 1000,
    turnStartedAt: Date.now(), paused: false, updatedAt: Date.now()
  };
}
function fmt(ms: number) {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
function participantName(id: string) {
  return `https://www.free4talk.com/external-app-client.html?type=name&id=${encodeURIComponent(id)}&fontSize=13px&fontWeight=600&color=%23e8edf5`;
}

export default function App() {
  const bridgeRef = useRef<Free4TalkBridge | null>(null);
  const boardElement = useRef<HTMLDivElement>(null);
  const boardApi = useRef<Api | null>(null);
  const engineRef = useRef<StockfishEngine | null>(null);
  const gameRef = useRef(new Chess());
  const snapshotRef = useRef<GameSnapshot | null>(null);
  const meRef = useRef<{ id: string; role: Role } | null>(null);
  const participantsRef = useRef<Participant[]>([]);
  const [me, setMe] = useState<{ id: string; role: Role } | null>(null);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [displayMode, setDisplayMode] = useState<DisplayMode>('NORMAL');
  const [ready, setReady] = useState(false);
  const [snapshot, setSnapshot] = useState<GameSnapshot | null>(null);
  const [notice, setNotice] = useState('Connecting to Free4Talk…');
  const [mode, setMode] = useState<GameMode>('room');
  const [clockMinutes, setClockMinutes] = useState(5);
  const [orientation, setOrientation] = useState<'white' | 'black'>('white');
  const [pendingPromotion, setPendingPromotion] = useState<{ from: string; to: string } | null>(null);
  const [engineStatus, setEngineStatus] = useState('Stockfish ready when requested');
  const [drawOffer, setDrawOffer] = useState(false);
  const drawOfferRef = useRef(false);
  const [tick, setTick] = useState(Date.now());
  const handlersRef = useRef<any>({});
  const startGameRef = useRef<(opponentId?: string) => void>(() => {});

  const isOwner = me?.role === 'OWNER';
  const roomGuests = participants.filter(p => p.role === 'GUEST');
  const opponent = snapshot ? (snapshot.whiteId === me?.id ? snapshot.blackId : snapshot.whiteId) : null;
  const isMyTurn = !!snapshot && !snapshot.result &&
    (snapshot.fen.split(' ')[1] === (snapshot.whiteId === me?.id ? 'w' : 'b')) &&
    (snapshot.mode === 'computer' || snapshot.whiteId === me?.id || snapshot.blackId === me?.id);

  const sendToOwner = useCallback((data: AppMessage) => {
    const owner = participantsRef.current.find(p => p.role === 'OWNER');
    if (owner && meRef.current?.id !== owner.id) bridgeRef.current?.send(owner.id, data, 'TCP');
  }, []);

  const broadcast = useCallback((data: AppMessage) => {
    const id = meRef.current?.id;
    const recipients = participantsRef.current.filter(p => p.id !== id).map(p => p.id);
    if (recipients.length) bridgeRef.current?.send(recipients, data, 'TCP');
  }, []);

  const installSnapshot = useCallback((next: GameSnapshot) => {
    if (!next || next.version !== 1 || typeof next.fen !== 'string') return;
    try {
      const chess = new Chess(next.fen);
      if (chess.fen() !== next.fen) return;
      gameRef.current = chess;
      snapshotRef.current = next;
      setSnapshot(next);
      setPendingPromotion(null);
      drawOfferRef.current = false;
      setDrawOffer(false);
      setNotice(next.result || next.status);
    } catch { /* Ignore malformed/untrusted remote state. */ }
  }, []);

  const publishState = useCallback((next: GameSnapshot) => {
    installSnapshot(next);
    broadcast({ app: 'F4T_CHESS', type: 'STATE', snapshot: next });
  }, [broadcast, installSnapshot]);

  const updateAfterMove = useCallback((move: Move) => {
    if (!isOwner || !snapshotRef.current) return;
    const current = snapshotRef.current;
    const chess = gameRef.current;
    const elapsed = current.turnStartedAt ? Math.max(0, Date.now() - current.turnStartedAt) : 0;
    const next: GameSnapshot = {
      ...current,
      whiteMs: move.color === 'w' ? Math.max(0, current.whiteMs - elapsed) : current.whiteMs,
      blackMs: move.color === 'b' ? Math.max(0, current.blackMs - elapsed) : current.blackMs,
      fen: chess.fen(), pgn: chess.pgn(), san: chess.history(),
      status: chess.isCheckmate() ? `Checkmate — ${chess.turn() === 'w' ? 'Black' : 'White'} wins` :
        chess.isStalemate() ? 'Draw — stalemate' : chess.isDraw() ? 'Draw' :
        chess.isCheck() ? `${chess.turn() === 'w' ? 'White' : 'Black'} in check` :
        `${chess.turn() === 'w' ? 'White' : 'Black'} to move`,
      result: chess.isCheckmate() ? (chess.turn() === 'w' ? '0-1' : '1-0') :
        chess.isDraw() ? '1/2-1/2' : null,
      turnStartedAt: Date.now(), updatedAt: Date.now()
    };
    publishState(next);
    setNotice(`${move.san} played`);
  }, [isOwner, publishState]);

  const legalDests = useMemo(() => {
    const chess = gameRef.current;
    const map = new Map<Square, Square[]>();
    chess.board().forEach((row, r) => row.forEach((piece, c) => {
      if (!piece) return;
      const square = `${'abcdefgh'[c]}${8-r}` as Square;
      const moves = chess.moves({ square, verbose: true }) as Move[];
      if (moves.length) map.set(square, moves.map(m => m.to));
    }));
    return map;
  }, [snapshot]);

  const commitMove = useCallback((from: string, to: string, promotion?: string) => {
    if (!snapshotRef.current || !isOwner) return;
    const chess = gameRef.current;
    try {
      const move = chess.move({ from, to, ...(promotion ? { promotion } : {}) });
      if (move) updateAfterMove(move);
    } catch { setNotice('That move is not legal.'); }
  }, [isOwner, updateAfterMove]);

  const requestMove = useCallback((from: string, to: string) => {
    if (!snapshotRef.current || snapshotRef.current.result) return;
    const chess = new Chess(snapshotRef.current.fen);
    const choices = (chess.moves({ square: from as Square, verbose: true }) as Move[]).filter(m => m.to === to);
    if (!choices.length) return;
    if (choices.some(m => m.promotion)) {
      setPendingPromotion({ from, to });
      return;
    }
    if (isOwner) commitMove(from, to);
    else sendToOwner({
      app: 'F4T_CHESS', type: 'MOVE_REQUEST', gameId: snapshotRef.current.gameId,
      from, to, requestId: crypto.randomUUID()
    });
  }, [commitMove, isOwner, sendToOwner]);

  const choosePromotion = (piece: string) => {
    if (!pendingPromotion || !snapshotRef.current) return;
    const { from, to } = pendingPromotion;
    setPendingPromotion(null);
    if (isOwner) commitMove(from, to, piece);
    else sendToOwner({
      app: 'F4T_CHESS', type: 'MOVE_REQUEST', gameId: snapshotRef.current.gameId,
      from, to, promotion: piece, requestId: crypto.randomUUID()
    });
  };

  const startGame = useCallback((opponentId?: string) => {
    if (!isOwner || !me) return;
    const blackId = mode === 'computer' ? 'STOCKFISH' : opponentId;
    if (!blackId) { setNotice('Ask another participant to open Free4Talk Chess first.'); return; }
    const next = makeSnapshot(mode, me.id, blackId, clockMinutes * 60);
    gameRef.current = new Chess();
    publishState(next);
    setNotice(mode === 'computer' ? 'Game started against Stockfish.' : 'Game started. You are White.');
  }, [isOwner, me, mode, clockMinutes, publishState]);
  startGameRef.current = startGame;
  handlersRef.current = { installSnapshot, publishState, updateAfterMove, broadcast };

  const sendAction = (action: 'RESIGN' | 'DRAW_OFFER' | 'DRAW_ACCEPT' | 'REMATCH') => {
    if (!snapshotRef.current) return;
    if (isOwner) {
      const s = snapshotRef.current;
      if (action === 'RESIGN') {
        const whiteResigns = s.whiteId === me?.id;
        publishState({ ...s, result: whiteResigns ? '0-1' : '1-0', status: whiteResigns ? 'White resigned — Black wins' : 'Black resigned — White wins', turnStartedAt: null });
      } else if (action === 'DRAW_OFFER') {
        handlersRef.current.broadcast({ app: 'F4T_CHESS', type: 'NOTICE', text: 'Your opponent offers a draw.' });
        setNotice('Draw offer sent.');
      } else if (action === 'DRAW_ACCEPT') {
        handlersRef.current.publishState({ ...s, result: '1/2-1/2', status: 'Draw agreed', turnStartedAt: null });
      } else if (action === 'REMATCH') startGame(s.mode === 'room' ? (s.blackId as string) : undefined);
    } else {
      if (action === 'DRAW_ACCEPT') sendToOwner({ app: 'F4T_CHESS', type: 'ACTION', gameId: snapshotRef.current.gameId, action });
      else sendToOwner({ app: 'F4T_CHESS', type: 'ACTION', gameId: snapshotRef.current.gameId, action });
    }
  };

  useEffect(() => {
    const bridge = new Free4TalkBridge();
    bridgeRef.current = bridge;
    const unsubscribe = bridge.subscribe(message => {
      if (message.cmd === 'ME' && message.data && typeof message.data.id === 'string') {
        const info = { id: message.data.id, role: message.data.role as Role };
        meRef.current = info; setMe(info);
      } else if (message.cmd === 'PARTICIPANT_LIST' && Array.isArray(message.data)) {
        const list = message.data.filter((p: any) => p && typeof p.id === 'string' && (p.role === 'OWNER' || p.role === 'GUEST')) as Participant[];
        participantsRef.current = list; setParticipants(list);
        if (meRef.current?.role === 'OWNER' && snapshotRef.current) {
          const ids = list.filter(p => p.id !== meRef.current?.id).map(p => p.id);
          if (ids.length) bridge.send(ids, { app: 'F4T_CHESS', type: 'STATE', snapshot: snapshotRef.current }, 'TCP');
        }
      } else if (message.cmd === 'DISPLAY_MODE') {
        const mode = message.data === 'MINIMIZED' ? 'MINIMIZED' : 'NORMAL';
        setDisplayMode(mode);
      } else if (message.cmd === 'READY') {
        setReady(true);
        setNotice('Connected to Free4Talk. Waiting for a game.');
        bridge.send(participantsRef.current.filter(p => p.id !== meRef.current?.id).map(p => p.id), { app: 'F4T_CHESS', type: 'HELLO', version: 1 }, 'TCP');
      } else if (message.cmd === 'MESSAGE' && isAppMessage(message.data)) {
        const data = message.data;
        const sender = String(message.from || '');
        if (!sender || sender === meRef.current?.id) return;
        if (data.type === 'HELLO' || data.type === 'SYNC_REQUEST') {
          if (meRef.current?.role === 'OWNER' && snapshotRef.current) bridge.send(sender, { app: 'F4T_CHESS', type: 'STATE', snapshot: snapshotRef.current }, 'TCP');
        } else if (data.type === 'START' || data.type === 'STATE') {
          // Only the current Free4Talk OWNER may publish authoritative state.
          if (participantsRef.current.find(p => p.id === sender)?.role === 'OWNER') handlersRef.current.installSnapshot(data.snapshot);
        } else if (data.type === 'MOVE_REQUEST' && meRef.current?.role === 'OWNER') {
          if (!snapshotRef.current || data.gameId !== snapshotRef.current.gameId) return;
          const s = snapshotRef.current;
          const expectedPlayer = gameRef.current.turn() === 'w' ? s.whiteId : s.blackId;
          if (sender !== expectedPlayer || expectedPlayer === 'STOCKFISH') return;
          const before = gameRef.current.history().length;
          try {
            const move = gameRef.current.move({ from: data.from, to: data.to, ...(data.promotion ? { promotion: data.promotion } : {}) });
            if (move && gameRef.current.history().length === before + 1) handlersRef.current.updateAfterMove(move);
          } catch { /* Invalid guest moves are rejected silently. */ }
        } else if (data.type === 'ACTION' && meRef.current?.role === 'OWNER' && snapshotRef.current && data.gameId === snapshotRef.current.gameId) {
          const s = snapshotRef.current;
          const expectedPlayer = gameRef.current.turn() === 'w' ? s.whiteId : s.blackId;
          if (sender !== s.whiteId && sender !== s.blackId) return;
          if (data.action === 'RESIGN') {
            handlersRef.current.publishState({ ...s, result: sender === s.whiteId ? '0-1' : '1-0', status: sender === s.whiteId ? 'White resigned — Black wins' : 'Black resigned — White wins', turnStartedAt: null });
          } else if (data.action === 'DRAW_OFFER') {
            drawOfferRef.current = true; setDrawOffer(true);
            handlersRef.current.broadcast({ app: 'F4T_CHESS', type: 'NOTICE', text: 'Your opponent offers a draw.' });
          } else if (data.action === 'DRAW_ACCEPT' && drawOfferRef.current) {
            handlersRef.current.publishState({ ...s, result: '1/2-1/2', status: 'Draw agreed', turnStartedAt: null });
          } else if (data.action === 'REMATCH') startGameRef.current(s.mode === 'room' ? s.blackId as string : undefined);
        } else if (data.type === 'NOTICE') { drawOfferRef.current = true; setDrawOffer(true); setNotice(data.text); }
      }
    });
    bridge.ready();
    return () => { unsubscribe(); bridge.destroy(); };
  }, []);

  useEffect(() => {
    if (!boardElement.current) return;
    const localColor = snapshot && me && snapshot.whiteId === me.id ? 'white' : snapshot && me && snapshot.blackId === me.id ? 'black' : undefined;
    const sideToMove = gameRef.current.turn() === 'w' ? 'white' : 'black';
    const canMove = !!snapshot && !!localColor && localColor === sideToMove && !snapshot.result;
    const config: Config = {
      fen: snapshot?.fen || START_FEN,
      orientation,
      coordinates: true,
      animation: { enabled: true, duration: 180 },
      movable: {
        free: false,
        color: canMove ? localColor : undefined,
        dests: legalDests,
        showDests: true
      },
      events: { move: (from, to) => requestMove(from, to) }
    };
    if (!boardApi.current) boardApi.current = Chessground(boardElement.current, config);
    else boardApi.current.set(config);
    return () => { /* Keep board instance mounted between state updates. */ };
  }, [snapshot, orientation, isOwner, me, legalDests, requestMove]);

  useEffect(() => {
    const timer = window.setInterval(() => setTick(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!snapshot || snapshot.result || snapshot.paused || !isOwner || !snapshot.turnStartedAt) return;
    const elapsed = Math.max(0, tick - snapshot.turnStartedAt);
    const whiteTurn = gameRef.current.turn() === 'w';
    const remaining = (whiteTurn ? snapshot.whiteMs : snapshot.blackMs) - elapsed;
    if (remaining <= 0) {
      const next = { ...snapshot, result: whiteTurn ? '0-1' : '1-0', status: whiteTurn ? 'White flagged — Black wins' : 'Black flagged — White wins', turnStartedAt: null, updatedAt: Date.now() };
      publishState(next);
    }
  }, [tick, snapshot, isOwner, publishState]);

  const displayedWhite = snapshot ? Math.max(0, snapshot.whiteMs - (gameRef.current.turn() === 'w' && snapshot.turnStartedAt ? tick - snapshot.turnStartedAt : 0)) : clockMinutes * 60000;
  const displayedBlack = snapshot ? Math.max(0, snapshot.blackMs - (gameRef.current.turn() === 'b' && snapshot.turnStartedAt ? tick - snapshot.turnStartedAt : 0)) : clockMinutes * 60000;

  const startEngine = async () => {
    if (!snapshot || !isOwner || snapshot.mode !== 'computer') return;
    try {
      setEngineStatus('Starting Stockfish…');
      if (!engineRef.current) engineRef.current = new StockfishEngine();
      await engineRef.current.start();
      setEngineStatus('Stockfish is analyzing…');
      let unsubscribe = () => {};
      unsubscribe = engineRef.current.onLine(line => {
        if (line.bestMove && snapshotRef.current?.gameId === snapshot.gameId) {
          unsubscribe();
          const uci = line.bestMove;
          commitMove(uci.slice(0, 2), uci.slice(2, 4), uci[4]);
          setEngineStatus('Stockfish played.');
        }
      });
      engineRef.current.command(`position fen ${snapshot.fen}`);
      engineRef.current.command('go depth 12');
    } catch (error) {
      setEngineStatus('Could not start Stockfish. Check browser worker/WASM loading.');
      console.error(error);
    }
  };

  useEffect(() => {
    if (!snapshot || snapshot.mode !== 'computer' || !isOwner || snapshot.result) return;
    if (gameRef.current.turn() === 'b' && snapshot.blackId === 'STOCKFISH') {
      const timer = window.setTimeout(() => { void startEngine(); }, 350);
      return () => window.clearTimeout(timer);
    }
  }, [snapshot, isOwner]);

  const undo = () => {
    if (!isOwner || !snapshot || snapshot.result) return;
    gameRef.current.undo();
    const chess = gameRef.current;
    publishState({
      ...snapshot, fen: chess.fen(), pgn: chess.pgn(), san: chess.history(),
      status: `${chess.turn() === 'w' ? 'White' : 'Black'} to move`,
      turnStartedAt: Date.now(), updatedAt: Date.now()
    });
  };

  const currentPlayerName = (id: string) => id === 'STOCKFISH' ? 'Stockfish' : id === me?.id ? 'You' : 'Room player';
  const whiteName = snapshot ? currentPlayerName(snapshot.whiteId) : 'White';
  const blackName = snapshot ? currentPlayerName(snapshot.blackId) : 'Black';

  return (
    <main className={`app-shell ${displayMode === 'MINIMIZED' ? 'is-minimized' : ''}`}>
      <header className="topbar">
        <div className="brand"><div className="brand-mark">♞</div><div><strong>Free4Talk Chess</strong><span>Play together. Speak together.</span></div></div>
        <div className="connection"><i className={ready ? 'online' : ''} />{ready ? 'Room connected' : 'Connecting'}</div>
      </header>

      {displayMode === 'MINIMIZED' ? (
        <section className="mini-state"><div className="mini-knight">♞</div><div><b>Free4Talk Chess</b><p>{snapshot?.status || 'Open the app to start a game'}</p></div></section>
      ) : (
        <div className="layout">
          <section className="play-area">
            <div className="game-toolbar">
              <div><span className="eyebrow">ROOM GAME</span><h1>Chess Arena</h1></div>
              <span className={`status-pill ${snapshot?.result ? 'finished' : ''}`}><i />{snapshot?.result ? 'Game finished' : snapshot ? 'Live game' : 'Waiting room'}</span>
            </div>

            <div className="board-column">
              <div className="player-strip">
                <div className="player-ident"><div className="avatar">♟</div><div><strong>{blackName}</strong><small>{snapshot?.blackId === 'STOCKFISH' ? 'Computer opponent' : 'Black'}</small></div></div>
                <div className={`clock ${snapshot && gameRef.current.turn() === 'b' && !snapshot.result ? 'active' : ''}`}>{fmt(displayedBlack)}</div>
              </div>
              <div className="board-frame"><div className="board" ref={boardElement} /></div>
              <div className="player-strip">
                <div className="player-ident"><div className="avatar white-avatar">♙</div><div><strong>{whiteName}</strong><small>White</small></div></div>
                <div className={`clock ${snapshot && gameRef.current.turn() === 'w' && !snapshot.result ? 'active' : ''}`}>{fmt(displayedWhite)}</div>
              </div>
            </div>
            <div className="below-board">
              <span className="turn-label">{snapshot?.status || notice}</span>
              <button className="subtle-button" onClick={() => setOrientation(o => o === 'white' ? 'black' : 'white')}>⇅ Flip board</button>
            </div>
          </section>

          <aside className="side-panel">
            {!snapshot || snapshot.result ? (
              <section className="panel-card setup-card">
                <span className="eyebrow">NEW MATCH</span><h2>Start a game</h2>
                <div className="segmented">
                  <button className={mode === 'room' ? 'selected' : ''} onClick={() => setMode('room')}>Room player</button>
                  <button className={mode === 'computer' ? 'selected' : ''} onClick={() => setMode('computer')}>vs Computer</button>
                </div>
                <label className="field-label">Time control</label>
                <select value={clockMinutes} onChange={e => setClockMinutes(Number(e.target.value))}>
                  <option value={1}>Bullet · 1 minute</option><option value={3}>Blitz · 3 minutes</option><option value={5}>Blitz · 5 minutes</option><option value={10}>Rapid · 10 minutes</option><option value={15}>Rapid · 15 minutes</option>
                </select>
                {mode === 'room' ? (
                  <div className="participant-picker">
                    <label className="field-label">Available app participants</label>
                    {roomGuests.length ? roomGuests.map(p => <button className="participant-option" key={p.id} disabled={!isOwner} onClick={() => startGame(p.id)}><span className="avatar small">♟</span><span>Guest participant</span><b>Play →</b></button>) : <p className="muted">Ask your opponent to open Free4Talk Chess. They will appear here after connecting.</p>}
                    {!isOwner && <p className="muted">The OWNER starts room matches.</p>}
                  </div>
                ) : <button className="primary-button" disabled={!isOwner} onClick={() => startGame()}>Start vs Stockfish <span>→</span></button>}
                {!isOwner && <p className="muted">Only the session OWNER can start a match.</p>}
              </section>
            ) : (
              <section className="panel-card">
                <div className="panel-heading"><div><span className="eyebrow">MATCH CONTROLS</span><h2>Game actions</h2></div><span className="live-dot" /></div>
                {drawOffer && <button className="primary-button accept-draw" onClick={() => sendAction('DRAW_ACCEPT')}>Accept draw offer</button>}
                <div className="action-grid">
                  <button onClick={() => sendAction('DRAW_OFFER')}>Offer draw</button>
                  <button onClick={() => sendAction('RESIGN')}>Resign</button>
                  <button onClick={undo} disabled={!isOwner || !snapshot.san.length}>Undo move</button>
                  <button onClick={() => sendAction('REMATCH')} disabled={!isOwner}>Rematch</button>
                </div>
                {snapshot.mode === 'computer' && <div className="engine-card"><div className="engine-icon">♟</div><div><b>Stockfish engine</b><small>{engineStatus}</small></div></div>}
              </section>
            )}

            <section className="panel-card moves-card">
              <div className="panel-heading"><div><span className="eyebrow">GAME RECORD</span><h2>Move history</h2></div><span className="move-count">{snapshot?.san.length || 0} plies</span></div>
              {snapshot?.san.length ? <div className="move-list">{Array.from({ length: Math.ceil(snapshot.san.length / 2) }, (_, i) => <div className="move-row" key={i}><span>{i + 1}.</span><b>{snapshot.san[i * 2]}</b><b>{snapshot.san[i * 2 + 1] || '…'}</b></div>)}</div> : <p className="muted empty-moves">Moves will appear here once the game begins.</p>}
              {snapshot?.pgn && <button className="text-button" onClick={() => navigator.clipboard.writeText(snapshot.pgn)}>Copy PGN ↗</button>}
            </section>

            <section className="panel-card room-card">
              <div className="panel-heading"><div><span className="eyebrow">FREE4TALK SESSION</span><h2>Players in app</h2></div><span className="move-count">{participants.length}</span></div>
              {participants.map(p => <div className="room-player" key={p.id}><iframe title="Participant name" src={participantName(p.id)} /><span className={p.role === 'OWNER' ? 'role-owner' : ''}>{p.role}</span></div>)}
              <p className="muted tiny">{notice}</p>
            </section>
          </aside>
        </div>
      )}

      {pendingPromotion && <div className="modal-backdrop"><div className="promotion-modal"><h3>Promote pawn</h3><p>Choose a piece for your pawn.</p><div className="promotion-options">{['q','r','b','n'].map((p, i) => <button key={p} onClick={() => choosePromotion(p)}>{['♛','♜','♝','♞'][i]}<small>{['Queen','Rook','Bishop','Knight'][i]}</small></button>)}</div></div></div>}
      <footer>Free4Talk Chess <span>·</span> Free community app</footer>
    </main>
  );
}
