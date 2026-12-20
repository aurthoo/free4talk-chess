# AI agent instructions — Free4Talk Chess

Read this file before editing. This repository is a Free4Talk App Store iframe app, not a standalone chess website.

## Required reading

1. `README.md` for setup and supported features.
2. `docs/ROADMAP.md` for priority and acceptance criteria.
3. `docs/ARCHITECTURE.md` and `docs/FREE4TALK-INTEGRATION.md` before touching runtime or protocol code.
4. `docs/TESTING.md` before adding or changing tests.
5. `CONTRIBUTING.md` for change and release expectations.

## Non-negotiable constraints

- The official Free4Talk App Store repository and Integration Protocol are authoritative: https://github.com/daoquangphuong/app-store
- Validate incoming `postMessage` events using BOTH `event.source === window.parent` and the exact `https://www.free4talk.com` origin.
- Register the listener before sending the one-time `{ cmd: 'READY' }` handshake. Do not enable room actions before the host's final `READY`.
- Use the documented `MESSAGE` envelope and TCP for authoritative game state, moves and chat. Never invent host commands or assume delivery semantics not documented by Free4Talk.
- The Free4Talk OWNER is the sole authority for room-game rules and state. Validate every move on OWNER; guests submit requests only.
- Never elect a replacement OWNER automatically. Free4Talk does not guarantee owner transfer.
- Participant IDs are temporary room-scoped identifiers, not account identities. Do not add login, tracking, fingerprinting, ads, payment, subscription or monetization features.
- `chess.js` currently implements standard chess only. Never expose Chess960, Crazyhouse or Three-check as playable until a variant-aware adapter, authoritative validation, serialization, UI and conformance tests are complete.
- Stockfish analysis is advisory and must never validate multiplayer moves. Preserve the same-origin single-threaded worker/WASM deployment model unless its hosting constraints are re-verified.
- Keep `base: './'` and verify worker/WASM asset paths for GitHub Pages subpaths.
- Preserve the Chessground piece CSS imports in `src/main.tsx`.

## Engineering workflow

- Make small, scoped changes and explain behavioral impact and failure modes.
- Prefer typed, pure modules over adding more protocol/rules logic to `src/App.tsx`.
- Treat all iframe messages and snapshots as untrusted input. Validate shape, lengths, numeric ranges, version, game ID and revision before use.
- Make request handling idempotent; reject duplicate, stale, out-of-turn, malformed and unauthorized actions.
- Do not trust client-supplied clocks, legality, player roles or results.
- Add tests for valid and invalid paths, replay/duplicate delivery, stale revisions and permission boundaries.
- Avoid adding runtime dependencies unless the benefit is clear and the lockfile is updated.
- Update README, changelog, roadmap and relevant docs when behavior changes. Never document planned work as shipped.

## Required verification

Run `pnpm lint`, `pnpm format:check`, `pnpm test` and `pnpm build` after changes. If Node/pnpm versions or network access prevent a check, report it explicitly; do not claim it passed. Host protocol changes also require the two-client Free4Talk Developer Mode checklist in `docs/TESTING.md`.
