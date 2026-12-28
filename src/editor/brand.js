// The brand kit: a name, a web address, a logo, four colours and two fonts. It is only kept on this
// device, in IndexedDB. Without storage (some private windows) it lasts as long as the page.
import { FONTS, addOwnFont, loadFont } from './text.js';

export const COLOURS = { main: 'Main', accent: 'Accent', dark: 'Dark', light: 'Light' };
export const NO_BRAND = {
  name: '', handle: '', logo: null,
  colours: { main: '#ff6a00', accent: '#00e5ff', dark: '#0b0b12', light: '#ffffff' },
  heading: 'bebas', body: 'inter',
  fonts: [] // people's own: { id, name, data }
};

// --- keeping it -------------------------------------------------------------------------------------
function store(mode, ask) {
  return new Promise((resolve, reject) => {
    const opening = indexedDB.open('rynell-brand', 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore('kit');
    opening.onerror = () => reject(opening.error);
    opening.onsuccess = () => {
      const db = opening.result;
      const change = db.transaction('kit', mode);
      const asked = ask(change.objectStore('kit'));
      change.oncomplete = () => { db.close(); resolve(asked.result); };
      change.onerror = change.onabort = () => { db.close(); reject(change.error); };
    };
  });
}
/** The kept kit, or null. */
export async function loadBrand() {
  try {
    const kept = await store('readonly', (s) => s.get('brand'));
    if (!kept) return null;
    const { logo, ...rest } = kept;
    const kit = { ...NO_BRAND, ...rest, colours: { ...NO_BRAND.colours, ...rest.colours } };
    return { ...kit, logo: logo ? await createImageBitmap(new Blob([logo], { type: 'image/png' })) : null };
  } catch (err) {
    console.warn(err);
    return null;
  }
}
/** Throws if this browser doesn't keep it. */
export async function saveBrand({ logo, ...rest }) {
  let bytes = null;
  if (logo) {
    const c = new OffscreenCanvas(logo.width, logo.height);
    c.getContext('2d').drawImage(logo, 0, 0);
    bytes = await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer(); // not every browser keeps a Blob
  }
  await store('readwrite', (s) => s.put({ ...rest, logo: bytes }, 'brand'));
}
export const removeBrand = () => store('readwrite', (s) => s.delete('brand'));

// --- fonts ------------------------------------------------------------------------------------------
/** Gets the fonts of a kit ready to draw with. One that doesn't work is swapped for a standard one. */
export async function readyFonts(kit) {
  for (const font of kit.fonts) await addOwnFont(font).catch(() => {});
  const ready = async (id, instead) => {
    try {
      if (!FONTS[id]) return instead;
      await loadFont(id);
      return id;
    } catch {
      return instead;
    }
  };
  return { ...kit, heading: await ready(kit.heading, 'bebas'), body: await ready(kit.body, 'inter') };
}
/** Reads a font file someone chose. Throws if it isn't a font. */
export async function readFont(file) {
  const data = await file.arrayBuffer();
  const font = { id: `own-${Date.now().toString(36)}`, name: file.name.replace(/\.[^.]*$/, '').slice(0, 40) || 'Own font', data };
  await addOwnFont(font);
  return font;
}

// --- colours ----------------------------------------------------------------------------------------
const channels = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hex = (rgb) => `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
const light = (rgb) => {
  const [r, g, b] = rgb.map((v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const between = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
/** How well two colours can be told apart: 1 to 21. Text needs 4.5, or 3 if it is big. */
export const contrast = (a, b) => between(light(channels(a)), light(channels(b)));

// --- the logo ---------------------------------------------------------------------------------------
const LOGO = 1200; // its longest side, at most

function pixels(image, side) {
  const s = Math.min(1, side / Math.max(image.width, image.height));
  const c = new OffscreenCanvas(Math.max(1, Math.round(image.width * s)), Math.max(1, Math.round(image.height * s))).getContext('2d', { willReadFrequently: true });
  c.imageSmoothingQuality = 'high';
  c.drawImage(image, 0, 0, c.canvas.width, c.canvas.height);
  return c.getImageData(0, 0, c.canvas.width, c.canvas.height);
}
/** Reads a logo file, without the empty space around it. A drawing (SVG) is made big enough. */
export async function readLogo(file) {
  const img = new Image();
  img.src = URL.createObjectURL(file);
  try {
    await img.decode();
    const drawing = file.type === 'image/svg+xml';
    const [w, h] = [img.naturalWidth || 300, img.naturalHeight || 300];
    const s = drawing ? LOGO / Math.max(w, h) : Math.min(1, LOGO / Math.max(w, h));
    const c = new OffscreenCanvas(Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s))).getContext('2d', { willReadFrequently: true });
    c.imageSmoothingQuality = 'high';
    c.drawImage(img, 0, 0, c.canvas.width, c.canvas.height);
    const { data, width, height } = c.getImageData(0, 0, c.canvas.width, c.canvas.height);
    let [x0, y0, x1, y1] = [width, height, -1, -1];
    for (let i = 3, n = 0; i < data.length; i += 4, n++) {
      if (data[i] < 8) continue;
      const x = n % width;
      const y = (n - x) / width;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    if (x1 < 0) throw new Error('the logo is empty');
    return await createImageBitmap(c.canvas, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
  } finally {
    URL.revokeObjectURL(img.src);
  }
}

const hue = ([r, g, b]) => {
  const top = Math.max(r, g, b);
  const d = top - Math.min(r, g, b);
  if (!d) return 0;
  return (60 * (top === r ? (g - b) / d : top === g ? 2 + (b - r) / d : 4 + (r - g) / d) + 360) % 360;
};
/** Main, accent and dark colours for a kit, from its logo. What the logo doesn't have is left out. */
export function coloursOf(logo) {
  const { data } = pixels(logo, 120);
  const found = new Map();
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 200) continue;
    const key = (data[i] >> 4) * 256 + (data[i + 1] >> 4) * 16 + (data[i + 2] >> 4);
    const f = found.get(key) ?? { n: 0, sum: [0, 0, 0] };
    f.n++;
    for (let j = 0; j < 3; j++) f.sum[j] += data[i + j];
    found.set(key, f);
  }
  const all = [...found.values()].map(({ n, sum }) => {
    const rgb = sum.map((v) => v / n);
    return { n, rgb, vivid: (Math.max(...rgb) - Math.min(...rgb)) / 255, hue: hue(rgb), light: light(rgb) };
  });
  const most = (list, score) => list.reduce((a, b) => (!a || score(b) > score(a) ? b : a), null);
  const some = all.reduce((sum, a) => sum + a.n, 0) * 0.01;
  const bright = all.filter((a) => a.vivid > 0.3 && a.light > 0.03 && a.n > some);
  const main = most(bright, (a) => a.n * a.vivid);
  const apart = (a, b) => Math.min(Math.abs(a.hue - b.hue), 360 - Math.abs(a.hue - b.hue));
  const accent = main && most(bright.filter((a) => apart(a, main) > 35), (a) => a.n * a.vivid);
  const dark = most(all.filter((a) => a.light < 0.03 && a.n > some), (a) => a.n);
  const only = !main && most(all.filter((a) => a.light < 0.8), (a) => a.n); // a logo in greys
  return Object.fromEntries(Object.entries({ main: main || only, accent, dark }).filter(([, a]) => a).map(([k, a]) => [k, hex(a.rgb)]));
}

const looks = new WeakMap(); // logo: { solid, lights }
/** Would the logo get lost on this colour? null: on a photo, so it could be anything. */
export function getsLost(logo, colour) {
  if (!looks.has(logo)) {
    const { data } = pixels(logo, 64);
    const lights = [];
    for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 127) lights.push(light([data[i], data[i + 1], data[i + 2]]));
    looks.set(logo, { solid: lights.length > (data.length / 4) * 0.97, lights });
  }
  const { solid, lights } = looks.get(logo);
  if (solid) return false; // it has a background of its own
  if (!colour) return true;
  const under = light(channels(colour));
  return lights.filter((l) => between(l, under) < 1.7).length > lights.length * 0.3;
}
