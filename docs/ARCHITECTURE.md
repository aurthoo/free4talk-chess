# Architecture

## Runtime

The application is a Vite + React + TypeScript single-page app built into static assets for GitHub Pages and loaded inside a Free4Talk iframe. `vite.config.ts` uses a relative base so built assets resolve from a repository subpath. `index.html` is the required app entry point; `icon.png` is the App Store icon (48 × 48 PNG).

## Main modules

| Path | Responsibility |
|---|---|
| `src/main.tsx` | React entry point and Chessground CSS imports. |
| `src/App.tsx` | Application composition and cross-feature orchestration; feature UI and integrations should live in focused modules. |
| `src/features/game/components/GameBoard.tsx` | Owns the Chessground DOM node, board instance lifecycle, orientation, legal destinations and move callback wiring. |
| `src/features/game/components/GameBoardPanel.tsx` | Composes player strips, clocks, board presentation, orientation/theme controls and sound toggle. |
| `src/features/game/components/GameSidebar.tsx` | Renders match setup/actions, move history, room participants and chat controls. |
| `src/features/game/components/FeatureTabs.tsx` | Renders analysis, training and device-local statistics tabs; receives engine and statistics state from the app orchestration layer. |
| `src/features/game/hooks/useStockfish.ts` | Owns Stockfish worker lifecycle, computer move requests and local position analysis. |
| `src/features/game/hooks/useGameClock.ts` | Owns the display tick and OWNER-authoritative flag fall calculation. |
| `src/features/game/hooks/useLocalGameStats.ts` | Owns device-local rating/history persistence and completed-game recording. |
| `src/features/game/hooks/useGameSession.ts` | Owns validated snapshot installation, revisioned OWNER state publication, move commits, clock settlement and move-result transitions. |
| `src/features/game/hooks/useGameActions.ts` | Owns start, undo, resignation, draw and rematch actions, routing guest requests to the OWNER and publishing only OWNER-authoritative state. |
| `src/features/game/hooks/useMoveController.ts` | Owns legal destination calculation, local turn/color checks, promotion selection and OWNER-routed move requests. |
| `src/chess/opening.ts` | Pure SAN-prefix opening recognition with no UI or runtime dependencies. |
| `src/features/chat/hooks/useRoomChat.ts` | Owns bounded chat draft/history state, live sends and reconnect-history merging. |
| `src/chess/snapshot.ts` | Creates the initial typed game snapshot. |
| `src/features/game/utils/playMoveSound.ts` | Plays optional local move/capture/check audio. |
| `src/free4talk/participantName.ts` | Builds the host-provided participant-name iframe URL. |
| `src/chess/constants.ts` | Shared standard-chess constants such as the initial FEN. |
| `src/free4talk/protocol.ts` | Injectable strict-origin `postMessage` bridge and documented host transport envelope; the production default remains the browser window. |
| `src/free4talk/useFree4TalkSession.ts` | Owns bridge lifecycle, host handshake events, peer synchronization and validated inbound app-message routing. |
| `src/free4talk/messageRouter.ts` | Thin ordered dispatcher that validates the outer envelope and delegates each message family. |
| `src/free4talk/handlers/hostMessages.ts` | Handles host identity, participant list, display mode and READY events, including the guest's explicit OWNER-return recovery state. |
| `src/free4talk/handlers/syncMessages.ts` | Handles HELLO/SYNC_REQUEST, bounded OWNER chat/state recovery and OWNER-authorized revision-gated snapshots. |
| `src/free4talk/handlers/moveMessages.ts` | Owns OWNER-side sender, turn, revision, replay and chess-legality checks for guest moves. |
| `src/free4talk/handlers/gameActionMessages.ts` | Owns OWNER-side authorization and transitions for resignation, draw and rematch actions. |
| `src/free4talk/handlers/chatMessages.ts` | Owns participant-gated live chat and OWNER-only chat-history ingestion. |
| `src/free4talk/handlers/noticeMessages.ts` | Owns OWNER-only rejection/notice handling, game/revision matching and draw-offer identity validation. |
| `src/free4talk/sessionHandlers.ts` | Defines the typed callback contract shared by the React app and Free4Talk session hook. |
| `src/free4talk/ownerSnapshotStorage.ts` | Validates and stores one bounded-age, device-local OWNER room snapshot for safe same-room recovery after reload. |
| `src/chess/engine.ts` | Local Stockfish worker lifecycle and UCI message handling. |
| `src/features/TrainingPanel.tsx` | Training/puzzle UI. |
| `public/engine/` | Same-origin Stockfish worker and WASM runtime. |
| `tests/` | Node built-in test runner coverage for chess rules and protocol contract invariants. |

