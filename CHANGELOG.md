## Unreleased

- Added device-local OWNER room-snapshot recovery. The latest validated room snapshot is age-bounded and bound to the temporary OWNER ID; restore requires the same OWNER and both game participants in the current app roster. Restored state is revision-advanced and republished to guests, with the clock resuming from its saved remaining time. Added storage and architecture regression tests; guest clients never persist or restore OWNER authority.

- Added an optional `hasActiveGame` field to OWNER chat-history sync responses. Guests now distinguish a restored game from an OWNER restart with no in-memory snapshot, receive a clear recovery notice, and retain their last-known board without treating it as authoritative. Added recovery and architecture regression coverage.

- Improved guest recovery feedback when the original OWNER returns: the unavailable notice now transitions to an explicit synchronization state before requesting the latest authoritative snapshot. Extracted pure recovery policies and added tests for OWNER absence/return, participant-authorized state responses, bounded chat-history recovery, and stale/non-OWNER snapshot rejection.

- Made the Free4Talk bridge accept an injectable host-window boundary while preserving the browser `window` default. Added behavioral fake-host tests against the production bridge for listener-before-READY ordering, one-time handshake, strict parent source/origin filtering, malformed events, host initialization order, TCP/UDP envelopes and cleanup.
- Corrected the multi-ply peer simulation to assert the actual stale-revision rejection precedence when a replay arrives after the game revision has advanced.

- Split inbound Free4Talk routing into focused host, synchronization, move, game-action, chat and notice/rejection handlers; `messageRouter.ts` is now a thin ordered dispatcher. Each handler owns its sender/role/revision authorization boundary, with architecture regression coverage. `useFree4TalkSession` remains responsible for bridge setup, READY and cleanup only.

- Extracted validated snapshot installation, revisioned OWNER-authoritative state publication, move commits, clock settlement and move-result transitions into `features/game/hooks/useGameSession.ts`. Added architecture regression checks to keep game-session orchestration out of `App.tsx`.

- Extracted Free4Talk host lifecycle and inbound message routing into `free4talk/useFree4TalkSession.ts`; the app now delegates handshake, participant updates, peer synchronization, move/action authorization and chat recovery routing to the session hook. Added architecture regression coverage for this boundary while retaining strict source/origin checks in the bridge.
- Extracted the Chessground lifecycle into `features/game/components/GameBoard.tsx`, board presentation into `GameBoardPanel.tsx`, and match/sidebar UI into `GameSidebar.tsx`. Moved Stockfish, game-clock, local-statistics and chat orchestration into focused hooks, and extracted snapshot, audio and participant-name helpers.

- Automatically orient each player's board to their assigned color, default spectators to White, and guard move submission against local-color/FEN-turn mismatches. Add a regression test for a legal Black guest move after White's opening.

- Bind draw-offer notices to the active game and revision, require the sender to be the current OWNER, and ignore notices with invalid player identities.

- Extract game-action state transitions into deterministic pure functions and cover a two-peer authoritative state-convergence flow.
- Show an explicit OWNER-unavailable state and disable guest move/action requests until the original OWNER returns; never elect a replacement.
- Correct existing en-passant and pawn-promotion fixtures so they use `chess.js`'s actual empty-square return value and a legal king position.
- Pin TypeScript 6.0.3 to restore compatibility with the configured `typescript-eslint` release.
- Refactor render-time ref access in the app and training panel so the current React Hooks lint rules pass.
- Require revisioned, idempotent game-action requests and validate guest resignation, draw-offer, draw-acceptance and rematch requests on the OWNER.
- Reject invalid action transitions and report rejection reasons to the requesting client.

# Changelog

## 0.3.1 — Playable standard chess and multiplayer baseline

- Real Chessground board and standard-chess rules via chess.js.
- Free4Talk owner-authoritative multiplayer, clocks, chat, draw/resign/rematch, spectator view and Stockfish integration.
- PGN clipboard copy and file download.
- Added multiplayer reliability, protocol verification and variant migration notes.

## 0.3.2 — Developer docs and automated test foundation

- Added architecture, integration, testing, roadmap, contribution and variant migration documentation.
- Added initial automated standard-chess rules tests and Free4Talk protocol contract guard tests using Node's built-in test runner.
- Added VS Code spelling dictionary and multiplayer reliability notes.

> Automated test coverage is an initial safety net, not a replacement for two-client browser testing in Free4Talk Developer Mode.

## [0.3.3] - 2026-12-20

### Added
- Runtime validation for versioned app messages and standard-chess game snapshots, including bounded fields and FEN validation.
- ESLint flat configuration, Prettier configuration, EditorConfig, and VS Code recommendations/settings/launch/tasks.
- AI-agent guidance in `AGENTS.md` and `docs/AI-AGENTS.md`.
- CI workflow for lint, formatting, tests and production build.
- Expanded README, architecture and testing documentation.

### Changed
- Remote snapshots are validated before installation.
- Processed move request IDs are evicted oldest-first at the size limit instead of clearing the full deduplication set.
- Deployment installs dependencies without frozen-lockfile enforcement because this environment could not regenerate the pnpm lockfile after adding tooling dependencies.

### Verification
- Not verified in this build environment: Node.js 24 and pnpm 9.15.0 are not available, and registry access failed. Run the full quality-check commands in `docs/TESTING.md` after installing the pinned toolchain.
