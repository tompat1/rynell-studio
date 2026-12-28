// The big files the editor downloads when someone agrees to it: the models and the program that
// runs them. They are kept by the browser and checked by size, so half a file is never used.
// A new version of any of them needs a new folder (v2), because browsers keep the old ones.
export const FILES_URL = import.meta.env.VITE_EDITOR_FILES || (import.meta.env.DEV ? '/editor-files/' : 'https://storage.rynell.org/editor/v1/');

export const RUNTIME = 'ort-1.31.1-asyncify.wasm';
const SIZES = {
  [RUNTIME]: 28747738,
  'detect_fp16.onnx': 62468065,
  'sam_encoder_fp16.onnx': 12170657,
  'sam_box_decoder.onnx': 16488736,
  'migan.onnx': 29546882,
  'lama.onnx': 36931151, // only for the Calm fill
  'ormbg_fp16.onnx': 88117930, // only for product photos
  'realesr.onnx': 2432247 // only for bigger and sharper pictures
};
/** What picking one object needs, and what finding all of them needs. */
const PICK = [RUNTIME, 'sam_encoder_fp16.onnx', 'sam_box_decoder.onnx', 'migan.onnx'];
export const NEEDED = { pick: PICK, all: [...PICK, 'detect_fp16.onnx'], products: [RUNTIME, 'ormbg_fp16.onnx'], bigger: [RUNTIME, 'realesr.onnx'] };
export const sizeOf = (names) => names.reduce((n, name) => n + SIZES[name], 0);

const STORE = 'editor-files-v1';
const loose = new Map(); // files the browser would not keep, such as in a private window
const store = () => caches.open(STORE).catch(() => null);

async function kept(name) {
  if (loose.has(name)) return loose.get(name);
  const hit = await (await store())?.match(FILES_URL + name);
  return hit ? hit.arrayBuffer() : null;
}
export async function have(name) {
  return loose.has(name) || Boolean(await (await store())?.match(FILES_URL + name));
}
export const haveAll = async (names) => (await Promise.all(names.map(have))).every(Boolean);

async function download(name, { signal, onBytes }) {
  const res = await fetch(FILES_URL + name, { signal });
  if (!res.ok || !res.body) throw new Error('the download did not work. Try again later.');
  const out = new Uint8Array(SIZES[name]);
  let at = 0;
  for (const reader = res.body.getReader(); ;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (at + value.length > out.length) throw new Error('the download was damaged. Try again later.');
    out.set(value, at);
    at += value.length;
    onBytes?.(value.length);
  }
  if (at !== out.length) throw new Error('the download was cut off. Try again.');
  try {
    const c = await store();
    if (!c) throw new Error('no storage');
    await c.put(FILES_URL + name, new Response(out));
  } catch {
    loose.set(name, out.buffer);
  }
  return out.buffer;
}

/** Downloads what isn't here yet. `onProgress(bytes so far)`. What is finished is kept after a stop. */
export async function getAll(names, { signal, onProgress }) {
  let sum = 0;
  const add = (n) => { sum += n; onProgress(sum); };
  await Promise.all(names.map(async (name) => {
    if (await have(name)) add(sizeOf([name]));
    else await download(name, { signal, onBytes: add });
  }));
}

/** The bytes of one file. */
export const load = async (name) => (await kept(name)) ?? download(name, {});
