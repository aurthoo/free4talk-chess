# Changelog

## 0.3.1 — Playable standard chess and multiplayer baseline

- Real Chessground board and standard-chess rules via chess.js.
- Free4Talk owner-authoritative multiplayer, clocks, chat, draw/resign/rematch, spectator view and Stockfish integration.
- PGN clipboard copy and file download.
- Added multiplayer reliability, protocol verification and variant migration notes.

## 0.3.2 — Developer docs and automated test foundation

- Expanded README with setup, feature status, App Store requirements and quality commands.
- Added AI-agent instructions, architecture, integration, testing, roadmap, contribution and security documentation.
- Added automated standard chess rules tests and Free4Talk protocol contract guard tests using Node's built-in test runner.
- Added separate test scripts and made CI install dependencies from the frozen pnpm lockfile and run tests before deployment.

> Automated test coverage is an initial safety net, not a replacement for two-client browser testing in Free4Talk Developer Mode.
