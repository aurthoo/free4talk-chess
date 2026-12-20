# Product roadmap

Priorities are ordered by correctness and multiplayer reliability, not by visual novelty. A roadmap item is not a shipped feature until its acceptance criteria and tests pass.

## P0 — Multiplayer correctness

**Tooling note:** TypeScript is pinned to 6.0.3 because the configured `typescript-eslint` release does not support TypeScript 7. The repository's existing formatting debt spans multiple untouched files; formatting is reported as non-blocking while it is cleaned up.

**Progress in develop:** Added typed message/snapshot validation, revision-bearing move requests, owner-side authorization for sender/turn/game/revision/result/replay checks, bounded request-ID retention, and explicit rejection messages. This is a first P0 slice, not completion. Guest actions now carry revisions and request IDs; OWNER authorization rejects non-players, stale/duplicate actions, invalid draw transitions, resignation after game end, and rematches before completion. Added explicit owner-availability handling: guests cannot move or send game actions while the original OWNER is absent, receive a waiting notice, and synchronize again when the OWNER returns. No automatic OWNER transfer is performed. Extracted resignation, draw-offer, draw-acceptance and rematch eligibility into pure transition functions. Added an in-memory two-peer simulation test for authoritative state convergence and duplicate rejection. Added a snapshot-install gate for late join/reconnect: only the OWNER may synchronize; same-game snapshots must advance revision; a different game must have a newer update timestamp. Added regression simulations for first join, reconnect, duplicate/stale delivery and old-game replay. Added deterministic two-peer legal-move simulations covering White-owner moves followed by Black-guest requests, multi-ply FEN/PGN/SAN convergence, duplicate replay, spectator rejection, stale-revision rejection and untrusted snapshot rejection. Added bounded OWNER-held chat history sync for late join/reconnect, deduplicating live/history overlap and rejecting non-OWNER history. Extracted pure guest OWNER-return recovery and participant-authorized OWNER sync-response policies; guests now see an explicit synchronizing state when the original OWNER returns. OWNER sync responses now include an optional backward-compatible active-game status; if the OWNER restarted without an in-memory snapshot, guests are told no game was restored and keep their last-known board locally without promoting it to authoritative state. Added device-local OWNER snapshot recovery: the latest room snapshot is age-bounded and restored only for the same temporary OWNER ID when both game participants are present in the current app participant list; the OWNER republishes the recovered revision, and guest clients remain request-only. Added focused tests for OWNER absence/return, unknown requester rejection, current snapshot response, bounded history and stale/non-OWNER snapshot rejection. Real two-client verification exposed board-orientation and Black-turn concerns; local board orientation now follows the assigned player color, and move submission explicitly checks that the local player's color matches the FEN turn. Added a regression test for a legal Black guest move after White's opening. The user has completed a live two-client Free4Talk room test and confirmed multiplayer operation, including the corrected board orientation and Black moves. Added a behavioral fake-host-window harness that runs the production bridge implementation through actual message dispatch, strict source/origin checks, handshake ordering, participant initialization sequence, transport envelopes and cleanup. Added handler-level recovery coverage for the guest waiting state, original OWNER return, targeted SYNC_REQUEST, OWNER-only state response, bounded chat-history recovery and stale/non-OWNER snapshot rejection. Guest UI now explicitly transitions from OWNER-unavailable to synchronizing when the original OWNER returns. Remaining P0 work is to continue regression coverage for host reconnect/late-join edge cases and repeat live verification after material protocol changes.

- Extract the game rules and multiplayer state transitions from the React component into typed modules.
- Define a versioned, runtime-validated message schema with request IDs, state revisions, game/session IDs, payload limits and explicit rejection reasons.
- Add idempotency and stale-state handling for repeated/reordered actions; never trust client clocks or client legality claims.
- Add owner-disconnect handling and explicit session restart/recovery UX consistent with Free4Talk's no-auto-owner-transfer behavior.
- Add deterministic integration tests for two peers, late join, duplicate messages, stale snapshots and malformed payloads.
- [x] Exercise Exercise the production bridge lifecycle with a deterministic host-window harness (source/origin, READY ordering, host initialization sequence, MESSAGE envelopes and cleanup).

## Architecture refactoring progress

**Completed in develop:** Extracted Chessground rendering/presentation, the game sidebar, Stockfish lifecycle, game clock, local statistics, room chat, snapshot/audio/name utilities, the Free4Talk bridge lifecycle plus inbound host/peer message routing, OWNER-aware start/undo/resign/draw/rematch actions, move selection/promotion, SAN-based opening recognition, and analysis/training/statistics tab presentation into focused components, hooks and modules. `App.tsx` now delegates host integration through `useFree4TalkSession`. Session callbacks are defined by a typed `SessionHandlers` contract, host event payloads enter as `unknown` and are narrowed before use, and game actions receive direct typed callbacks instead of a dynamic `any` handler ref. Extracted inbound host/peer routing into `src/free4talk/messageRouter.ts`, leaving `useFree4TalkSession` responsible for bridge lifecycle and cleanup. The dispatcher now delegates host events, synchronization, moves, game actions chat and notices/rejections to focused handlers under `src/free4talk/handlers/`; each family keeps its own authorization checks and is guarded by architecture tests. Extracted snapshot installation, revisioned OWNER state publication, move commits, flag-fall settlement and move-result transitions into `useGameSession`; `App.tsx` now composes the game-session hook with the clock, move controller and action hooks. Continue reducing app orchestration without changing OWNER authority or the documented host protocol.

## P1 — Core chess experience

- Improve responsive layout, keyboard accessibility, focus states, reduced-motion support and touch hit targets.
- Add configurable time controls and increment, clear timeout handling, and consistent clock synchronization.
- Improve game setup/challenge UX without implying a direct invitation API exists in Free4Talk.
- Add move annotations, board coordinates, last-move/check highlights, sound controls and accessible promotion selection.
- Add PGN import/export validation and robust local game-history management.

## P2 — Variant-capable architecture

- Select and integrate a variant-aware rules library behind a typed `ChessRulesAdapter`.
- Version snapshots to include variant ID and variant-specific state; validate all variant moves on OWNER.
- Implement Chess960 first, then Crazyhouse (pockets/drop UI), then Three-check (check counters and terminal condition).
- Implement variant-aware FEN/PGN serialization, promotion/drop interactions and replay.
- Test edge cases on both clients before exposing any variant in the setup menu.
- Stockfish analysis must be enabled only for positions/variants the bundled engine actually supports.

## P3 — Analysis and learning

- Add move-by-move analysis with evaluations and principal variations where supported.
- Add opening explorer/recognition only with a documented data source and offline fallback.
- Add puzzle progression, hints, and local progress summaries.
- Clearly label all rating/statistics as device-local unless a compliant, privacy-reviewed backend is intentionally introduced.

## P4 — Community features

- Tournament rooms, Swiss/pairing support, standings and round management require an explicit host/session design and reliable state recovery.
- Spectator synchronization and safe late-join replay.
- Optional game review sharing without exposing personal account information.

## Not in scope under current App Store policy

Login/registration requiring personal information, user tracking/fingerprinting, advertisements, paid features, subscriptions, payments, virtual goods, or monetization.
