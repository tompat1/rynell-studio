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
/** The fonts with a file of their own are for Pro. They are only downloaded when one is used. */
export const isProFont = (id) => Boolean(FONTS[id]?.file);
const loads = {};
export function loadFont(id) {
  if (!isProFont(id)) return Promise.resolve();
  const { css, file } = FONTS[id];
  loads[id] ??= new FontFace(css.match(/'(.+)'/)[1], `url(/fonts/pro/${file}.woff2) format("woff2")`).load()
    .then((face) => { document.fonts.add(face); })
    .catch((err) => { delete loads[id]; throw err; });
  return loads[id];
}
export const STYLE = { font: 'bebas', align: 'center', colour: '#ffffff', outline: 6, outlineColour: '#000000', shadow: 7, shadowColour: '#ff6a00' };
const LONGEST = 8000; // browsers can't make bigger canvases safely

/** The canvas can only use a font once it has loaded. The odd letters are there to get every file. */
export const fontsReady = Promise.all(Object.values(FONTS).filter((f) => !f.file).map((f) => document.fonts.load(f.css.replace('1px', '40px'), 'Aåłő').catch(() => {})));

/**
 * Draws a text. Returns { bitmap, k, ax, ay }: k is how much smaller it was drawn than asked for (1,
 * unless it would be huge), and (ax, ay) is the point in the bitmap that stays put when the text or
 * its style changes: on the first line's baseline, on the side the text is aligned to.
 */
export function drawText(t) {
  const font = FONTS[t.font];
  const c = new OffscreenCanvas(1, 1).getContext('2d');
  const lines = t.string.split('\n');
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
    return { size, up, edge, drop, pad, width, w, h };
  };
  let a = layout(t.size);
  const k = Math.min(1, LONGEST / Math.max(a.w, a.h));
  if (k < 1) a = layout(t.size * k);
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
  return { bitmap: c.canvas.transferToImageBitmap(), k, ax, ay: a.pad + a.up };
}
