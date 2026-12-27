import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const styles = await readFile(new URL('../src/styles.css', import.meta.url), 'utf8');
const app = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8');
const board = await readFile(new URL('../src/features/game/components/GameBoard.tsx', import.meta.url), 'utf8');
const boardPanel = await readFile(new URL('../src/features/game/components/GameBoardPanel.tsx', import.meta.url), 'utf8');
const sidebar = await readFile(new URL('../src/features/game/components/GameSidebar.tsx', import.meta.url), 'utf8');
const mobileControls = await readFile(new URL('../src/features/game/components/MobileGameControls.tsx', import.meta.url), 'utf8');
const featureTabs = await readFile(new URL('../src/features/game/components/FeatureTabs.tsx', import.meta.url), 'utf8');
const stockfishHook = await readFile(new URL('../src/features/game/hooks/useStockfish.ts', import.meta.url), 'utf8');
const clockHook = await readFile(new URL('../src/features/game/hooks/useGameClock.ts', import.meta.url), 'utf8');
const statsHook = await readFile(new URL('../src/features/game/hooks/useLocalGameStats.ts', import.meta.url), 'utf8');
const chatHook = await readFile(new URL('../src/features/chat/hooks/useRoomChat.ts', import.meta.url), 'utf8');
const moveHook = await readFile(new URL('../src/features/game/hooks/useMoveController.ts', import.meta.url), 'utf8');
const opening = await readFile(new URL('../src/chess/opening.ts', import.meta.url), 'utf8');
const actionsHook = await readFile(new URL('../src/features/game/hooks/useGameActions.ts', import.meta.url), 'utf8');
const gameSessionHook = await readFile(new URL('../src/features/game/hooks/useGameSession.ts', import.meta.url), 'utf8');
const sessionHook = await readFile(new URL('../src/free4talk/useFree4TalkSession.ts', import.meta.url), 'utf8');
const messageRouter = await readFile(new URL('../src/free4talk/messageRouter.ts', import.meta.url), 'utf8');
const hostMessages = await readFile(new URL('../src/free4talk/handlers/hostMessages.ts', import.meta.url), 'utf8');
const syncMessages = await readFile(new URL('../src/free4talk/handlers/syncMessages.ts', import.meta.url), 'utf8');
const moveMessages = await readFile(new URL('../src/free4talk/handlers/moveMessages.ts', import.meta.url), 'utf8');
const gameActionMessages = await readFile(new URL('../src/free4talk/handlers/gameActionMessages.ts', import.meta.url), 'utf8');
const chatMessages = await readFile(new URL('../src/free4talk/handlers/chatMessages.ts', import.meta.url), 'utf8');
const noticeMessages = await readFile(new URL('../src/free4talk/handlers/noticeMessages.ts', import.meta.url), 'utf8');
const routerTypes = await readFile(new URL('../src/free4talk/handlers/types.ts', import.meta.url), 'utf8');
const sessionHandlers = await readFile(new URL('../src/free4talk/sessionHandlers.ts', import.meta.url), 'utf8');
const bridge = await readFile(new URL('../src/free4talk/protocol.ts', import.meta.url), 'utf8');

