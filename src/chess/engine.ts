// Stockfish runs in a same-origin, single-threaded Web Worker.
// Single-threaded WASM is intentional: GitHub Pages and Free4Talk do not
// guarantee cross-origin isolation headers required by threaded builds.
export type EngineLine = { bestMove: string | null; info: string };

export class StockfishEngine {
  private worker: Worker | null = null;
  private initialized = false;
  private queue: string[] = [];
  private listeners = new Set<(line: EngineLine) => void>();

  async start() {
    if (this.worker) return;
    const workerUrl = new URL(
      `${import.meta.env.BASE_URL}engine/stockfish-19-lite-single.js`,
      document.baseURI
    );
    this.worker = new Worker(workerUrl);
    this.worker.onmessage = (event: MessageEvent) => {
      const line = String(event.data ?? '');
      if (line === 'uciok') {
        this.worker?.postMessage('isready');
      } else if (line === 'readyok') {
        this.initialized = true;
        this.queue.splice(0).forEach(command => this.worker?.postMessage(command));
      }
      if (line.startsWith('bestmove')) {
        const bestMove = line.split(/\s+/)[1];
        this.listeners.forEach(listener => listener({
          bestMove: bestMove && bestMove !== '(none)' ? bestMove : null,
          info: line
        }));
      } else if (line.startsWith('info')) {
        this.listeners.forEach(listener => listener({ bestMove: null, info: line }));
      }
    };
    this.worker.postMessage('uci');
  }

  onLine(listener: (line: EngineLine) => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  command(command: string) {
    if (!this.worker) return;
    if (!this.initialized && command !== 'uci' && command !== 'isready') this.queue.push(command);
    else this.worker.postMessage(command);
  }

  stop() { this.command('stop'); }

  dispose() {
    this.worker?.terminate();
    this.worker = null;
    this.listeners.clear();
    this.initialized = false;
    this.queue = [];
  }
}