## Frontend boundaries

`App.tsx` coordinates application state and feature workflows; it should not own third-party widget lifecycles, persistence, clocks, engine orchestration, chat state, or large feature-specific presentation trees. Analysis, training and statistics tab presentation is isolated in `FeatureTabs`. Stockfish, game clocks, local statistics, room chat, game lifecycle actions, move selection/promotion, and the Free4Talk host-session lifecycle are isolated behind focused hooks. Game-session snapshot installation, authoritative publication and move commits are isolated in `useGameSession`. Session callbacks use the explicit `SessionHandlers` contract; game actions receive direct typed callbacks rather than reaching through a loosely typed handler ref. `GameBoard` encapsulates the Chessground instance and destroys it on unmount. Keep chess rules and move authorization in pure `src/chess/` modules, and keep Free4Talk transport in `src/free4talk/`.

## Multiplayer authority

Free4Talk's OWNER role is the session authority. The owner validates every guest move against the current game position and publishes the next authoritative snapshot. A guest should render the latest accepted snapshot and submit requests; it must not locally promote its own unverified position to shared state. Snapshot revisions are used to order state updates. The app must handle an absent OWNER gracefully because Free4Talk does not promise automatic ownership transfer.

The current rules implementation is standard chess through `chess.js`. Do not route variant positions through standard `chess.js` validation. Variant support requires a separate rules adapter and a versioned snapshot format.

## State and persistence

Room/session identity is supplied by Free4Talk and is temporary. Browser-local rating and game records are local-device convenience data, not verified Free4Talk accounts, global ratings, or cross-device profiles. Do not persist participant IDs as user identities. The OWNER stores its latest room snapshot in one local recovery record (maximum age 30 days), bound to the temporary OWNER ID and requiring both game participants to be present in the current app participant list before restore. Invalid, stale, cross-owner, or incomplete-room records are ignored. A restored running game's clock resumes from its saved remaining time; offline time is not charged. Guests never write or restore the OWNER record.

## Engine

Stockfish runs in a same-origin Web Worker using the single-threaded WASM distribution. This avoids relying on cross-origin isolation headers that GitHub Pages/Free4Talk may not provide. Engine analysis is advisory; it must never be trusted to validate multiplayer moves.

## Data flow

1. `useFree4TalkSession` constructs the bridge and registers its listener. The bridge lifecycle is injectable so tests can exercise the same production listener/handshake code with a deterministic host-window harness.
2. The session hook sends the app's one-time `READY` notification.
3. Receive `ME`, participant list, display mode, then host `READY`.
4. Enable room interactions only after host `READY`.
5. Guests send action requests over Free4Talk `MESSAGE`/`TCP`.
6. Owner checks sender, turn, game status, request validity and rules legality.
7. Owner publishes a versioned state snapshot; peers install it.
8. The OWNER persists its latest validated room snapshot locally and restores it only when the same OWNER and both game participants are present; it then republishes the recovered revision over TCP. Participants exchange bounded chat messages over TCP; the OWNER retains the latest 25 messages in memory and supplies that history to late joiners/reconnecting peers after HELLO/SYNC_REQUEST. Chat history remains memory-only.

## Runtime validation boundary

`src/chess/validation.ts` defines the current version-1 app message and snapshot contracts. It validates message discriminators, required fields, bounded strings/arrays/numbers, result and action enums, and standard-chess FEN before the React app installs a remote snapshot. OWNER still independently applies every requested move with `chess.js`; schema validation is not a substitute for authorization, turn checks or chess legality. Chat history is session-memory only (not persisted across OWNER reloads) and is capped at 25 entries to keep sync payloads bounded. Only the OWNER may supply history during synchronization; peers merge by message ID to tolerate live/history overlap. OWNER chat-history responses include an optional `hasActiveGame` status: `false` tells a reconnecting guest that the OWNER has no in-memory snapshot to restore, while leaving the guest's last-known board untouched. The optional field is backward-compatible with clients that ignore it. Any protocol evolution must be tested for old/new client behavior.
