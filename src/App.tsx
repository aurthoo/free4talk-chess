import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Square, type Move } from 'chess.js';
import { Chessground } from '@lichess-org/chessground';
import type { Api } from '@lichess-org/chessground/api';
import type { Config } from '@lichess-org/chessground/config';
import { Free4TalkBridge, type Participant, type Role, type DisplayMode } from './free4talk/protocol';
import { StockfishEngine } from './chess/engine';
import { authorizeGameAction, authorizeMoveRequest } from './chess/authority';
import { acceptDraw, canRequestRematch, offerDraw, resignGame } from './chess/transitions';
import { decideIncomingSnapshot, getAssignedPlayerColor, isSessionOwnerAvailable, MAX_CHAT_HISTORY, mergeChatEntries } from './free4talk/session';
import TrainingPanel from './features/TrainingPanel';
import { isAppMessage, isGameSnapshot, type AppMessage, type ChatEntry, type GameSnapshot, type GameMode } from './chess/validation';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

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
function playMoveSound(enabled: boolean, kind: 'move' | 'capture' | 'check' = 'move') {
  if (!enabled) return;
  try {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    const context = new AudioContextClass();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = kind === 'capture' ? 520 : kind === 'check' ? 660 : 420;
    gain.gain.setValueAtTime(0.0001, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.07, context.currentTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.12);
    oscillator.connect(gain); gain.connect(context.destination);
    oscillator.start(); oscillator.stop(context.currentTime + 0.13);
    oscillator.onended = () => void context.close();
  } catch { /* Audio is an optional enhancement. */ }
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
  const [orientationOverride, setOrientationOverride] = useState<'white' | 'black' | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{ from: string; to: string } | null>(null);
  const [engineStatus, setEngineStatus] = useState('Stockfish ready when requested');
  const [drawOffer, setDrawOffer] = useState(false);
  const [drawOfferFrom, setDrawOfferFrom] = useState<string | null>(null);
  const drawOfferRef = useRef(false);
  const drawOfferFromRef = useRef<string | null>(null);
  const processedActions = useRef(new Set<string>());
  const [tick, setTick] = useState(() => Date.now());
  const [boardTheme, setBoardTheme] = useState<'classic' | 'blue' | 'mono'>('classic');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [chat, setChat] = useState<ChatEntry[]>([]);
  const chatRef = useRef<ChatEntry[]>([]);
  const [chatDraft, setChatDraft] = useState('');
  const [activeTab, setActiveTab] = useState<'game' | 'analysis' | 'training' | 'stats'>('game');
  const [analysis, setAnalysis] = useState('Run analysis to evaluate the current position.');
  const [analysisBestMove, setAnalysisBestMove] = useState('');
  const [skillLevel, setSkillLevel] = useState(8);
  const [rating, setRating] = useState(() => Number(localStorage.getItem('f4t-chess-rating') || 1200));
  const [record, setRecord] = useState(() => { try { return JSON.parse(localStorage.getItem('f4t-chess-record') || '{"wins":0,"losses":0,"draws":0,"games":[]}'); } catch { return { wins: 0, losses: 0, draws: 0, games: [] as any[] }; } });
  const processedRequests = useRef(new Set<string>());
  const recordedGames = useRef(new Set<string>());
  const handlersRef = useRef<any>({});
  const startGameRef = useRef<(opponentId?: string) => void>(() => {});

  const isOwner = me?.role === 'OWNER';
  const ownerAvailable = isSessionOwnerAvailable(me?.role || null, participants);
  const roomGuests = participants.filter(p => p.role === 'GUEST');
  const localColor = snapshot && me
    ? getAssignedPlayerColor(snapshot.whiteId, snapshot.blackId, me.id)
    : null;
  const orientation = orientationOverride || localColor || 'white';
  const sendToOwner = useCallback((data: AppMessage) => {
    const owner = participantsRef.current.find(p => p.role === 'OWNER');
    if (owner && meRef.current?.id !== owner.id) bridgeRef.current?.send(owner.id, data, 'TCP');
    else if (!owner) setNotice('The session OWNER is unavailable. Waiting for the OWNER to return; no replacement will be elected.');
  }, []);

  const broadcast = useCallback((data: AppMessage) => {
    const id = meRef.current?.id;
    const recipients = participantsRef.current.filter(p => p.id !== id).map(p => p.id);
    if (recipients.length) bridgeRef.current?.send(recipients, data, 'TCP');
  }, []);

  const installSnapshot = useCallback((next: GameSnapshot) => {
    if (!isGameSnapshot(next)) return;
    if (snapshotRef.current && next.gameId === snapshotRef.current.gameId && (next.revision || 0) <= (snapshotRef.current.revision || 0)) return;
    try {
      const chess = new Chess(next.fen);
      if (chess.fen() !== next.fen) return;
      gameRef.current = chess;
      snapshotRef.current = next;
      setSnapshot(next);
      setPendingPromotion(null);
      drawOfferRef.current = false;
      drawOfferFromRef.current = null;
      setDrawOffer(false);
      setDrawOfferFrom(null);
      setNotice(next.result || next.status);
    } catch { /* Ignore malformed/untrusted remote state. */ }
  }, []);

  const publishState = useCallback((next: GameSnapshot) => {
    const currentRevision = snapshotRef.current?.revision || 0;
    const authoritative = { ...next, revision: Math.max(next.revision || 0, currentRevision + 1) };
    installSnapshot(authoritative);
    broadcast({ app: 'F4T_CHESS', type: 'STATE', snapshot: authoritative });
  }, [broadcast, installSnapshot]);

  const updateAfterMove = useCallback((move: Move) => {
    if (!isOwner || !snapshotRef.current) return;
    const current = snapshotRef.current;
    const chess = gameRef.current;
    const elapsed = current.turnStartedAt ? Math.max(0, Date.now() - current.turnStartedAt) : 0;
    const activeRemaining = move.color === 'w' ? current.whiteMs : current.blackMs;
    if (elapsed >= activeRemaining) {
      chess.undo();
      const winner = move.color === 'w' ? 'Black' : 'White';
      publishState({ ...current, fen: chess.fen(), pgn: chess.pgn(), san: chess.history(),
        whiteMs: move.color === 'w' ? 0 : current.whiteMs,
        blackMs: move.color === 'b' ? 0 : current.blackMs,
        result: move.color === 'w' ? '0-1' : '1-0', status: `${move.color === 'w' ? 'White' : 'Black'} flagged — ${winner} wins`,
        turnStartedAt: null, updatedAt: Date.now() });
      return;
    }
    const next: GameSnapshot = {
      ...current, revision: (current.revision || 0) + 1,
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
    playMoveSound(soundEnabled && displayMode !== 'MINIMIZED', move.captured ? 'capture' : chess.isCheck() ? 'check' : 'move');
    setNotice(`${move.san} played`);
  }, [isOwner, publishState, soundEnabled, displayMode]);

  const legalDests = useMemo(() => {
    const chess = new Chess(snapshot?.fen || START_FEN);
    const map = new Map<Square, Square[]>();
    chess.board().forEach((row, r) => row.forEach((piece, c) => {
      if (!piece) return;
      const square = `${'abcdefgh'[c]}${8-r}` as Square;
      const moves = chess.moves({ square, verbose: true }) as Move[];
      if (moves.length) map.set(square, moves.map(m => m.to));
    }));
    return map;
  }, [snapshot?.fen]);

  const commitMove = useCallback((from: string, to: string, promotion?: string) => {
    if (!snapshotRef.current || !isOwner) return;
    const chess = gameRef.current;
    try {
      const move = chess.move({ from, to, ...(promotion ? { promotion } : {}) });
      if (move) updateAfterMove(move);
    } catch { setNotice('That move is not legal.'); }
  }, [isOwner, updateAfterMove]);

  const requestMove = useCallback((from: string, to: string) => {
    if (!ready || !ownerAvailable) { setNotice('The session OWNER is unavailable. Your move has not been sent.'); return; }
    if (!snapshotRef.current || snapshotRef.current.result) return;
    const chess = new Chess(snapshotRef.current.fen);
    const turnColor = chess.turn() === 'w' ? 'white' : 'black';
    if (!localColor || localColor !== turnColor) {
      setNotice(`It is ${turnColor === 'white' ? 'White' : 'Black'}'s turn. You are ${localColor || 'spectating'}.`);
      return;
    }
    const choices = (chess.moves({ square: from as Square, verbose: true }) as Move[]).filter(m => m.to === to);
    if (!choices.length) { setNotice('That move is not legal in the current position.'); return; }
    if (choices.some(m => m.promotion)) {
      setPendingPromotion({ from, to });
      return;
    }
    if (isOwner) commitMove(from, to);
    else sendToOwner({
      app: 'F4T_CHESS', type: 'MOVE_REQUEST', gameId: snapshotRef.current.gameId, revision: snapshotRef.current.revision || 0,
      from, to, requestId: crypto.randomUUID()
    });
  }, [commitMove, isOwner, sendToOwner, ready, ownerAvailable, localColor]);

  const choosePromotion = (piece: string) => {
    if (!ready || !ownerAvailable) { setPendingPromotion(null); setNotice('The session OWNER is unavailable. Your move has not been sent.'); return; }
    if (!pendingPromotion || !snapshotRef.current) return;
    const { from, to } = pendingPromotion;
    setPendingPromotion(null);
    if (isOwner) commitMove(from, to, piece);
    else sendToOwner({
      app: 'F4T_CHESS', type: 'MOVE_REQUEST', gameId: snapshotRef.current.gameId, revision: snapshotRef.current.revision || 0,
      from, to, promotion: piece, requestId: crypto.randomUUID()
    });
  };

  const startGame = useCallback((opponentId?: string) => {
    if (!ready || !isOwner || !me) return;
    const blackId = mode === 'computer' ? 'STOCKFISH' : opponentId;
    if (!blackId) { setNotice('Ask another participant to open Free4Talk Chess first.'); return; }
    if (mode === 'room' && !participantsRef.current.some(p => p.id === blackId && p.role === 'GUEST')) { setNotice('That opponent is no longer available. Choose someone currently in the app.'); return; }
    const next = makeSnapshot(mode, me.id, blackId, clockMinutes * 60);
    gameRef.current = new Chess();
    publishState(next);
    setNotice(mode === 'computer' ? 'Game started against Stockfish.' : 'Game started. You are White.');
  }, [ready, isOwner, me, mode, clockMinutes, publishState]);
  useEffect(() => {
    startGameRef.current = startGame;
    handlersRef.current = { installSnapshot, publishState, updateAfterMove, broadcast };
  }, [startGame, installSnapshot, publishState, updateAfterMove, broadcast]);

  const exportPgn = () => {
    const pgn = snapshotRef.current?.pgn;
    if (!pgn) return;
    const blob = new Blob([pgn + '\n'], { type: 'application/x-chess-pgn;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url; anchor.download = `free4talk-chess-${snapshotRef.current?.gameId || 'game'}.pgn`;
    document.body.appendChild(anchor); anchor.click(); anchor.remove(); URL.revokeObjectURL(url);
  };

  const sendChat = () => {
    const text = chatDraft.trim().slice(0, 300);
    if (!text || !me || !ready) return;
    const messageId = crypto.randomUUID();
    const entry: ChatEntry = { id: messageId, from: me.id, text, at: Date.now() };
    chatRef.current = mergeChatEntries(chatRef.current, [entry]);
    setChat(chatRef.current);
    broadcast({ app: 'F4T_CHESS', type: 'CHAT', text, messageId, at: entry.at });
    setChatDraft('');
  };

  const sendAction = (action: 'RESIGN' | 'DRAW_OFFER' | 'DRAW_ACCEPT' | 'REMATCH') => {
    if (!snapshotRef.current) return;
    if (!ready || !ownerAvailable) { setNotice('The session OWNER is unavailable. This action has not been sent.'); return; }
    if (isOwner) {
      const s = snapshotRef.current;
      if (action === 'RESIGN') {
        const next = resignGame(s, me?.id || '', Date.now());
        if (next) publishState(next);
      } else if (action === 'DRAW_OFFER') {
        const offerer = offerDraw(s, me?.id || '', drawOfferFromRef.current);
        if (!offerer) return;
        drawOfferRef.current = true; drawOfferFromRef.current = offerer; setDrawOffer(true); setDrawOfferFrom(offerer);
        handlersRef.current.broadcast({ app: 'F4T_CHESS', type: 'NOTICE', gameId: s.gameId, revision: s.revision || 0, text: 'Your opponent offers a draw.', offerer });
        setNotice('Draw offer sent.');
      } else if (action === 'DRAW_ACCEPT') {
        const next = acceptDraw(s, me?.id || '', drawOfferFromRef.current, Date.now());
        if (next) handlersRef.current.publishState(next);
      } else if (action === 'REMATCH' && canRequestRematch(s, me?.id || '')) {
        startGame(s.mode === 'room' ? (s.blackId as string) : undefined);
      }
    } else {
      sendToOwner({
        app: 'F4T_CHESS', type: 'ACTION', gameId: snapshotRef.current.gameId,
        revision: snapshotRef.current.revision || 0, requestId: crypto.randomUUID(), action
      });
    }
  };

  useEffect(() => {
    const bridge = new Free4TalkBridge();
    bridgeRef.current = bridge;
    const unsubscribe = bridge.subscribe(message => {
      if (message.cmd === 'ME' && message.data && typeof message.data.id === 'string' && (message.data.role === 'OWNER' || message.data.role === 'GUEST')) {
        const info = { id: message.data.id, role: message.data.role as Role };
        meRef.current = info; setMe(info);
      } else if (message.cmd === 'PARTICIPANT_LIST' && Array.isArray(message.data)) {
        const list = message.data.filter((p: any) => p && typeof p.id === 'string' && (p.role === 'OWNER' || p.role === 'GUEST')) as Participant[];
        participantsRef.current = list; setParticipants(list);
        if (meRef.current?.role === 'OWNER') {
          const ids = list.filter(p => p.id !== meRef.current?.id).map(p => p.id);
          if (ids.length && snapshotRef.current) bridge.send(ids, { app: 'F4T_CHESS', type: 'STATE', snapshot: snapshotRef.current }, 'TCP');
          if (ids.length) bridge.send(ids, { app: 'F4T_CHESS', type: 'CHAT_HISTORY', entries: chatRef.current.slice(-MAX_CHAT_HISTORY) }, 'TCP');
        } else if (meRef.current?.role === 'GUEST') {
          const owner = list.find(p => p.role === 'OWNER');
          if (owner) bridge.send(owner.id, { app: 'F4T_CHESS', type: 'SYNC_REQUEST', version: 1 }, 'TCP');
          else setNotice('The session OWNER is unavailable. Waiting for the OWNER to return; no replacement will be elected.');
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
          if (meRef.current?.role === 'OWNER') {
            if (snapshotRef.current) bridge.send(sender, { app: 'F4T_CHESS', type: 'STATE', snapshot: snapshotRef.current }, 'TCP');
            bridge.send(sender, { app: 'F4T_CHESS', type: 'CHAT_HISTORY', entries: chatRef.current.slice(-MAX_CHAT_HISTORY) }, 'TCP');
          }
        } else if (data.type === 'START' || data.type === 'STATE') {
          // Only the current Free4Talk OWNER may publish authoritative state.
          if (participantsRef.current.find(p => p.id === sender)?.role === 'OWNER') {
            const current = snapshotRef.current;
            const decision = decideIncomingSnapshot({
              senderIsOwner: true,
              current,
              incoming: data.snapshot,
            });
            if (decision.accepted) handlersRef.current.installSnapshot(data.snapshot);
          }
        } else if (data.type === 'MOVE_REQUEST' && meRef.current?.role === 'OWNER') {
          if (!snapshotRef.current) return;
          const s = snapshotRef.current;
          const expectedPlayer = gameRef.current.turn() === 'w' ? s.whiteId : s.blackId;
          const decision = authorizeMoveRequest({
            request: data,
            senderId: sender,
            expectedPlayerId: expectedPlayer,
            gameId: s.gameId,
            revision: s.revision || 0,
            gameFinished: !!s.result,
            processedRequestIds: processedRequests.current
          });
          if (!decision.accepted) {
            bridge.send(sender, { app: 'F4T_CHESS', type: 'REJECT', gameId: s.gameId,
              requestId: data.requestId, reason: decision.reason, revision: s.revision || 0 }, 'TCP');
            return;
          }
          const before = gameRef.current.history().length;
          try {
            const move = gameRef.current.move({ from: data.from, to: data.to, ...(data.promotion ? { promotion: data.promotion } : {}) });
            if (move && gameRef.current.history().length === before + 1) handlersRef.current.updateAfterMove(move);
            else bridge.send(sender, { app: 'F4T_CHESS', type: 'REJECT', gameId: s.gameId,
              requestId: data.requestId, reason: 'illegal-move', revision: s.revision || 0 }, 'TCP');
          } catch {
            bridge.send(sender, { app: 'F4T_CHESS', type: 'REJECT', gameId: s.gameId,
              requestId: data.requestId, reason: 'illegal-move', revision: s.revision || 0 }, 'TCP');
          }
        } else if (data.type === 'ACTION' && meRef.current?.role === 'OWNER' && snapshotRef.current) {
          const s = snapshotRef.current;
          const decision = authorizeGameAction({
            request: data, senderId: sender, whiteId: s.whiteId, blackId: s.blackId,
            gameId: s.gameId, revision: s.revision || 0, gameFinished: !!s.result,
            drawOfferFrom: drawOfferFromRef.current, processedRequestIds: processedActions.current
          });
          if (!decision.accepted) {
            bridge.send(sender, { app: 'F4T_CHESS', type: 'REJECT', gameId: s.gameId,
              requestId: data.requestId, reason: decision.reason, revision: s.revision || 0 }, 'TCP');
            return;
          }
          if (data.action === 'RESIGN') {
            const next = resignGame(s, sender, Date.now());
            if (next) handlersRef.current.publishState(next);
          } else if (data.action === 'DRAW_OFFER') {
            const offerer = offerDraw(s, sender, drawOfferFromRef.current);
            if (!offerer) return;
            drawOfferRef.current = true; drawOfferFromRef.current = offerer; setDrawOffer(true); setDrawOfferFrom(offerer);
            handlersRef.current.broadcast({ app: 'F4T_CHESS', type: 'NOTICE', gameId: s.gameId, revision: s.revision || 0, text: 'Your opponent offers a draw.', offerer });
          } else if (data.action === 'DRAW_ACCEPT') {
            const next = acceptDraw(s, sender, drawOfferFromRef.current, Date.now());
            if (next) handlersRef.current.publishState(next);
          } else if (data.action === 'REMATCH' && canRequestRematch(s, sender)) {
            startGameRef.current(s.mode === 'room' ? s.blackId as string : undefined);
          }
        } else if (data.type === 'REJECT') {
          const current = snapshotRef.current;
          if (participantsRef.current.find(p => p.id === sender)?.role !== 'OWNER' || !current || data.gameId !== current.gameId) return;
          setNotice(`Request rejected: ${data.reason.replaceAll('-', ' ')}. Please sync and try again.`);
        } else if (data.type === 'NOTICE') {
          const current = snapshotRef.current;
          const senderRole = participantsRef.current.find(p => p.id === sender)?.role;
          const validOfferer = !!current && (data.offerer === current.whiteId || data.offerer === current.blackId);
          if (senderRole !== 'OWNER' || !current || data.gameId !== current.gameId ||
              data.revision !== (current.revision || 0) || !validOfferer) return;
          drawOfferRef.current = true; drawOfferFromRef.current = data.offerer;
          setDrawOffer(true); setDrawOfferFrom(data.offerer); setNotice(data.text);
        }
        else if (data.type === 'CHAT') {
          if (!participantsRef.current.some(p => p.id === sender)) return;
          chatRef.current = mergeChatEntries(chatRef.current, [{
            id: data.messageId, from: sender, text: data.text, at: data.at
          }]);
          setChat(chatRef.current);
        } else if (data.type === 'CHAT_HISTORY') {
          if (participantsRef.current.find(p => p.id === sender)?.role !== 'OWNER') return;
          chatRef.current = mergeChatEntries(chatRef.current, data.entries);
          setChat(chatRef.current);
        }
      }
    });
    bridge.ready();
    return () => { unsubscribe(); bridge.destroy(); };
  }, []);

  useEffect(() => {
    if (!boardElement.current) return;
    const sideToMove = gameRef.current.turn() === 'w' ? 'white' : 'black';
    const canMove = !!snapshot && !!localColor && localColor === sideToMove && !snapshot.result && ready && ownerAvailable;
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
    boardElement.current.dataset.theme = boardTheme;
    return () => { /* Keep board instance mounted between state updates. */ };
  }, [snapshot, orientation, localColor, legalDests, requestMove, boardTheme, ready, ownerAvailable]);

  useEffect(() => () => { boardApi.current?.destroy(); engineRef.current?.dispose(); }, []);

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
      const next = { ...snapshot, whiteMs: whiteTurn ? 0 : snapshot.whiteMs, blackMs: whiteTurn ? snapshot.blackMs : 0, result: whiteTurn ? '0-1' : '1-0', status: whiteTurn ? 'White flagged — Black wins' : 'Black flagged — White wins', turnStartedAt: null, updatedAt: Date.now() };
      publishState(next);
    }
  }, [tick, snapshot, isOwner, publishState]);

  const sideToMove = snapshot?.fen.split(' ')[1] || 'w';
  const displayedWhite = snapshot ? Math.max(0, snapshot.whiteMs - (sideToMove === 'w' && snapshot.turnStartedAt ? tick - snapshot.turnStartedAt : 0)) : clockMinutes * 60000;
  const displayedBlack = snapshot ? Math.max(0, snapshot.blackMs - (sideToMove === 'b' && snapshot.turnStartedAt ? tick - snapshot.turnStartedAt : 0)) : clockMinutes * 60000;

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
      engineRef.current.command('setoption name Skill Level value ' + skillLevel);
      engineRef.current.command(`position fen ${snapshot.fen}`);
      engineRef.current.command(`go depth ${Math.max(5, Math.round(7 + skillLevel * 0.9))}`);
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

  const analyzePosition = async () => {
    const fen = snapshot?.fen || new Chess().fen();
    try {
      setAnalysis('Starting Stockfish analysis…'); setAnalysisBestMove('');
      engineRef.current?.stop();
      if (!engineRef.current) engineRef.current = new StockfishEngine();
      await engineRef.current.start();
      let stopListening = () => {};
      stopListening = engineRef.current.onLine(line => {
        if (line.info.startsWith('info') && line.info.includes(' score ')) {
          const score = line.info.match(/score (cp|mate) (-?\d+)/);
          if (score) {
            const value = score[1] === 'mate' ? `Mate in ${score[2]}` : `${(Number(score[2]) / 100).toFixed(2)} pawns`;
            setAnalysis(`Engine evaluation: ${value} · ${line.info.match(/depth (\d+)/)?.[1] || '?'} ply depth`);
          }
        }
        if (line.bestMove) { setAnalysisBestMove(line.bestMove); stopListening(); }
      });
      engineRef.current.command(`position fen ${fen}`);
      engineRef.current.command('go depth 15');
    } catch { setAnalysis('Stockfish could not start. Check the deployed engine worker and WASM files.'); }
  };

  useEffect(() => {
    if (!snapshot?.result || recordedGames.current.has(snapshot.gameId)) return;
    recordedGames.current.add(snapshot.gameId);
    const myColor = snapshot.whiteId === me?.id ? 'white' : snapshot.blackId === me?.id ? 'black' : null;
    const outcome = snapshot.result === '1/2-1/2' ? 'draw' : snapshot.result === '1-0' ? 'white' : 'black';
    const mine = myColor ? (outcome === 'draw' ? 'draw' : outcome === myColor ? 'win' : 'loss') : 'spectated';
    if (mine === 'spectated') return;
    const nextRecord = { ...record, [mine === 'win' ? 'wins' : mine === 'loss' ? 'losses' : 'draws']: record[mine === 'win' ? 'wins' : mine === 'loss' ? 'losses' : 'draws'] + 1,
      games: [{ id: snapshot.gameId, result: snapshot.result, mode: snapshot.mode, moves: snapshot.san.length, date: new Date().toISOString() }, ...record.games].slice(0, 50) };
    const delta = mine === 'win' ? 12 : mine === 'loss' ? -12 : 0;
    const nextRating = Math.max(100, rating + delta);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- completed-game results must update local statistics.
    setRecord(nextRecord); setRating(nextRating);
    localStorage.setItem('f4t-chess-record', JSON.stringify(nextRecord));
    localStorage.setItem('f4t-chess-rating', String(nextRating));
  }, [snapshot?.result, snapshot?.gameId, snapshot?.whiteId, snapshot?.blackId, snapshot?.mode, snapshot?.san, me?.id, record, rating]);

  const recognizedOpening = useMemo(() => {
    const moves = (snapshot?.san || []).slice(0, 6).join(' ');
    const openings: [string, string][] = [
      ['e4 e5 Nf3 Nc6 Bb5', 'Ruy López'], ['e4 e5 Nf3 Nc6 Bc4', 'Italian Game'],
      ['e4 c5', 'Sicilian Defence'], ['d4 d5 c4', "Queen's Gambit"],
      ['e4 e6', 'French Defence'], ['e4 c6', 'Caro-Kann Defence'],
      ['d4 Nf6 c4 g6', 'King’s Indian Defence']
    ];
    return openings.find(([prefix]) => moves.startsWith(prefix))?.[1] || (moves ? 'Opening not identified yet' : 'Waiting for the first moves');
  }, [snapshot?.san]);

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
              <span className={`status-pill ${snapshot?.result ? 'finished' : ''}`}><i />{snapshot?.result ? 'Game finished' : snapshot ? (snapshot.whiteId === me?.id || snapshot.blackId === me?.id ? 'Live game' : 'Spectating') : 'Waiting room'}</span>
            </div>

            <nav className="feature-tabs">{(['game','analysis','training','stats'] as const).map(tab => <button key={tab} className={activeTab === tab ? 'active' : ''} onClick={() => setActiveTab(tab)}>{tab === 'game' ? 'Play' : tab === 'analysis' ? 'Analysis' : tab === 'training' ? 'Training' : 'My stats'}</button>)}</nav>
            {activeTab === 'game' && <><div className="board-column">
              <div className="player-strip">
                <div className="player-ident"><div className="avatar">♟</div><div><strong>{blackName}</strong><small>{snapshot?.blackId === 'STOCKFISH' ? 'Computer opponent' : 'Black'}</small></div></div>
                <div className={`clock ${snapshot && sideToMove === 'b' && !snapshot.result ? 'active' : ''}`}>{fmt(displayedBlack)}</div>
              </div>
              <div className="board-frame"><div className="board" ref={boardElement} /></div>
              <div className="player-strip">
                <div className="player-ident"><div className="avatar white-avatar">♙</div><div><strong>{whiteName}</strong><small>White</small></div></div>
                <div className={`clock ${snapshot && sideToMove === 'w' && !snapshot.result ? 'active' : ''}`}>{fmt(displayedWhite)}</div>
              </div>
            </div>
            <div className="below-board">
              <span className="turn-label">{snapshot?.status || notice}</span>
              <div className="board-options"><button className="subtle-button" onClick={() => setOrientationOverride(orientation === 'white' ? 'black' : 'white')}>⇅ Flip board</button><select aria-label="Board theme" value={boardTheme} onChange={e => setBoardTheme(e.target.value as any)}><option value="classic">Classic</option><option value="blue">Ocean</option><option value="mono">Monochrome</option></select><button className="subtle-button" onClick={() => setSoundEnabled(v => !v)}>{soundEnabled ? 'Sound on' : 'Sound off'}</button></div>
            </div></>}
            {activeTab === 'analysis' && <section className="feature-panel"><span className="eyebrow">STOCKFISH LAB</span><h2>Position analysis</h2><p>Analyze the current board position with the local Stockfish engine.</p><button className="primary-button" onClick={() => void analyzePosition()}>Analyze position</button><div className="analysis-result">{analysis}</div>{analysisBestMove && <div className="analysis-result"><b>Best move (UCI):</b> {analysisBestMove}</div>}<label className="field-label">AI strength · {skillLevel}/20</label><input type="range" min="0" max="20" value={skillLevel} onChange={e => setSkillLevel(Number(e.target.value))}/><p className="muted">The strength setting is used for new Stockfish turns. Analysis runs locally in your browser.</p></section>}
            {activeTab === 'training' && <section className="feature-panel"><TrainingPanel /><div className="training-row"><b>Opening detected in current match</b><span>{recognizedOpening}</span></div></section>}
            {activeTab === 'stats' && <section className="feature-panel"><span className="eyebrow">YOUR PROGRESS</span><h2>Chess statistics</h2><div className="stats-grid"><div><b>{rating}</b><span>Local rating</span></div><div><b>{record.wins}</b><span>Wins</span></div><div><b>{record.losses}</b><span>Losses</span></div><div><b>{record.draws}</b><span>Draws</span></div></div><h3>Recent games</h3>{record.games.length ? record.games.slice(0,8).map((game:any) => <div className="training-row" key={game.id}><b>{game.result}</b><span>{game.mode === 'computer' ? 'vs Stockfish' : 'Room game'} · {game.moves} moves · {new Date(game.date).toLocaleDateString()}</span></div>) : <p className="muted">Completed games will be recorded on this device.</p>}<p className="muted">Statistics and rating are stored locally in this browser, not as a Free4Talk account ranking.</p></section>}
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
                    {roomGuests.length ? roomGuests.map(p => <button className="participant-option" key={p.id} disabled={!isOwner || !ready} onClick={() => startGame(p.id)}><span className="avatar small">♟</span><span>{p.id === me?.id ? 'You' : 'Room participant'}</span><b>Challenge →</b></button>) : <p className="muted">Ask your opponent to open Free4Talk Chess. They will appear here after connecting.</p>}
                    {!isOwner && <p className="muted">The OWNER starts room matches.</p>}
                  </div>
                ) : <button className="primary-button" disabled={!isOwner || !ready} onClick={() => startGame()}>Start vs Stockfish <span>→</span></button>}
                {snapshot?.result && <button className="primary-button" disabled={!ready} onClick={() => sendAction('REMATCH')}>{isOwner ? 'Start rematch' : 'Request rematch'} <span>→</span></button>}
                {!isOwner && <p className="muted">Only the session OWNER can start a match.</p>}
              </section>
            ) : (
              <section className="panel-card">
                <div className="panel-heading"><div><span className="eyebrow">MATCH CONTROLS</span><h2>Game actions</h2></div><span className="live-dot" /></div>
                {drawOffer && drawOfferFrom !== me?.id && <button className="primary-button accept-draw" onClick={() => sendAction('DRAW_ACCEPT')}>Accept draw offer</button>}
                <div className="action-grid">
                  <button onClick={() => sendAction('DRAW_OFFER')}>Offer draw</button>
                  <button onClick={() => sendAction('RESIGN')}>Resign</button>
                  <button onClick={undo} disabled={!isOwner || !snapshot.san.length}>Undo move</button>
                </div>
                {snapshot.mode === 'computer' && <div className="engine-card"><div className="engine-icon">♟</div><div><b>Stockfish engine</b><small>{engineStatus}</small></div></div>}
              </section>
            )}

            <section className="panel-card moves-card">
              <div className="panel-heading"><div><span className="eyebrow">GAME RECORD</span><h2>Move history</h2></div><span className="move-count">{snapshot?.san.length || 0} plies</span></div>
              {snapshot?.san.length ? <div className="move-list">{Array.from({ length: Math.ceil(snapshot.san.length / 2) }, (_, i) => <div className="move-row" key={i}><span>{i + 1}.</span><b>{snapshot.san[i * 2]}</b><b>{snapshot.san[i * 2 + 1] || '…'}</b></div>)}</div> : <p className="muted empty-moves">Moves will appear here once the game begins.</p>}
              {snapshot?.pgn && <div className="pgn-actions"><button className="text-button" onClick={() => navigator.clipboard.writeText(snapshot.pgn)}>Copy PGN ↗</button><button className="text-button" onClick={exportPgn}>Download PGN ↓</button></div>}
              {snapshot?.san.length ? <p className="muted tiny">Opening: {recognizedOpening}</p> : null}
            </section>

            <section className="panel-card room-card">
              <div className="panel-heading"><div><span className="eyebrow">FREE4TALK SESSION</span><h2>Players in app</h2></div><span className="move-count">{participants.length}</span></div>
              {participants.map(p => <div className="room-player" key={p.id}><iframe title="Participant name" src={participantName(p.id)} /><span className={p.role === 'OWNER' ? 'role-owner' : ''}>{p.role}</span></div>)}
              <p className="muted tiny">{ownerAvailable ? 'Session OWNER available.' : 'Session OWNER unavailable — waiting for the original OWNER. No automatic transfer.'}</p><p className="muted tiny">{notice}</p>
            </section>
            <section className="panel-card chat-card">
              <div className="panel-heading"><div><span className="eyebrow">ROOM CHAT</span><h2>Chess table</h2></div><span className="move-count">{chat.length}</span></div>
              <div className="chat-messages" aria-live="polite">
                {chat.length ? chat.slice(-30).map(item => <div className="chat-message" key={item.id}><b>{item.from === me?.id ? 'You' : item.from === participants.find(p => p.role === 'OWNER')?.id ? 'Host' : 'Player'}</b><span>{item.text}</span></div>) : <p className="muted">Say hello to the players in this app session.</p>}
              </div>
              <form className="chat-compose" onSubmit={event => { event.preventDefault(); sendChat(); }}>
                <input value={chatDraft} onChange={event => setChatDraft(event.target.value)} maxLength={300} placeholder="Message the room…" disabled={!ready}/>
                <button type="submit" disabled={!ready || !chatDraft.trim()}>Send</button>
              </form>
              <p className="muted tiny">Messages use Free4Talk TCP and are visible to participants who have opened this app.</p>
            </section>
          </aside>
        </div>
      )}

      {pendingPromotion && <div className="modal-backdrop"><div className="promotion-modal"><h3>Promote pawn</h3><p>Choose a piece for your pawn.</p><div className="promotion-options">{['q','r','b','n'].map((p, i) => <button key={p} onClick={() => choosePromotion(p)}>{['♛','♜','♝','♞'][i]}<small>{['Queen','Rook','Bishop','Knight'][i]}</small></button>)}</div></div></div>}
      <footer>Free4Talk Chess <span>·</span> Legal moves · Live clocks · Stockfish · PGN export</footer>
    </main>
  );
}
