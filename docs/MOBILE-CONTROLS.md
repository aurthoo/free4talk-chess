# Mobile game controls

The mobile action drawer is intentionally limited to the active game surface and appears only at compact viewport widths.

## Interaction rules

- The collapsed trigger is at least 44px high and exposes its expanded state with `aria-expanded`.
- Draw offers can be accepted when the opponent has offered one.
- Undo is available only to the OWNER and only when at least one move exists.
- Resignation requires an explicit second confirmation; the player can cancel and continue.
- Rematch is offered after a finished game and follows the existing OWNER/request authorization rules.
- Desktop continues to use the existing sidebar controls; the mobile drawer is hidden outside the compact breakpoint.
- The drawer does not replace Free4Talk's host controls or alter move authorization.

## Validation

Source-contract tests verify the accessible trigger, confirmation flow, action wiring, OWNER-only undo, and compact CSS breakpoint. Test in the actual embedded room on iOS Safari and Android Chrome to confirm the drawer does not overlap the host's own controls and remains reachable with the on-screen keyboard closed.


## New-game setup on mobile

The waiting-room setup is presented as a compact disclosure beneath the primary game surface rather than as a full desktop sidebar card.

- Room and Stockfish modes reuse the existing `mode`, `clockMinutes`, and `startGame` state/actions.
- Room opponents are derived from currently connected GUEST participants; the OWNER-only start action is disabled until the host is ready and a valid opponent is present.
- The selected participant ID is passed to the existing start action, which revalidates that the participant is still connected before creating the game.
- Time controls remain the existing supported 1, 3, 5, 10, and 15 minute presets.
- The sheet uses a 44px minimum touch target and exposes its expanded state to assistive technology.
- The desktop setup card remains unchanged and is hidden only at the compact mobile breakpoint.
