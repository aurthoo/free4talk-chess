# Testing and release checklist

## Automated checks

Requirements: Node.js 24 and pnpm 9.15.0.

```bash
pnpm install --frozen-lockfile
pnpm test
pnpm test:rules
pnpm test:contract
pnpm build
```

The test suite uses Node's built-in `node:test` runner. Chess tests cover initial position, illegal moves, captures, castling, en passant, promotion, checkmate, stalemate, and insufficient material. Protocol contract tests guard origin/source validation, one-time READY, TCP message envelope, forwarded sender identity, host READY gating, and minimized audio behavior.

Contract tests include source-level assertions; they do not replace browser-level message simulation or a real Free4Talk session. Add behavior-level tests when bridge code is refactored.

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
- [ ] Out-of-turn, illegal, malformed, duplicate, stale-revision and non-player move requests are rejected.
- [ ] Both clients converge on identical FEN, turn, move list, clocks and result after each accepted action.
- [ ] Captures, castling, en passant, promotion, checkmate and draw rules work from both player perspectives.
- [ ] Draw offer/acceptance, resignation, rematch and undo follow owner-authoritative rules.
- [ ] Late app join receives the current state; reconnect behavior is explicit and does not fork the game.
- [ ] OWNER closing the app does not silently elect competing owners; guests see a clear unavailable/waiting state.
- [ ] Spectators cannot submit moves or player-only actions.
- [ ] Chat messages are bounded, rendered as text (not HTML), and delivered to intended participants.
- [ ] `MINIMIZED` mutes all app audio; returning to `NORMAL` restores user-enabled audio only.
- [ ] PGN copy/download works and exported PGN reopens in a standard chess viewer.
- [ ] Stockfish worker and WASM load from the deployed GitHub Pages subpath.
- [ ] Desktop drag/drop, mobile tap-to-move, promotion UI, board resize and narrow iframe layouts work.
- [ ] No login, personal-data collection, tracking, ads, payments or paid features are present.

## Release verification

- [ ] `pnpm install --frozen-lockfile` succeeds from a clean checkout.
- [ ] `pnpm test` passes.
- [ ] `pnpm build` succeeds and produces `dist/index.html`, `dist/icon.png`, and Stockfish assets.
- [ ] `icon.png` is exactly 48 × 48 PNG.
- [ ] Preview `dist/` with a non-root base path to catch broken relative asset URLs.
- [ ] Test the built app inside Free4Talk Developer Mode with two clients.
- [ ] Review the current official Before You Start, Integration Protocol and Publishing Guide.
- [ ] Confirm README/changelog accurately describe implemented features only.
