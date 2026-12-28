// Fetches the models (pinned revisions, about 250 MB in all) and copies the ONNX runtime into files/,
// and the site's fonts into public/. All of it is generated and git-ignored. Skips what's there.
// The same files go to Cloudflare storage for the live site: see src/editor/files.js.
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';

const root = path.resolve(import.meta.dirname, '..');
const files = path.join(root, 'files');
const pub = path.join(root, 'public');
const HF = 'https://huggingface.co';
const models = {
  // Apache 2.0, except MI-GAN: MIT.
  'detect_fp16.onnx': `${HF}/Younicorn/rf-detr-seg-small-ONNX/resolve/6d296b3922367529922291eb5497791f6e1ee40a/onnx/model_fp16.onnx`,
  'sam_encoder_fp16.onnx': `${HF}/Xenova/slimsam-77-uniform/resolve/5850ab45f587c112167512ffef949107115e26a0/onnx/vision_encoder_fp16.onnx`,
  'sam_box_decoder.onnx': `${HF}/ArAnirudh/slimsam-77-uniform-boxes/resolve/6a74f508b2cb129eda9f9519d67574f1ec27429f/onnx/prompt_encoder_mask_decoder.onnx`,
  'migan.onnx': `${HF}/andraniksargsyan/migan/resolve/406830d0fa60666da0071c342ad2fbc8f30c5c64/migan.onnx`,
  'lama.onnx': `${HF}/othytenk/lama-int4-int8/resolve/b52ebb642126086fe3da1524a3b1d7629ae4c6a9/lama_int4_int8_r4.onnx`,
  'ormbg_fp16.onnx': `${HF}/onnx-community/ormbg-ONNX/resolve/034e2d884afbab897e10e78fc5bb566b29533fd6/onnx/model_fp16.onnx` // only for product photos
};
const exists = (p) => fs.access(p).then(() => true, () => false);

for (const d of [files, path.join(pub, 'fonts')]) await fs.mkdir(d, { recursive: true });

for (const [name, url] of Object.entries(models)) {
  const file = path.join(files, name);
  if (await exists(file)) continue;
  console.log(`setup: downloading ${name}…`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  await fs.writeFile(`${file}.part`, Buffer.from(await res.arrayBuffer()));
  await fs.rename(`${file}.part`, file);
}

// The site's own copy of the runtime. The version is in the name: src/editor/files.js expects this one.
const site = createRequire(path.resolve(root, '..', '..', 'package.json'));
const ort = path.dirname(site.resolve('onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm'));
const { version } = JSON.parse(await fs.readFile(path.join(ort, '..', 'package.json'), 'utf8'));
await fs.copyFile(path.join(ort, 'ort-wasm-simd-threaded.asyncify.wasm'), path.join(files, `ort-${version}-asyncify.wasm`));

const fonts = path.resolve(root, '..', '..', 'public', 'fonts');
await fs.copyFile(path.join(fonts, 'brand.css'), path.join(pub, 'fonts', 'brand.css'));
for (const d of ['brand', 'pro']) await fs.cp(path.join(fonts, d), path.join(pub, 'fonts', d), { recursive: true });
console.log('setup: ready');
