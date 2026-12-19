import { mkdir, copyFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const packageJson = require.resolve('stockfish/package.json');
const packageRoot = dirname(packageJson);
const bin = join(packageRoot, 'bin');
const output = join(process.cwd(), 'public', 'engine');
await mkdir(output, { recursive: true });

const assets = [
  'stockfish-19-lite-single.js',
  'stockfish-19-lite-single.wasm'
];
for (const asset of assets) {
  await copyFile(join(bin, asset), join(output, asset));
}
console.log('Copied Stockfish 19 lite single-threaded browser engine assets.');
