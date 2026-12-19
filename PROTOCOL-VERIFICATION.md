# Free4Talk Integration Protocol verification

The bridge in `src/free4talk/protocol.ts` was checked against the current
`Integration-Protocol.md` from the Free4Talk app-store repository.

Verified requirements:
- `PARENT_ORIGIN` is `https://www.free4talk.com`.
- Incoming messages are accepted only when both `event.source === window.parent`
  and `event.origin === PARENT_ORIGIN`.
- The listener is registered before the app sends `{ cmd: 'READY' }`.
- The bridge sends READY only once.
- Host initialization messages are `ME`, `PARTICIPANT_LIST`, `DISPLAY_MODE`,
  followed by the final `READY`.
- The app enables game creation and room chat only after that final READY.
- App data uses `cmd: 'MESSAGE'`, `protocol: 'TCP'`, `to`, and `data`.
- The sender is read from the forwarded `message.from` field.
- The app suppresses move sounds when display mode is `MINIMIZED`.

Reference:
https://github.com/daoquangphuong/app-store/blob/main/Integration-Protocol.md

The application-specific `F4T_CHESS` payload types are private to this app;
they do not introduce undocumented Free4Talk host commands.
