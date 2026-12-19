export const PARENT_ORIGIN = 'https://www.free4talk.com';
export type Role = 'OWNER' | 'GUEST';
export type Participant = { id: string; role: Role };
export type DisplayMode = 'NORMAL' | 'MINIMIZED';

type Listener = (message: any) => void;

export class Free4TalkBridge {
  private listener: (event: MessageEvent) => void;
  private callbacks = new Set<Listener>();
  private readySent = false;

  constructor() {
    this.listener = (event: MessageEvent) => {
      if (event.source !== window.parent || event.origin !== PARENT_ORIGIN) return;
      const message = event.data;
      if (!message || typeof message !== 'object' || typeof message.cmd !== 'string') return;
      this.callbacks.forEach(callback => callback(message));
    };
    window.addEventListener('message', this.listener);
  }

  subscribe(callback: Listener) {
    this.callbacks.add(callback);
    return () => this.callbacks.delete(callback);
  }

  ready() {
    if (this.readySent) return;
    this.readySent = true;
    window.parent.postMessage({ cmd: 'READY' }, PARENT_ORIGIN);
  }

  send(to: string | string[], data: unknown, protocol: 'TCP' | 'UDP' = 'TCP') {
    const recipients = Array.isArray(to) ? to.join('|') : to;
    if (!recipients) return;
    window.parent.postMessage({
      cmd: 'MESSAGE',
      protocol,
      to: recipients,
      data
    }, PARENT_ORIGIN);
  }

  destroy() {
    window.removeEventListener('message', this.listener);
    this.callbacks.clear();
  }
}
