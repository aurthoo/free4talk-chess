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
