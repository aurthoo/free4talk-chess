# Mobile and embedded-room UX

## Design priority

Free4Talk Chess is an embedded room activity, not a standalone mobile dashboard. The chessboard and the two player/clock strips are the primary interface. Host room controls and participant/video surfaces belong to Free4Talk and must not be duplicated inside the game.

## Compact layout

- Keep the board centered and size it to the smaller of the available width and available viewport height.
- Keep opponent and local player identity/clock strips immediately adjacent to the board.
- Keep turn/result feedback directly below the board.
- Keep the existing Play, Analysis, Training and My stats navigation compact.
- Keep setup or active-match actions available in the sidebar.
- Move history, room participants and room chat are secondary and use native disclosure controls so they do not consume the initial mobile viewport.
- Respect safe-area insets and dynamic viewport units; avoid fixed device-specific dimensions.
- Use system fonts to avoid an external font request in the embedded experience.

## Input and accessibility

- Preserve Chessground's drag and tap-to-move interaction.
- Keep controls large enough to tap, provide visible focus states, and retain keyboard-operable buttons/selects.
- Do not require orientation locking or device sensors to play chess.
- Board orientation follows the assigned player color by default; the manual flip remains an optional visual preference and must not change move authorization.

## Responsive validation

Review at 320px, 360px, 375px, 390px, 768px, 1024px and desktop widths, in portrait and landscape. Verify:
- No horizontal page overflow.
- Board and player strips remain visible without the sidebar pushing the board offscreen.
- Secondary panels can be expanded and collapsed.
- Promotion controls remain reachable.
- Touch moves and tap-to-move both work in the actual Free4Talk iframe.
- Minimized host display mode still hides the full game surface.

Automated source-contract tests protect the compact layout rules. Physical-device testing inside Free4Talk remains required for final interaction validation.
