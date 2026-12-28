// Text layers: turns { string, font, size, align, colour, outline, … } into a picture.
export const FONTS = {
  bebas: { name: 'Bebas Neue', css: "400 1px 'Bebas Neue'", line: 0.98 },
  black: { name: 'Inter Black', css: "900 1px Inter", line: 1.12 },
  inter: { name: 'Inter', css: "500 1px Inter", line: 1.25 },
  marker: { name: 'Permanent Marker', css: "400 1px 'Permanent Marker'", line: 1.2 },
  georgia: { name: 'Georgia', css: 'bold 1px Georgia, serif', line: 1.2 },
  bangers: { name: 'Bangers', css: "400 1px 'RS Bangers'", line: 1.08, file: 'bangers' },
  anton: { name: 'Anton', css: "400 1px 'RS Anton'", line: 1.2, file: 'anton' },
  bungee: { name: 'Bungee', css: "400 1px 'RS Bungee'", line: 1.05, file: 'bungee' },
  archivo: { name: 'Archivo Black', css: "400 1px 'RS Archivo Black'", line: 1.12, file: 'archivo-black' }
};
/** The fonts with a file of their own are for Pro (only downloaded when one is used), and so are people's own. */
export const isProFont = (id) => Boolean(FONTS[id]?.file || FONTS[id]?.own);
const loads = {};
export function loadFont(id) {
  if (!FONTS[id]?.file) return Promise.resolve();
  const { css, file } = FONTS[id];
  loads[id] ??= new FontFace(css.match(/'(.+)'/)[1], `url(/fonts/pro/${file}.woff2) format("woff2")`).load()
    .then((face) => { document.fonts.add(face); })
    .catch((err) => { delete loads[id]; throw err; });
  return loads[id];
}
/** Puts someone's own font in the list. `data`: the bytes of the font file. Throws if it isn't a font. */
export async function addOwnFont({ id, name, data }) {
  if (FONTS[id]) return;
  const face = await new FontFace(`RS ${id}`, data).load();
  document.fonts.add(face);
  const css = `400 1px 'RS ${id}'`;
  const c = new OffscreenCanvas(1, 1).getContext('2d');
  c.font = css.replace('1px', '100px');
  const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = c.measureText('H');
  FONTS[id] = { name, css, line: Math.min(1.4, Math.max(0.95, (up + down) / 100)), own: true };
}
export const STYLE = { font: 'bebas', align: 'center', colour: '#ffffff', outline: 6, outlineColour: '#000000', shadow: 7, shadowColour: '#ff6a00' };
const LONGEST = 8000; // browsers can't make bigger canvases safely

/** The canvas can only use a font once it has loaded. The odd letters are there to get every file. */
export const fontsReady = Promise.all(Object.values(FONTS).filter((f) => !f.file).map((f) => document.fonts.load(f.css.replace('1px', '40px'), 'Aåłő').catch(() => {})));

/** The lines of a text when it may be `w` wide, all about as long. `measure(string)` gives a width. */
function wrap(string, w, measure) {
  const greedy = (part, room) => {
    const lines = [];
    let line = '';
    for (const word of part.split(/ +/)) {
      const longer = line ? `${line} ${word}` : word;
      if (line && measure(longer) > room) { lines.push(line); line = word; } else line = longer;
    }
    return [...lines, line];
  };
  return string.split('\n').flatMap((part) => {
    const lines = greedy(part, w);
    if (lines.length < 2) return lines;
    // The narrowest that still gives as many lines: no single word left on the last one.
    let [low, high] = [w / 2, w];
    for (let i = 0; i < 8; i++) {
      const mid = (low + high) / 2;
      const tried = greedy(part, mid);
      if (tried.length === lines.length && tried.every((l) => measure(l) <= mid)) high = mid; else low = mid;
    }
    return greedy(part, high);
  });
}
/** The biggest size, and the lines, for a text in its room: { w, h, max }. */
function fitted({ string, room, font }) {
  const c = new OffscreenCanvas(1, 1).getContext('2d');
  c.font = FONTS[font].css.replace('1px', '100px');
  const cap = c.measureText('H').actualBoundingBoxAscent / 100;
  const at = (size) => (room.one ? string.split('\n') : wrap(string, (room.w * 100) / size, (l) => c.measureText(l).width));
  const fits = (size) => {
    const lines = at(size);
    const down = Math.max(0, c.measureText(lines.at(-1)).actualBoundingBoxDescent) / 100;
    return (cap + down + (lines.length - 1) * FONTS[font].line) * size <= room.h && lines.every((l) => (c.measureText(l).width * size) / 100 <= room.w);
  };
  let [low, high] = [4, room.max];
  if (fits(high)) low = high;
  for (let i = 0; i < 12 && high - low > 0.25; i++) {
    const mid = (low + high) / 2;
    if (fits(mid)) low = mid; else high = mid;
  }
  return { size: low, lines: at(low) };
}

