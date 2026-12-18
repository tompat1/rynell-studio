// Copies the MediaPipe vision runtime (WebAssembly) from node_modules into public/vendor/,
// so Profile Pic's background removal loads it from our own domain, never a CDN.
// Runs before `vite build` and `vite` (dev). public/vendor/ is generated: not in git.
import fs from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const src = path.join(root, 'node_modules', '@mediapipe', 'tasks-vision');
const out = path.join(root, 'public', 'vendor', 'mediapipe');
const files = ['wasm/vision_wasm_internal.js', 'wasm/vision_wasm_internal.wasm', 'LICENSE', 'NOTICE'];

await fs.mkdir(path.join(out, 'wasm'), { recursive: true });
for (const f of files) await fs.copyFile(path.join(src, f), path.join(out, f));
console.log(`copy-vendor: ${files.length} MediaPipe files -> public/vendor/mediapipe/`);
