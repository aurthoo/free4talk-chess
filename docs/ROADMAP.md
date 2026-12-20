# Product roadmap

Priorities are ordered by correctness and multiplayer reliability, not by visual novelty. A roadmap item is not a shipped feature until its acceptance criteria and tests pass.

## P0 — Multiplayer correctness

**Progress in v0.3.3:** Added typed message/snapshot validation with bounded fields and canonical standard-chess FEN checks; remote snapshots are validated before installation, and processed request IDs now use bounded FIFO eviction rather than clearing the entire deduplication set. The full P0 scope remains open: game/session IDs and schema versioning, explicit rejection acknowledgements, extracted deterministic state transitions, owner-disconnect UX, and peer-level integration tests are still required.

- Extract the game rules and multiplayer state transitions from the React component into typed modules.
- Define a versioned, runtime-validated message schema with request IDs, state revisions, game/session IDs, payload limits and explicit rejection reasons.
- Add idempotency and stale-state handling for repeated/reordered actions; never trust client clocks or client legality claims.
- Add owner-disconnect handling and explicit session restart/recovery UX consistent with Free4Talk's no-auto-owner-transfer behavior.
- Add deterministic integration tests for two peers, late join, duplicate messages, stale snapshots and malformed payloads.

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
