# Variant rules engine migration

The requested Chess960, Crazyhouse and Three-check variants cannot safely be enabled by changing only the starting FEN or adding UI labels. The current authoritative rules engine is chess.js, which validates standard chess only.

A proper implementation should replace the authoritative move/rules layer with a variant-aware rules library such as chessops, which documents support for Chess960, Crazyhouse and Three-check:
https://github.com/niklasf/chessops

Required migration work:
1. Define a versioned snapshot schema carrying `variant`, variant FEN, pockets, remaining-check counters, and Chess960 castling metadata.
2. Run all move validation on the Free4Talk OWNER using the selected variant ruleset.
3. Convert variant legal moves and drop destinations into Chessground `movable.dests` and drop configuration.
4. Update move requests to encode normal moves and drop moves without trusting client-provided legality.
5. Update PGN export/import and opening/game-history handling for variant headers and SAN.
6. Decide whether Stockfish supports the selected variant; disable standard Stockfish analysis where it does not.
7. Add two-client conformance tests for every variant, including edge cases (castling, en passant, promotion, pocket ownership, pawn-drop restrictions and third-check termination).
8. Preserve the documented Free4Talk TCP transport and owner-authoritative synchronization.

Do not enable these variants in production until all eight steps and browser integration tests pass.
