// Project files (.rynell): everything needed to carry on later, in one file.
//
//   "RYNELL1\n" | length of the JSON (4 bytes, little endian) | JSON | the pictures as PNG, one after another
//
// The JSON is { images: [{ size, diff }], state }. In `state`, { $image: n } stands for a picture.
// Many pictures are the photo with a few spots changed. Those are stored as only the changed pixels
// (`diff`), the rest see-through, which makes them a fraction of the size.
const MAGIC = 'RYNELL1\n';
const HEAD = MAGIC.length + 4;
const isPicture = (v) => v instanceof ImageBitmap || v instanceof OffscreenCanvas;

function pixels(image) {
  const c = new OffscreenCanvas(image.width, image.height).getContext('2d', { willReadFrequently: true });
  c.drawImage(image, 0, 0);
  return { c, data: c.getImageData(0, 0, image.width, image.height) };
}

/** Only what differs from the photo, or null if that can't be told apart from see-through parts. */
function changes(image, photo) {
  const { c, data } = pixels(image);
  const a = new Uint32Array(data.data.buffer);
  const b = new Uint32Array(photo.data.data.buffer);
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
  const base = pixels(photo);
  const numbers = new Map([[photo, 0]]); // each picture once, however often it is used
  const swap = (v) => {
    if (isPicture(v)) {
      if (!numbers.has(v)) numbers.set(v, numbers.size);
      return { $image: numbers.get(v) };
    }
    if (Array.isArray(v)) return v.map(swap);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, o]) => [k, swap(o)]));
    return v === Infinity ? { $infinity: true } : v;
  };
  const plain = swap(state);
  const images = [];
  const blobs = [];
  for (const image of numbers.keys()) {
    const diff = image !== photo && image.width === photo.width && image.height === photo.height ? changes(image, base) : null;
    const blob = await (diff ?? pixels(image).c.canvas).convertToBlob({ type: 'image/png' });
    images.push({ size: blob.size, diff: Boolean(diff) });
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
  for (const { size, diff } of images) {
    let picture = await createImageBitmap(blob.slice(at, at + size, 'image/png'), { colorSpaceConversion: 'none' });
    at += size;
    if (diff) {
      const c = new OffscreenCanvas(picture.width, picture.height);
      const g = c.getContext('2d');
      g.drawImage(pictures[0], 0, 0);
      g.drawImage(picture, 0, 0);
      picture = c.transferToImageBitmap();
    }
    pictures.push(picture);
  }
  const swap = (v) => {
    if (Array.isArray(v)) return v.map(swap);
    if (!v || typeof v !== 'object') return v;
    if (v.$infinity) return Infinity;
    if ('$image' in v) {
      if (!pictures[v.$image]) throw new Error('a picture is missing');
      return pictures[v.$image];
    }
    return Object.fromEntries(Object.entries(v).map(([k, o]) => [k, swap(o)]));
  };
  return swap(state);
}