/**
 * Draws a text. With a `room` ({ w, h, max, v, one }; `one`: not broken into lines) it is broken into lines and gets the size that fits.
 * Returns { bitmap, k, ax, ay }: k is how much smaller it was drawn than asked for (1,
 * unless it would be huge), and (ax, ay) is the point in the bitmap that stays put when the text or
 * its style changes: on the first line's baseline, on the side the text is aligned to. Also the
 * `size` and `lines` it got, and how far it goes `up` and `down` from that point.
 */
export function drawText(t) {
  const font = FONTS[t.font] ?? FONTS[STYLE.font];
  const c = new OffscreenCanvas(1, 1).getContext('2d');
  const { size: wanted, lines } = t.room ? fitted({ ...t, font: FONTS[t.font] ? t.font : STYLE.font }) : { size: t.size, lines: t.string.split('\n') };
  const layout = (size) => {
    c.font = font.css.replace('1px', `${size}px`);
    const up = c.measureText(`H${lines[0]}`).actualBoundingBoxAscent;
    const down = Math.max(0, c.measureText(`H${lines.at(-1)}`).actualBoundingBoxDescent);
    const edge = (size * t.outline) / 100;
    const drop = (size * t.shadow) / 100;
    const pad = Math.ceil(edge + size * 0.1) + 1;
    const width = Math.max(1, ...lines.map((l) => c.measureText(l).width));
    const w = Math.ceil(width + pad * 2 + drop);
    const h = Math.ceil(up + down + (lines.length - 1) * size * font.line + pad * 2 + drop);
    return { size, up, down, edge, drop, pad, width, w, h };
  };
  let a = layout(wanted);
  const k = Math.min(1, LONGEST / Math.max(a.w, a.h));
  if (k < 1) a = layout(wanted * k);
  const side = { left: 0, center: 0.5, right: 1 }[t.align];
  const ax = a.pad + a.width * side;

  c.canvas.width = a.w;
  c.canvas.height = a.h;
  c.font = font.css.replace('1px', `${a.size}px`);
  c.textAlign = t.align;
  c.lineJoin = 'round';
  c.lineWidth = a.edge * 2;
  const each = (draw) => lines.forEach((l, i) => draw(l, ax, a.pad + a.up + i * a.size * font.line));
  if (a.drop) {
    c.save();
    c.translate(a.drop, a.drop);
    c.fillStyle = c.strokeStyle = t.shadowColour;
    if (a.edge) each((l, x, y) => c.strokeText(l, x, y));
    each((l, x, y) => c.fillText(l, x, y));
    c.restore();
  }
  c.strokeStyle = t.outlineColour;
  if (a.edge) each((l, x, y) => c.strokeText(l, x, y));
  c.fillStyle = t.colour;
  each((l, x, y) => c.fillText(l, x, y));
  return { bitmap: c.canvas.transferToImageBitmap(), k, ax, ay: a.pad + a.up, size: wanted, lines, up: a.up / k, down: (a.down + (lines.length - 1) * a.size * font.line) / k };
}
