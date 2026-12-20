import { Chess } from 'chess.js';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { recognizeOpening } from './chess/opening';
import { type AppMessage, type GameMode, type GameSnapshot } from './chess/validation';
import { useRoomChat } from './features/chat/hooks/useRoomChat';
import FeatureTabs, { type FeatureTab } from './features/game/components/FeatureTabs';
import GameBoardPanel, { type BoardTheme } from './features/game/components/GameBoardPanel';
import GameSidebar from './features/game/components/GameSidebar';
import { useGameActions } from './features/game/hooks/useGameActions';
import { useGameClock } from './features/game/hooks/useGameClock';
import { useGameSession } from './features/game/hooks/useGameSession';
import { useLocalGameStats } from './features/game/hooks/useLocalGameStats';
import { useMoveController } from './features/game/hooks/useMoveController';
import { useStockfish } from './features/game/hooks/useStockfish';
import {
  Free4TalkBridge,
  type DisplayMode,
  type Participant,
  type Role,
} from './free4talk/protocol';
import { getAssignedPlayerColor, isSessionOwnerAvailable } from './free4talk/session';
import { createSessionHandlers } from './free4talk/sessionHandlers';
import { useFree4TalkSession } from './free4talk/useFree4TalkSession';

export default function App() {
  const bridgeRef = useRef<Free4TalkBridge | null>(null);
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
  const [drawOffer, setDrawOffer] = useState(false);
  const [drawOfferFrom, setDrawOfferFrom] = useState<string | null>(null);
  const drawOfferRef = useRef(false);
  const drawOfferFromRef = useRef<string | null>(null);
  const processedActions = useRef(new Set<string>());
  const [boardTheme, setBoardTheme] = useState<BoardTheme>('classic');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [activeTab, setActiveTab] = useState<FeatureTab>('game');
  const processedRequests = useRef(new Set<string>());
  const handlersRef = useRef(createSessionHandlers());
  const startGameRef = useRef<(opponentId?: string) => void>(() => {});

  const { rating, record } = useLocalGameStats(snapshot, me?.id);

  const isOwner = me?.role === 'OWNER';
  const ownerAvailable = isSessionOwnerAvailable(me?.role || null, participants);
  const localColor =
    snapshot && me ? getAssignedPlayerColor(snapshot.whiteId, snapshot.blackId, me.id) : null;
  const orientation = orientationOverride || localColor || 'white';
  const sendToOwner = useCallback((data: AppMessage) => {
    const owner = participantsRef.current.find((p) => p.role === 'OWNER');
    if (owner && meRef.current?.id !== owner.id) bridgeRef.current?.send(owner.id, data, 'TCP');
    else if (!owner)
      setNotice(
        'The session OWNER is unavailable. Waiting for the OWNER to return; no replacement will be elected.',
      );
  }, []);

  const broadcast = useCallback((data: AppMessage) => {
    const id = meRef.current?.id;
    const recipients = participantsRef.current.filter((p) => p.id !== id).map((p) => p.id);
    if (recipients.length) bridgeRef.current?.send(recipients, data, 'TCP');
  }, []);

  const {
    entries: chat,
    draft: chatDraft,
    setDraft: setChatDraft,
    send: sendChat,
    entriesRef: chatRef,
    mergeIncoming: mergeIncomingChat,
    mergeHistory: mergeChatHistory,
  } = useRoomChat({ me, ready, broadcast });

  const { installSnapshot, publishState, updateAfterMove, commitMove, handleEngineMove } =
    useGameSession({
      snapshotRef,
      gameRef,
      setSnapshot,
      setNotice,
      drawOfferRef,
      drawOfferFromRef,
      setDrawOffer,
      setDrawOfferFrom,
      isOwner,
      soundEnabled,
      displayMode,
      broadcast,
    });

  const { sideToMove, displayedWhite, displayedBlack } = useGameClock({
    snapshot,
    isOwner,
    clockMinutes,
    publishState,
  });

  const {
    engineStatus,
    analysis,
    analysisBestMove,
    skillLevel,
    setSkillLevel,
    playBestMove,
    analyzePosition,
  } = useStockfish({ onBestMove: handleEngineMove });

  useEffect(() => {
    if (!snapshot || snapshot.mode !== 'computer' || !isOwner || snapshot.result) return;
    if (gameRef.current.turn() === 'b' && snapshot.blackId === 'STOCKFISH') {
      const timer = window.setTimeout(() => {
        void playBestMove(snapshot);
      }, 350);
      return () => window.clearTimeout(timer);
    }
  }, [snapshot, isOwner, playBestMove]);

  const { legalDests, pendingPromotion, requestMove, choosePromotion } = useMoveController({
    snapshot,
    snapshotRef,
    localColor,
    ready,
    ownerAvailable,
    isOwner,
    commitMove,
    sendToOwner,
    setNotice,
  });

  const { startGame, sendAction, undo, exportPgn } = useGameActions({
    snapshotRef,
    gameRef,
    participantsRef,
    drawOfferRef,
    drawOfferFromRef,
    me,
    isOwner,
    ready,
    mode,
    clockMinutes,
    publishState,
    broadcast,
    sendToOwner,
    setNotice,
    setDrawOffer,
    setDrawOfferFrom,
  });

  useEffect(() => {
    startGameRef.current = startGame;
    handlersRef.current = { installSnapshot, publishState, updateAfterMove, broadcast };
  }, [startGame, installSnapshot, publishState, updateAfterMove, broadcast]);

  useFree4TalkSession({
    bridgeRef,
    meRef,
    participantsRef,
    snapshotRef,
    gameRef,
    chatRef,
    processedRequests,
    processedActions,
    drawOfferRef,
    drawOfferFromRef,
    handlersRef,
    startGameRef,
    mergeIncomingChat,
    mergeChatHistory,
    setMe,
    setParticipants,
    setDisplayMode,
    setReady,
    setNotice,
    setDrawOffer,
    setDrawOfferFrom,
  });

  const recognizedOpening = useMemo(() => recognizeOpening(snapshot?.san || []), [snapshot?.san]);

  const currentPlayerName = (id: string) =>
    id === 'STOCKFISH' ? 'Stockfish' : id === me?.id ? 'You' : 'Room player';
  const whiteName = snapshot ? currentPlayerName(snapshot.whiteId) : 'White';
  const blackName = snapshot ? currentPlayerName(snapshot.blackId) : 'Black';
  const copyright = '© 2026 Hasib. All rights reserved.';

  return (
    <main className={`app-shell ${displayMode === 'MINIMIZED' ? 'is-minimized' : ''}`}>
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">♞</div>
          <div>
            <strong>Free4Talk Chess</strong>
            <span>Play together. Speak together.</span>
          </div>
        </div>
        <div className="connection">
          <i className={ready ? 'online' : ''} />
          {ready ? 'Room connected' : 'Connecting'}
        </div>
      </header>

      {displayMode === 'MINIMIZED' ? (
        <section className="mini-state">
          <div className="mini-knight">♞</div>
          <div>
            <b>Free4Talk Chess</b>
            <p>{snapshot?.status || 'Open the app to start a game'}</p>
          </div>
        </section>
      ) : (
        <div className="layout">
          <section className="play-area">
            <div className="game-toolbar">
              <div>
                <span className="eyebrow">ROOM GAME</span>
                <h1>Chess Arena</h1>
              </div>
              <span className={`status-pill ${snapshot?.result ? 'finished' : ''}`}>
                <i />
                {snapshot?.result
                  ? 'Game finished'
                  : snapshot
                    ? snapshot.whiteId === me?.id || snapshot.blackId === me?.id
                      ? 'Live game'
                      : 'Spectating'
                    : 'Waiting room'}
              </span>
            </div>

            <nav className="feature-tabs">
              {(['game', 'analysis', 'training', 'stats'] as const).map((tab) => (
                <button
                  key={tab}
                  className={activeTab === tab ? 'active' : ''}
                  onClick={() => setActiveTab(tab)}
                >
                  {tab === 'game'
                    ? 'Play'
                    : tab === 'analysis'
                      ? 'Analysis'
                      : tab === 'training'
                        ? 'Training'
                        : 'My stats'}
                </button>
              ))}
            </nav>
            {activeTab === 'game' && (
              <GameBoardPanel
                snapshot={snapshot}
                whiteName={whiteName}
                blackName={blackName}
                displayedWhite={displayedWhite}
                displayedBlack={displayedBlack}
                sideToMove={sideToMove === 'b' ? 'b' : 'w'}
                orientation={orientation}
                playerColor={localColor}
                legalDests={legalDests}
                ready={ready}
                ownerAvailable={ownerAvailable}
                boardTheme={boardTheme}
                soundEnabled={soundEnabled}
                notice={notice}
                onMove={requestMove}
                onFlip={() => setOrientationOverride(orientation === 'white' ? 'black' : 'white')}
                onBoardThemeChange={setBoardTheme}
                onToggleSound={() => setSoundEnabled((value) => !value)}
              />
            )}
            {activeTab !== 'game' && (
              <FeatureTabs
                activeTab={activeTab}
                snapshot={snapshot}
                analysis={analysis}
                analysisBestMove={analysisBestMove}
                skillLevel={skillLevel}
                onAnalyze={(fen) => {
                  void analyzePosition(fen);
                }}
                onSkillLevelChange={setSkillLevel}
                recognizedOpening={recognizedOpening}
                rating={rating}
                record={record}
              />
            )}
          </section>

          <GameSidebar
            snapshot={snapshot}
            mode={mode}
            clockMinutes={clockMinutes}
            isOwner={isOwner}
            ready={ready}
            meId={me?.id || null}
            participants={participants}
            ownerAvailable={ownerAvailable}
            notice={notice}
            drawOffer={drawOffer}
            drawOfferFrom={drawOfferFrom}
            engineStatus={engineStatus}
            chat={chat}
            chatDraft={chatDraft}
            recognizedOpening={recognizedOpening}
            onModeChange={setMode}
            onClockMinutesChange={setClockMinutes}
            onStartGame={startGame}
            onAction={sendAction}
            onUndo={undo}
            onExportPgn={exportPgn}
            onCopyPgn={() => {
              if (snapshot?.pgn) void navigator.clipboard.writeText(snapshot.pgn);
            }}
            onChatDraftChange={setChatDraft}
            onSendChat={sendChat}
          />
        </div>
      )}

      {pendingPromotion && (
        <div className="modal-backdrop">
          <div className="promotion-modal">
            <h3>Promote pawn</h3>
            <p>Choose a piece for your pawn.</p>
            <div className="promotion-options">
              {['q', 'r', 'b', 'n'].map((p, i) => (
                <button key={p} onClick={() => choosePromotion(p)}>
                  {['♛', '♜', '♝', '♞'][i]}
                  <small>{['Queen', 'Rook', 'Bishop', 'Knight'][i]}</small>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
      <footer>
        Free4Talk Chess <span>v{pkg.version}</span> <span>·</span> {pkg.author} <span>·</span>{' '}
        {copyright} <span>·</span> Legal moves · Live clocks · Stockfish · PGN export
      </footer>
    </main>
  );
}
