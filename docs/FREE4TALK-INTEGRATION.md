# Free4Talk integration contract

This document summarizes the host contract used by this app. The official documents are authoritative; re-check them before protocol changes.

- [Integration Protocol](https://github.com/daoquangphuong/app-store/blob/main/Integration-Protocol.md)
- [Before You Start](https://github.com/daoquangphuong/app-store/blob/main/Before-You-Start.md)
- [Publishing Guide](https://github.com/daoquangphuong/app-store/blob/main/Publish.md)

## Message handshake

The app listens for `message` events and accepts them only when `event.source === window.parent` and `event.origin === 'https://www.free4talk.com'`. After registering the listener, it sends `{ cmd: 'READY' }` once to that exact origin. Free4Talk's initialization order is `ME`, `PARTICIPANT_LIST`, `DISPLAY_MODE`, then final `READY`. Do not enable gameplay before that final host `READY`.

## Host events

- `ME`: `{ id, role }`, where role is `OWNER` or `GUEST`.
- `PARTICIPANT_LIST`: only participants who opened this External App and completed READY; it is not the whole voice-room roster.
- `DISPLAY_MODE`: `NORMAL` or `MINIMIZED`. Mute all audio in minimized mode; continue running.
- `READY`: host initialization complete.
- `MESSAGE`: forwarded app payload; identify sender using the outer `from` field.

## Sending app messages

Use the documented envelope:

```js
window.parent.postMessage({
  cmd: 'MESSAGE',
  protocol: 'TCP',
  to: 'participant-id', // or IDs joined with |
  data: { type: 'YOUR_APP_MESSAGE' }
}, 'https://www.free4talk.com');
```

Use TCP for game moves, state synchronization, and chat because these require reliable ordered delivery. UDP is best-effort and is not appropriate for authoritative chess actions.

## Privacy and policy

- Participant IDs are temporary and room-scoped; never treat them as account IDs.
- No external authentication, login, or registration that requests personal information.
- No ads, paid functionality, virtual goods, subscriptions, payments, or monetization.
- Do not collect personal information, fingerprint, or track users across rooms/sessions.
- Use the official profile iframe for names and avatars; do not scrape user profile data.
- Keep communication frequency and payload size reasonable. Free4Talk may chunk messages around 16 KB, but apps should not depend on oversized payloads.

## Lifecycle

The OWNER manages shared app state. Free4Talk does not guarantee automatic ownership transfer if the OWNER closes the app. Handle owner departure by showing a clear waiting/restart state rather than silently electing a new owner or allowing competing authorities.
