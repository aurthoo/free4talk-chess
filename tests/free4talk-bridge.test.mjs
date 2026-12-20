import test from 'node:test';
import assert from 'node:assert/strict';
import { Free4TalkBridge, PARENT_ORIGIN } from '../src/free4talk/protocol.ts';

class FakeHostWindow {
  listeners = new Set();
  sent = [];
  operations = [];
  parent = {
    postMessage: (message, origin) => {
      this.operations.push('postMessage');
      this.sent.push({ message, origin });
    },
  };

  addEventListener(type, listener) {
    assert.equal(type, 'message');
    this.operations.push('addEventListener');
    this.listeners.add(listener);
  }

  removeEventListener(type, listener) {
    assert.equal(type, 'message');
    this.operations.push('removeEventListener');
    this.listeners.delete(listener);
  }

  dispatch({ source = this.parent, origin = PARENT_ORIGIN, data }) {
    const event = { source, origin, data };
    for (const listener of this.listeners) listener(event);
  }
}

test('bridge registers before READY and emits the handshake only once', () => {
  const host = new FakeHostWindow();
  const bridge = new Free4TalkBridge(host);

  bridge.ready();
  bridge.ready();

  assert.deepEqual(host.operations, ['addEventListener', 'postMessage']);
  assert.deepEqual(host.sent, [{ message: { cmd: 'READY' }, origin: PARENT_ORIGIN }]);
  bridge.destroy();
});

test('bridge ignores messages from another window, another origin and malformed envelopes', () => {
  const host = new FakeHostWindow();
  const bridge = new Free4TalkBridge(host);
  const received = [];
  bridge.subscribe(message => received.push(message));

  host.dispatch({ source: {}, data: { cmd: 'ME' } });
  host.dispatch({ origin: 'https://free4talk.com', data: { cmd: 'ME' } });
  host.dispatch({ data: null });
  host.dispatch({ data: { cmd: 42 } });

  assert.deepEqual(received, []);
  assert.equal(bridge.isHostReady, false);
  bridge.destroy();
});

test('bridge forwards host initialization in order and marks ready only on final READY', () => {
  const host = new FakeHostWindow();
  const bridge = new Free4TalkBridge(host);
  const received = [];
  bridge.subscribe(message => received.push(message));

  host.dispatch({ data: { cmd: 'ME', data: { id: 'owner-1', role: 'OWNER' } } });
  assert.equal(bridge.isHostReady, false);
  host.dispatch({ data: { cmd: 'PARTICIPANT_LIST', data: [{ id: 'owner-1', role: 'OWNER' }] } });
  host.dispatch({ data: { cmd: 'DISPLAY_MODE', data: 'NORMAL' } });
  assert.equal(bridge.isHostReady, false);
  host.dispatch({ data: { cmd: 'READY' } });

  assert.deepEqual(received.map(message => message.cmd), [
    'ME', 'PARTICIPANT_LIST', 'DISPLAY_MODE', 'READY',
  ]);
  assert.equal(bridge.isHostReady, true);
  bridge.destroy();
});

test('bridge sends documented TCP MESSAGE envelopes to one or multiple recipients', () => {
  const host = new FakeHostWindow();
  const bridge = new Free4TalkBridge(host);
  const payload = { app: 'F4T_CHESS', type: 'HELLO', version: 1 };

  bridge.send('guest-1', payload);
  bridge.send(['guest-1', 'guest-2'], payload, 'UDP');
  bridge.send([], payload);

  assert.deepEqual(host.sent, [
    {
      message: { cmd: 'MESSAGE', protocol: 'TCP', to: 'guest-1', data: payload },
      origin: PARENT_ORIGIN,
    },
    {
      message: { cmd: 'MESSAGE', protocol: 'UDP', to: 'guest-1|guest-2', data: payload },
      origin: PARENT_ORIGIN,
    },
  ]);
  bridge.destroy();
});

test('destroy removes the listener and prevents subsequent delivery', () => {
  const host = new FakeHostWindow();
  const bridge = new Free4TalkBridge(host);
  let deliveries = 0;
  bridge.subscribe(() => deliveries++);
  bridge.destroy();
  host.dispatch({ data: { cmd: 'READY' } });

  assert.equal(host.listeners.size, 0);
  assert.equal(deliveries, 0);
  assert.equal(bridge.isHostReady, false);
});
