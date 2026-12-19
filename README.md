# Free4Talk Chess

A static React + TypeScript chess app designed for the Free4Talk External App iframe.

## Stack

- React + Vite + TypeScript
- Chessground for the board UI
- chess.js for legal chess rules, FEN and PGN
- Stockfish.js 19 lite single-threaded WASM worker for local browser AI
- Free4Talk `postMessage` bridge for room communication

## Local development

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
npm run preview
```

The Vite `base: './'` setting supports GitHub Pages project paths.

## Free4Talk protocol

The bridge validates both `event.source === window.parent` and
`event.origin === 'https://www.free4talk.com'`, registers the listener before
sending `READY`, handles `ME`, `PARTICIPANT_LIST`, `DISPLAY_MODE`, `READY`,
and `MESSAGE`, and uses TCP for game actions and state synchronization.

The Free4Talk OWNER is authoritative. Guests send move requests; the OWNER
validates moves with chess.js and broadcasts the resulting FEN/PGN snapshot.
The incoming Free4Talk `from` field is used as sender identity.

## Important first-release notes

1. Free4Talk does not transfer OWNER status automatically. If OWNER leaves,
   the room game becomes unavailable; participants should end that session
   and reopen the app under a new OWNER.
2. `PARTICIPANT_LIST` only contains users who opened this app and sent READY.
3. Participant IDs are temporary room-scoped IDs, not account identities.
4. Stockfish is loaded locally from the `stockfish` npm package. Verify the
   generated worker/WASM assets in the deployed build and test in the actual
   Free4Talk iframe before submitting.
5. This starter includes the core protocol and chess interaction. A production
   review should still add stronger clock snapshot reconciliation, draw-offer
   state, guest move acknowledgements, and browser compatibility testing.
6. Stockfish is GPL-3.0. Review and comply with its license and distribution
   requirements before publishing.

## GitHub Pages

1. Create a public repository, e.g. `free4talk-chess`.
2. Push this project to the `main` branch.
3. In GitHub, open **Settings → Pages** and select **GitHub Actions** as the build
   and deployment source.
4. Push to `main`; `.github/workflows/deploy.yml` builds and deploys `dist/`.
5. Confirm the public Pages URL works and that `index.html` and `icon.png` are
   available at the app root.
6. In a Free4Talk room, enable Developer Mode using
   `?app-store-dev=true`, add the app, and test with two accounts/devices.

## Free4Talk listing submission

The publishing guide requires a public repository, GitHub Pages, root
`index.html`, a 48×48 `icon.png`, app name (max 20 characters), description
(max 150 characters), repository details and contact email. Submit the
publishing request to `free4talk.help@gmail.com` after testing and review.

Suggested listing:
- Name: `Chess`
- Description: `Play live chess with people in your Free4Talk room or challenge Stockfish.`
