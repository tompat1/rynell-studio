// Project files (.rynell): everything needed to carry on later, in one file.
//
//   "RYNELL1\n" | length of the JSON (4 bytes, little endian) | JSON | the pictures as PNG, one after another
//
// The JSON is { images: [{ size, diff, of, x, y }], state }. In `state`, { $image: n } stands for a
// picture, and { $sheet: { base: n, tiles: [[i, n]] } } for a background in tiles (sheet.js).
// Many pictures are a part of another one with a few spots changed. Those are stored as only the
// changed pixels (`diff`), the rest see-through, which makes them a fraction of the size. `of` is the
// other picture (0, the photo, if it isn't there) and x, y where in it.
import { Sheet } from './sheet.js';

const MAGIC = 'RYNELL1\n';
const HEAD = MAGIC.length + 4;
const isPicture = (v) => v instanceof ImageBitmap || v instanceof OffscreenCanvas;

function canvasWith(image, x = 0, y = 0, w = image.width, h = image.height) {
  const c = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
  c.drawImage(image, -x, -y);
  return c;
}

/** Only what differs from the other picture, or null if that can't be told apart from see-through parts. */
function changes(image, { of, x, y }) {
  const { width: w, height: h } = image;
  const c = canvasWith(image);
  const data = c.getImageData(0, 0, w, h);
  const a = new Uint32Array(data.data.buffer);
  const b = new Uint32Array(canvasWith(of, x, y, w, h).getImageData(0, 0, w, h).data.buffer);
  for (let i = 0; i < a.length; i++) {
    if (a[i] >>> 24 !== 255 || b[i] >>> 24 !== 255) return null;
    if (a[i] === b[i]) a[i] = 0;
  }
  c.putImageData(data, 0, 0);
  return c.canvas;
}

/** `state` may hold pictures anywhere; `state.photo` is the photo. */
export async function pack(state) {
  const { photo } = state;
  const numbers = new Map([[photo, 0]]); // each picture once, however often it is used
  const likely = new Map(); // what a picture is probably a changed part of
  const number = (picture, of = photo, x = 0, y = 0) => {
    if (!numbers.has(picture)) {
      numbers.set(picture, numbers.size);
      if (picture !== photo) likely.set(picture, { of, x, y });
    }
    return numbers.get(picture);
  };
  const swap = (v) => {
    if (isPicture(v)) {
      const n = number(v);
      if (v.width !== photo.width || v.height !== photo.height) likely.delete(v);
      return { $image: n };
    }
    if (v instanceof Sheet) {
      const base = number(v.base);
      return { $sheet: { base, tiles: [...v.tiles].map(([i, tile]) => [i, number(tile, v.base, v.cell(i).x, v.cell(i).y)]) } };
    }
    if (Array.isArray(v)) return v.map(swap);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, o]) => [k, swap(o)]));
    return v === Infinity ? { $infinity: true } : v;
  };
  const plain = swap(state);
  const images = [];
  const blobs = [];
  for (const image of numbers.keys()) {
    const from = likely.get(image);
    const diff = from ? changes(image, from) : null;
    const blob = await (diff ?? canvasWith(image).canvas).convertToBlob({ type: 'image/png' });
    images.push(diff ? { size: blob.size, diff: true, of: numbers.get(from.of), x: from.x, y: from.y } : { size: blob.size, diff: false });
    blobs.push(blob);
  }
  const json = new TextEncoder().encode(JSON.stringify({ images, state: plain }));
  const length = new DataView(new ArrayBuffer(4));
  length.setUint32(0, json.length, true);
  return new Blob([MAGIC, length.buffer, json, ...blobs], { type: 'application/octet-stream' });
}

export const isProject = async (blob) => (await blob.slice(0, MAGIC.length).text()) === MAGIC;

export async function unpack(blob) {
  const length = new DataView(await blob.slice(MAGIC.length, HEAD).arrayBuffer()).getUint32(0, true);
  const { images, state } = JSON.parse(await blob.slice(HEAD, HEAD + length).text());
  let at = HEAD + length;
  const pictures = [];
  for (const { size, diff, of = 0, x = 0, y = 0 } of images) {
    let picture = await createImageBitmap(blob.slice(at, at + size, 'image/png'), { colorSpaceConversion: 'none' });
    at += size;
    if (diff) {
      const c = new OffscreenCanvas(picture.width, picture.height);
      const g = c.getContext('2d');
      g.drawImage(pictures[of], -x, -y);
      g.drawImage(picture, 0, 0);
      picture = c.transferToImageBitmap();
    }
    pictures.push(picture);
  }
  const picture = (n) => {
    if (!pictures[n]) throw new Error('a picture is missing');
    return pictures[n];
  };
  const swap = (v) => {
    if (Array.isArray(v)) return v.map(swap);
    if (!v || typeof v !== 'object') return v;
    if (v.$infinity) return Infinity;
    if ('$image' in v) return picture(v.$image);
    if (v.$sheet) return new Sheet(picture(v.$sheet.base), new Map(v.$sheet.tiles.map(([i, n]) => [i, picture(n)])));
    return Object.fromEntries(Object.entries(v).map(([k, o]) => [k, swap(o)]));
  };
  return swap(state);
}
