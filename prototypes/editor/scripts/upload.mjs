// Puts the editor's big files in Cloudflare storage (R2), where the live site gets them from:
// https://storage.rynell.org/editor/v1/. Uses your wrangler login. Browsers keep these files for good,
// so never change one in place: use a new folder, here and in src/editor/files.js.
// Usage: node scripts/upload.mjs [file name]…   (after npm run setup; without names: all of them)
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { gzipSync } from 'node:zlib';

const TO = 'rynell-studio-files/editor/v1';
const root = path.resolve(import.meta.dirname, '..');
const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'editor-upload-'));
const run = promisify(execFile);
const put = async (name) => {
  let file = path.join(root, 'files', name);
  const wasm = name.endsWith('.wasm');
  if (wasm) { // four times smaller; the browser unpacks it
    const packed = path.join(tmp, name);
    await fs.writeFile(packed, gzipSync(await fs.readFile(file), { level: 9 }));
    file = packed;
  }
  await run(path.join(root, 'node_modules', '.bin', 'wrangler'), ['r2', 'object', 'put', `${TO}/${name}`, '--remote', '--file', file,
    '--content-type', wasm ? 'application/wasm' : 'application/octet-stream', ...(wasm ? ['--content-encoding', 'gzip'] : []),
    '--cache-control', 'public, max-age=31536000, immutable'], { cwd: tmp });
  console.log('uploaded', name, ((await fs.stat(file)).size / 1e6).toFixed(1), 'MB');
};
const names = (await fs.readdir(path.join(root, 'files'))).filter((n) => /\.(onnx|wasm)$/.test(n) && (process.argv.length < 3 || process.argv.includes(n)));
try {
  await Promise.all([0, 1, 2].map(async () => { while (names.length) await put(names.shift()); }));
} finally {
  await fs.rm(tmp, { recursive: true, force: true });
}
