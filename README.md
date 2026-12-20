# Free4Talk Chess

A browser-based chess app built for the **Free4Talk App Store External App iframe**. Play standard chess with another participant in the same Free4Talk room or against the bundled Stockfish engine.

> **Current scope:** standard chess is playable. Chess960, Crazyhouse and Three-check are roadmap items and are not exposed as playable variants yet. Room ratings and game records are stored locally in the current browser; they are not Free4Talk account ratings or synchronized profiles.

## Features

- Interactive Chessground board with real piece artwork, drag-and-drop and tap-to-move.
- Standard chess rules through `chess.js`: legal moves, captures, castling, en passant, promotion, check, checkmate, stalemate and draws.
- Free4Talk room multiplayer using the documented parent-window handshake and TCP app messages.
- Revision-aware owner-side move and game-action authorization with duplicate/stale/unauthorized request rejection, covered by deterministic two-peer simulations, late-join/reconnect recovery tests and behavioral Free4Talk bridge tests.
- OWNER-authoritative game state: guest move requests are validated by the OWNER before broadcast. The OWNER's latest room snapshot is stored locally and can be restored after reload when the same OWNER and both game participants are present; guests never promote local state to authority.
- Room participant selection, spectator view, draw offer/accept, resignation, rematch and room chat.
- Player clocks, move history, board orientation/themes, sound controls and PGN copy/download.
- Local Stockfish 19 single-threaded WASM engine for computer play and position analysis.
- Training panel and device-local game statistics.

## Tech stack

- React 19, TypeScript, Vite 8
- Chessground 10, `chess.js` 1.4
- Stockfish 19 lite single-threaded WASM
- Free4Talk `postMessage` bridge
- Node's built-in test runner, ESLint, Prettier

## Requirements

- Node.js 24 (see `engines` in `package.json`)
- pnpm 9.15.0 (pinned in `packageManager`)

Enable Corepack if needed, then install dependencies:

```bash
corepack enable
corepack prepare pnpm@9.15.0 --activate
pnpm install
```

## Development

```bash
pnpm dev
```

Vite starts the local development server. The chess UI can be previewed outside Free4Talk, but host handshake, participant discovery and room multiplayer require the actual Free4Talk iframe.

## Quality checks

```bash
pnpm lint
pnpm format:check
pnpm test
pnpm build
```

Useful focused commands:

```bash
pnpm test:rules
pnpm test:contract
pnpm lint:fix
pnpm format
```

## Free4Talk integration

The official App Store repository is authoritative for app requirements and host behavior:

- [App Store repository](https://github.com/daoquangphuong/app-store)
- [Integration Protocol](https://github.com/daoquangphuong/app-store/blob/main/Integration-Protocol.md)
- [Before You Start](https://github.com/daoquangphuong/app-store/blob/main/Before-You-Start.md)
- [Publishing Guide](https://github.com/daoquangphuong/app-store/blob/main/Publish.md)

The bridge accepts host messages only when both `event.source === window.parent` and `event.origin === 'https://www.free4talk.com'`. It registers its listener before sending the one-time `{ cmd: 'READY' }` message and waits for the host's final `READY` before enabling room interactions. App-to-app messages use the documented `MESSAGE` envelope and TCP for reliable game state and moves.

Inbound host, synchronization, move, game-action and chat messages are routed through focused, independently testable handlers. The Free4Talk OWNER is the only authority for room-game state. Guests send requests; the OWNER validates chess legality and broadcasts accepted snapshots. The app does not assume automatic owner transfer. Participant IDs are temporary room-scoped IDs, not account identities. Read [docs/FREE4TALK-INTEGRATION.md](docs/FREE4TALK-INTEGRATION.md) before changing this behavior.

## Architecture and roadmap

- [Architecture](docs/ARCHITECTURE.md)
- [Product roadmap](docs/ROADMAP.md)
- [Testing and release checklist](docs/TESTING.md)
- [Variant engine migration plan](VARIANT-ENGINE-MIGRATION.md)
- [AI agent instructions](AGENTS.md)
- [Code quality tooling](docs/QUALITY-TOOLS.md)
- [Contributing guide](CONTRIBUTING.md)
- [Third-party notices](THIRD_PARTY_NOTICES.md)

## GitHub Pages deployment

The Vite config uses `base: './'` so static assets work from a GitHub Pages project subpath. The deploy workflow builds `dist/` and publishes it using GitHub Pages Actions.

1. Push the repository to GitHub with the intended default branch set to `main`.
2. In repository Settings → Pages, select GitHub Actions as the deployment source.
3. Push to `main` or run the workflow manually.
4. Verify the published `index.html`, `icon.png`, and `engine/` worker/WASM assets.
5. Test inside Free4Talk Developer Mode with two separate clients before submitting the app listing.

## Free4Talk listing notes

The listing name must meet the App Store's current length limit, and the listing description must accurately describe the shipped app. Suggested listing copy (verify current publishing requirements before submission):

- **Name:** Chess
- **Description:** Play live chess with people in your Free4Talk room or challenge Stockfish.

## Licensing

Review `THIRD_PARTY_NOTICES.md` and the licenses of all distributed dependencies, especially Stockfish (GPL-3.0), before publishing or redistributing builds.
