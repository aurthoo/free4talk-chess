# v0.3.1 multiplayer reliability notes

This release builds on the supplied v0.3.0 project. The existing Free4Talk bridge contract is retained: exact parent origin and source checks, one READY notification, host READY gating in the app, TCP MESSAGE transport, and the existing F4T_CHESS message namespace.

## Current playable game

The standard chess mode is a real interactive board, not a static image. Chessground renders the pieces using the Cburnett piece-set stylesheet imported in `src/main.tsx`; `chess.js` validates legal moves, captures, castling, en passant, promotion, check, checkmate, stalemate, repetition and draw rules. Players move pieces by drag/drop or tap-select/tap-destination. Legal destinations are highlighted. The room owner validates guest move requests and publishes authoritative FEN/PGN snapshots.

## v0.3.1 improvements

- Keep the existing bridge message contract and participant identity checks.
- Track host READY in the bridge wrapper, while the application continues to wait for the host READY event before starting a game.
- Add direct PGN download in addition to copy-to-clipboard.
- Clarify participant challenge labels and playable standard-chess features.

## Variant status

Chess960, Crazyhouse and Three-check are not exposed as playable modes in this release. The existing chess.js rules engine is standard-chess-only for this app's current integration. Do not add variant selectors until the variant engine, FEN/PGN serialization, promotion/drop UI, castling and multiplayer snapshot validation are implemented together and tested on both clients.

## Verification

Run `pnpm install --frozen-lockfile` and `pnpm build` with Node 24 / pnpm 9.15.0. Then test in a real Free4Talk room with two separate accounts: normal moves both directions, illegal/out-of-turn requests, capture, castling, en passant, promotion, checkmate, draw offer/acceptance, resignation, rematch, late join, reconnect, minimized audio, PGN copy/download and mobile touch controls.
