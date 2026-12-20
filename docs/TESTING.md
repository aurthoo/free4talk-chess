# Testing and release checklist

## Requirements

- Node.js 24 (the supported runtime in `package.json`).
- pnpm 9.15.0 (Corepack/package-manager pin).

```bash
corepack enable
corepack prepare pnpm@9.15.0 --activate
pnpm install
pnpm lint
pnpm format:check
pnpm test
pnpm build
```

The Node built-in test runner also executes the production Free4Talk bridge against a fake host window, verifying listener-before-READY ordering, one-time handshake, exact parent source/origin filtering, malformed-message rejection, ME → PARTICIPANT_LIST → DISPLAY_MODE → final READY delivery, outgoing TCP/UDP envelopes, recipient joining and listener cleanup. It also guards frontend module boundaries, including the Chessground component lifecycle and board/player-color separation. It covers standard chess rules, Free4Talk bridge source/origin/handshake invariants, runtime validation of app messages and snapshots, owner-side authorization of revisioned move and game-action requests, pure game-action transitions, OWNER-aware game-action orchestration boundaries, typed session-handler contracts, host-event payload narrowing, the thin inbound dispatcher and independent host/sync/move/action/chat/notice handler boundaries, including outer-sender authority, OWNER/participant authorization, and game/revision-bound notices, minimized-mode audio gating, `useGameSession` snapshot/revision/OWNER-authority boundaries, and deterministic two-peer simulations covering White-owner moves, Black-guest requests, multi-ply snapshot convergence, duplicate replay, spectator rejection and untrusted snapshot rejection. Recovery-policy tests cover OWNER disappearance/return, targeted guest SYNC_REQUEST selection, participant authorization, OWNER state response, bounded chat-history recovery, explicit OWNER-restart-without-snapshot status, preservation of the guest's last-known snapshot, and stale or non-OWNER snapshot rejection. OWNER persistence tests cover local round-trip, same-OWNER and current-room participant binding, expiry, malformed data, future timestamps and non-room exclusion; architecture guards ensure the host/sync handlers use these policies. The current repository has pre-existing Prettier violations across multiple untouched files; CI reports formatting separately without blocking tests/build while that baseline is cleaned up. The chess-rules suite also includes corrected en-passant and promotion fixtures for `chess.js` 1.4.0. The injectable bridge harness exercises real production bridge behavior without a browser; it does not replace a built-browser iframe test or a real Free4Talk session.

## Local development

```bash
pnpm dev
```

The local app can render without a Free4Talk parent, but room multiplayer cannot be fully verified outside the host iframe. Do not weaken origin checks to make local development appear connected.

## Two-client Free4Talk test

Use two separate Free4Talk accounts in the same room. Enable Developer Mode by adding `?app-store-dev=true` to the room URL, add the developer app through App Store → Add New App, then open the app on both clients.

- [ ] Both clients complete the host handshake and see the same participant/session state.
- [ ] Only the OWNER can start a shared game and publish authoritative state.
- [ ] Guest can request a legal move; owner validates and broadcasts it.
- [ ] White and Black clients see their own assigned color at the bottom of the board; spectators use the default White orientation.
- [ ] After White's opening move, the Black guest can move a legal black piece; both clients converge on the same FEN and turn.
- [ ] Out-of-turn, illegal, malformed, duplicate, stale-revision and non-player move requests are rejected.
- [ ] Both clients converge on identical FEN, turn, move list, clocks and result after each accepted action.
- [ ] Captures, castling, en passant, promotion, checkmate and draw rules work from both player perspectives.
- [ ] Draw offer/acceptance, resignation, rematch and undo follow owner-authoritative rules.
- [ ] Forged draw notices from guests, non-player offerers, wrong games and stale revisions are ignored.
- [ ] Late app join receives the OWNER's current state when no local game exists.
- [ ] Reconnect accepts only a newer revision for the same game or a newer game timestamp; duplicate, delayed and replayed snapshots cannot roll state backwards.
- [ ] OWNER closing and reopening the app with both game participants present restores the latest local room snapshot and republishes it; the saved remaining clock resumes without charging offline time.
- [ ] A stored OWNER snapshot is not restored for another OWNER, a different/incomplete participant roster, malformed data or a record older than 30 days.
- [ ] OWNER closing the app does not silently elect competing owners; guests see a clear unavailable/waiting state and cannot submit moves/actions until the original OWNER returns.
- [ ] Spectators cannot submit moves or player-only actions.
- [ ] Chat messages are bounded, rendered as text (not HTML), and delivered to intended participants.
- [ ] A late join/reconnect receives the OWNER's bounded chat history; repeated live/history delivery does not duplicate messages.
- [ ] Non-OWNER chat-history responses and malformed/oversized history payloads are ignored.
- [ ] `MINIMIZED` mutes all app audio; returning to `NORMAL` restores user-enabled audio only.
- [ ] PGN copy/download works and exported PGN reopens in a standard chess viewer.
- [ ] Stockfish worker and WASM load from the deployed GitHub Pages subpath.
- [ ] Desktop drag/drop, mobile tap-to-move, promotion UI, board resize and narrow iframe layouts work.
- [ ] No login, personal-data collection, tracking, ads, payments or paid features are present.

## Release verification

- [ ] Clean dependency installation succeeds with the pinned Node/pnpm versions.
- [ ] `pnpm lint`, `pnpm format:check`, `pnpm test` and `pnpm build` pass.
- [ ] Build produces `dist/index.html`, `dist/icon.png`, and Stockfish assets.
- [ ] `icon.png` is exactly 48 × 48 PNG.
- [ ] Preview `dist/` with a non-root base path to catch broken relative asset URLs.
- [ ] Test the built app inside Free4Talk Developer Mode with two clients.
- [ ] Review the current official Before You Start, Integration Protocol and Publishing Guide.
- [ ] Confirm README/changelog accurately describe implemented features only.


## Architecture extraction checks

The architecture regression suite verifies that `App.tsx` delegates analysis, training and statistics presentation to `FeatureTabs`, and delegates move selection and promotion to `useMoveController`, that guest moves remain OWNER-routed and local turn/color checks are retained, and that opening recognition remains a pure utility. The opening utility has direct tests for recognized, incomplete and unknown lines.


The game-session architecture regression also verifies that validated snapshot installation, revision advancement, OWNER-only state publication, move commits and clock settlement remain in `useGameSession` rather than drifting back into `App.tsx`.