test('application delegates Chessground rendering to the game feature', () => {
  assert.match(app, /from '\.\/features\/game\/components\/GameBoardPanel'/);
  assert.match(app, /from '\.\/features\/game\/components\/GameSidebar'/);
  assert.doesNotMatch(app, /from ['"]@lichess-org\/chessground/);
  assert.doesNotMatch(app, /Chessground\(/);
});

test('game board owns and disposes its Chessground instance', () => {
  assert.match(board, /Chessground\(elementRef\.current, config\)/);
  assert.ok(board.includes('boardRef.current.set(config)'));
  assert.ok(board.includes('boardRef.current?.destroy()'));
});

test("manual orientation does not change the assigned player's movable color", () => {
  assert.match(board, /orientation,\s*playerColor/);
  assert.match(board, /color:\s*canMove\s*\?\s*playerColor\s*\|\|\s*undefined/);
});

test('game board panel keeps player color independent from visual orientation', () => {
  assert.match(boardPanel, /playerColor:\s*'white'\s*\|\s*'black'\s*\|\s*null/);
  assert.match(boardPanel, /orientation,\s*playerColor/);
  assert.match(boardPanel, /playerColor\s*===\s*\(sideToMove\s*===\s*'w'\s*\?\s*'white'\s*:\s*'black'\)/);
  assert.match(boardPanel, /<GameBoard/);
});

test('application delegates engine, clock, statistics and chat state to feature hooks', () => {
  assert.match(app, /useStockfish/);
  assert.match(app, /useGameClock/);
  assert.match(app, /useLocalGameStats/);
  assert.match(app, /useRoomChat/);
  assert.doesNotMatch(app, /new StockfishEngine/);
  assert.doesNotMatch(app, /localStorage\.setItem\('f4t-chess-(record|rating)'/);
  assert.doesNotMatch(app, /const sendChat =/);
});

test('feature hooks own their respective external lifecycles and persistence', () => {
  assert.match(stockfishHook, /engineRef\.current\?\.dispose\(\)/);
  assert.match(clockHook, /window\.setInterval/);
  assert.match(statsHook, /localStorage\.setItem/);
  assert.match(chatHook, /mergeChatEntries/);
});

test('game sidebar owns setup, move history and chat presentation', () => {
  assert.match(sidebar, /NEW MATCH/);
  assert.match(sidebar, /GAME RECORD/);
  assert.match(sidebar, /ROOM CHAT/);
  assert.match(sidebar, /onStartGame/);
  assert.match(sidebar, /onSendChat/);
});

test('application delegates Free4Talk host lifecycle and inbound routing to the session hook', () => {
  assert.match(app, /useFree4TalkSession/);
  assert.doesNotMatch(app, /new Free4TalkBridge/);
  assert.doesNotMatch(app, /bridge\.subscribe/);
  assert.doesNotMatch(app, /isAppMessage\(/);
  assert.match(sessionHook, /bridge\.ready\(\)/);
  assert.match(messageRouter, /handleMoveMessage/);
  assert.match(messageRouter, /handleGameActionMessage/);
  assert.match(syncMessages, /decideIncomingSnapshot/);
  assert.match(syncMessages, /participantsRef\.current\.some/);
  assert.match(hostMessages, /CHAT_HISTORY/);
  assert.match(bridge, /event\.source !== this\.hostWindow\.parent/);
  assert.match(bridge, /event\.origin !== PARENT_ORIGIN/);
});


test('application delegates game lifecycle actions to an OWNER-aware feature hook', () => {
  assert.match(app, /useGameActions/);
  assert.doesNotMatch(app, /const sendAction =/);
  assert.doesNotMatch(app, /const undo =/);
  assert.doesNotMatch(app, /const startGame = useCallback/);
  assert.match(actionsHook, /resignGame/);
  assert.match(actionsHook, /authorize|isOwner/);
  assert.match(actionsHook, /sendToOwner/);
  assert.match(actionsHook, /canRequestRematch/);
  assert.match(actionsHook, /publishState/);
});


test('application delegates move selection and promotion to the move controller', () => {
  assert.match(app, /useMoveController/);
  assert.doesNotMatch(app, /const requestMove =/);
  assert.doesNotMatch(app, /const choosePromotion =/);
  assert.doesNotMatch(app, /const legalDests =/);
  assert.match(moveHook, /localColor !== turnColor/);
  assert.match(moveHook, /ownerAvailable/);
  assert.match(moveHook, /MOVE_REQUEST/);
  assert.match(moveHook, /promotion/);
});

test('opening recognition is a pure chess utility', () => {
  assert.match(app, /recognizeOpening\(snapshot\?\.san/);
  assert.doesNotMatch(app, /const openings:/);
  assert.match(opening, /export function recognizeOpening/);
  assert.match(opening, /Ruy López/);
});


test('application delegates analysis, training and statistics presentation to feature tabs', () => {
  assert.match(app, /from '\.\/features\/game\/components\/FeatureTabs'/);
  assert.match(app, /<FeatureTabs/);
  assert.doesNotMatch(app, /activeTab === '(analysis|training|stats)'/);
  assert.match(featureTabs, /Position analysis/);
  assert.match(featureTabs, /<TrainingPanel/);
  assert.match(featureTabs, /Chess statistics/);
  assert.match(featureTabs, /record\.games\.slice\(0, 8\)/);
});


test('session and game action hooks use explicit handler contracts instead of any refs', () => {
  assert.match(app, /useRef\(createSessionHandlers\(\)\)/);
  assert.match(app, /handlersRef\.current = \{ installSnapshot, publishState, updateAfterMove, broadcast, restoreOwnerSnapshot \}/);
  assert.match(routerTypes, /handlersRef: SessionHandlersRef/);
  assert.match(messageRouter, /data\?: unknown/);
  assert.match(hostMessages, /message\.data\.filter\(isParticipant\)/);
  assert.match(sessionHandlers, /export interface SessionHandlers/);
  assert.match(sessionHandlers, /updateAfterMove: \(move: Move\) => void/);
  assert.doesNotMatch(sessionHook, /\bany\b/);
  assert.doesNotMatch(actionsHook, /handlersRef|\bany\b/);
  assert.match(actionsHook, /broadcast: \(message: AppMessage\) => void/);
  assert.match(bridge, /type Listener = \(message: unknown\) => void/);
  assert.doesNotMatch(bridge, /\bany\b/);
  assert.match(messageRouter, /isBridgeMessage/);
});


test('application delegates snapshot installation and authoritative move commits to useGameSession', () => {
  assert.match(app, /useGameSession/);
  assert.doesNotMatch(app, /const installSnapshot =/);
  assert.doesNotMatch(app, /const publishState =/);
  assert.doesNotMatch(app, /const updateAfterMove =/);
  assert.doesNotMatch(app, /const commitMove =/);
  assert.match(gameSessionHook, /isGameSnapshot/);
  assert.match(gameSessionHook, /if \(!isOwner\) return/);
  assert.match(gameSessionHook, /revision: Math\.max/);
  assert.match(gameSessionHook, /chess\.undo\(\)/);
  assert.match(gameSessionHook, /turnStartedAt/);
  assert.match(gameSessionHook, /playMoveSound/);
});


test('inbound Free4Talk routing delegates protocol families to focused handlers', () => {
  assert.match(sessionHook, /createFree4TalkMessageHandler/);
  assert.doesNotMatch(sessionHook, /authorizeMoveRequest|authorizeGameAction|isAppMessage/);
  assert.match(messageRouter, /message\.from/);
  assert.match(messageRouter, /const incoming = \{ sender, data \}/);
  assert.match(messageRouter, /handleHostMessage/);
  assert.match(messageRouter, /handleSyncMessage/);
  assert.match(messageRouter, /handleMoveMessage/);
  assert.match(messageRouter, /handleGameActionMessage/);
  assert.match(messageRouter, /handleChatMessage/);
  assert.match(hostMessages, /message\.cmd === 'READY'/);
  assert.match(syncMessages, /decideIncomingSnapshot/);
  assert.match(moveMessages, /authorizeMoveRequest/);
  assert.match(moveMessages, /senderId: sender/);
  assert.match(gameActionMessages, /authorizeGameAction/);
  assert.match(chatMessages, /participantsRef\.current\.some/);
  assert.match(chatMessages, /participantsRef\.current\.find\(p => p\.id === sender\)\?\.role === 'OWNER'/);
  assert.match(noticeMessages, /senderRole === 'OWNER'/);
  assert.match(noticeMessages, /data\.revision === \(current\.revision \|\| 0\)/);
  assert.match(noticeMessages, /data\.gameId === current\.gameId/);
  assert.match(messageRouter, /handleNoticeMessage/);
});


test('compact room layout keeps the board primary and secondary panels collapsible', async () => {
  assert.match(sidebar, /<details className="sidebar-disclosure">/);
  assert.match(sidebar, /<summary>Move history<\/summary>/);
  assert.match(sidebar, /<summary>Players in room<\/summary>/);
  assert.match(sidebar, /<summary>Room chat<\/summary>/);
  assert.match(styles, /@media\(max-width:720px\)/);
  assert.match(styles, /env\(safe-area-inset-bottom\)/);
  assert.match(styles, /100dvh/);
  assert.doesNotMatch(styles, /fonts\.googleapis\.com/);
});


test('mobile game controls expose safe, thumb-friendly match actions', () => {
  assert.match(app, /from '\.\/features\/game\/components\/MobileGameControls'/);
  assert.match(app, /<MobileGameControls/);
  assert.match(mobileControls, /aria-expanded=\{open\}/);
  assert.match(mobileControls, /aria-controls="mobile-game-actions"/);
  assert.match(mobileControls, /Confirm resignation/);
  assert.match(mobileControls, /Keep playing/);
  assert.match(mobileControls, /DRAW_ACCEPT/);
  assert.match(mobileControls, /disabled=\{!isOwner \|\| !snapshot\.san\.length\}/);
  assert.match(mobileControls, /onAction\('REMATCH'\)/);
  assert.match(styles, /\.mobile-game-controls\{display:none\}/);
  assert.match(styles, /@media\(max-width:720px\)/);
  assert.match(styles, /min-height:44px/);
});


test('mobile new-game setup is compact, accessible, and reuses existing match actions', async () => {
  const setup = await readFile(new URL('../src/features/game/components/MobileNewGameSetup.tsx', import.meta.url), 'utf8');
  assert.match(app, /from '\.\/features\/game\/components\/MobileNewGameSetup'/);
  assert.match(app, /<MobileNewGameSetup/);
  assert.match(app, /onStartGame=\{startGame\}/);
  assert.match(setup, /aria-expanded=\{open\}/);
  assert.match(setup, /aria-controls="mobile-new-game-sheet"/);
  assert.match(setup, /aria-pressed=/);
  assert.match(setup, /participants\.filter\(participant => participant\.role === 'GUEST'/);
  assert.match(setup, /disabled=\{!ready \|\| !isOwner/);
  assert.match(setup, /onStartGame\(mode === 'room' \? opponentId : undefined\)/);
  assert.match(styles, /\.side-panel>\.setup-card\{display:none\}/);
  assert.match(styles, /\.mobile-new-game-start\{width:100%;min-height:46px/);
});
