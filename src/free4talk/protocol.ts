export const PARENT_ORIGIN = 'https://www.free4talk.com';
export type Role = 'OWNER' | 'GUEST';
export type Participant = { id: string; role: Role };
export type DisplayMode = 'NORMAL' | 'MINIMIZED';

type Listener = (message: unknown) => void;

export class Free4TalkBridge {
  private listener: (event: MessageEvent) => void;
  private callbacks = new Set<Listener>();
  private readySent = false;
  private hostReady = false;
  private readonly hostWindow: Pick<Window, 'parent' | 'addEventListener' | 'removeEventListener'>;

  constructor(hostWindow: Pick<Window, 'parent' | 'addEventListener' | 'removeEventListener'> = window) {
    this.hostWindow = hostWindow;
    this.listener = (event: MessageEvent) => {
      if (event.source !== this.hostWindow.parent || event.origin !== PARENT_ORIGIN) return;
      const message = event.data;
      if (!message || typeof message !== 'object' || !('cmd' in message) || typeof message.cmd !== 'string') return;
      if (message.cmd === 'READY') this.hostReady = true;
      this.callbacks.forEach(callback => callback(message));
    };
    this.hostWindow.addEventListener('message', this.listener);
  }

  subscribe(callback: Listener) {
    this.callbacks.add(callback);
    return () => this.callbacks.delete(callback);
  }

  get isHostReady() { return this.hostReady; }

  ready() {
    if (this.readySent) return;
    this.readySent = true;
    this.hostWindow.parent.postMessage({ cmd: 'READY' }, PARENT_ORIGIN);
  }

  send(to: string | string[], data: unknown, protocol: 'TCP' | 'UDP' = 'TCP') {
    const recipients = Array.isArray(to) ? to.join('|') : to;
    if (!recipients) return;
    this.hostWindow.parent.postMessage({
      cmd: 'MESSAGE',
      protocol,
      to: recipients,
      data
    }, PARENT_ORIGIN);
  }

  destroy() {
    this.hostWindow.removeEventListener('message', this.listener);
    this.callbacks.clear();
  }
}
