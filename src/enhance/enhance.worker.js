// Enhances many photos, one after another, on this device. Of every photo only the file and what it
// needs are kept, so fifty big ones fit in memory: at full size it is made when it is saved.
import { enhance, measure } from '../editor/enhance.js';

const PREVIEW = 960;
const { userAgent, maxTouchPoints, deviceMemory = 8 } = self.navigator;
const LITTLE = /Android|iPhone|iPad|Mobile/.test(userAgent) || (/Mac/.test(userAgent) && maxTouchPoints > 1) || deviceMemory <= 4;
// Phones close a page that uses too much memory; other browsers can't make much bigger pictures.
const MAX_PIXELS = LITTLE ? 12.6e6 : 50e6;
const MIME = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

const post = (type, data = {}, transfer = []) => self.postMessage({ type, ...data }, transfer);
const unitOf = ({ width, height }) => Math.min(width, height) / 1000;
const photos = new Map(); // id: { file, recipe, clear }; clear: it has see-through parts

async function open(file) {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => { throw new Error('This file can’t be opened as a picture.'); });
  const { width, height } = bitmap;
  const s = Math.min(1, Math.sqrt(MAX_PIXELS / (width * height)));
  if (s === 1) return { image: bitmap, width, height };
  const image = drawn(bitmap, s);
  bitmap.close();
  return { image, width, height };
}
function drawn(image, s) {
  const c = new OffscreenCanvas(Math.max(1, Math.round(image.width * s)), Math.max(1, Math.round(image.height * s)));
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(image, 0, 0, c.width, c.height);
  return c;
}

async function look({ id, file }) {
  photos.set(id, { file });
  post('working', { id });
  const { image, width, height } = await open(file);
  const recipe = measure(image);
  const small = drawn(image, Math.min(1, PREVIEW / Math.max(image.width, image.height)));
  const { data } = small.getContext('2d').getImageData(0, 0, small.width, small.height);
  let clear = false;
  for (let i = 3; i < data.length && !clear; i += 4) clear = data[i] < 250;
  const after = enhance(small, { recipe, strength: 100 }, unitOf(small), false).transferToImageBitmap();
  const before = small.transferToImageBitmap();
  const size = { width, height, w: image.width, h: image.height };
  image.close?.();
  if (!photos.has(id)) return; // taken away meanwhile
  photos.set(id, { file, recipe, clear });
  post('seen', { id, before, after, size }, [before, after]);
}

async function save({ id, strength, format, token }) {
  const photo = photos.get(id);
  if (!photo?.recipe) throw new Error('This photo isn’t ready yet.');
  const { image } = await open(photo.file);
  const done = enhance(image, { recipe: photo.recipe, strength }, unitOf(image), false);
  image.close?.();
  if (format === 'jpg') { // has no see-through parts
    const g = done.getContext('2d');
    g.globalCompositeOperation = 'destination-over';
    g.fillStyle = '#fff';
    g.fillRect(0, 0, done.width, done.height);
  }
  let blob = await done.convertToBlob({ type: MIME[format], quality: 0.92 });
  // Safari can't write WebP and gives a PNG, which is huge for a photo.
  if (format === 'webp' && blob.type !== MIME.webp && !photo.clear) blob = await done.convertToBlob({ type: MIME.jpg, quality: 0.92 });
  post('saved', { token, blob, end: Object.keys(MIME).find((k) => MIME[k] === blob.type) });
}

const dropped = new Set();
let queue = Promise.resolve();
self.onmessage = ({ data }) => {
  const { id, token } = data;
  if (data.type === 'drop') { photos.delete(id); dropped.add(id); return; }
  queue = queue.then(() => {
    if (dropped.has(id)) return undefined;
    return data.type === 'look' ? look(data) : save(data);
  }).catch((err) => {
    const known = /^This .*\.$/.test(err.message);
    if (!known) console.error(err);
    const text = known ? err.message : 'This device could not do this photo. Try a smaller one.';
    post('failed', { id, token, text });
  });
};
post('ready');
