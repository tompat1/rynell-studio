// A picture as big as the photo that never changes: `put` gives a new one, which shares everything
// that is the same with the old one. Every undo step and every layer remembers a background, and a
// full copy of a 24 megapixel photo takes about 100 MB.
const TILE = 512;

export class Sheet {
  /** `base` is a bitmap; `tiles` holds the squares that differ from it: number → bitmap. */
  constructor(base, tiles = new Map()) {
    this.base = base;
    this.tiles = tiles;
    this.width = base.width;
    this.height = base.height;
    this.across = Math.ceil(base.width / TILE);
    this.down = Math.ceil(base.height / TILE);
  }

  /** Where a tile is. */
  cell(i) {
    const x = (i % this.across) * TILE;
    const y = Math.floor(i / this.across) * TILE;
    return { x, y, w: Math.min(TILE, this.width - x), h: Math.min(TILE, this.height - y) };
  }

  /** Draws it at full size, on whole pixels. Never draws a spot twice: it may be see-through. */
  drawOn(c, x = 0, y = 0) {
    if (!this.tiles.size) { c.drawImage(this.base, x, y); return; }
    for (let row = 0; row < this.down; row++) {
      let from = 0;
      const plain = (to) => {
        const { y: top, h } = this.cell(row * this.across);
        const left = from * TILE;
        const w = Math.min(to * TILE, this.width) - left;
        if (w > 0) c.drawImage(this.base, left, top, w, h, x + left, y + top, w, h);
      };
      for (let col = 0; col < this.across; col++) {
        const i = row * this.across + col;
        if (!this.tiles.has(i)) continue;
        plain(col);
        from = col + 1;
        const at = this.cell(i);
        c.drawImage(this.tiles.get(i), x + at.x, y + at.y);
      }
      plain(this.across);
    }
  }

  /** A sheet with a picture in it: instead of what was there, or drawn `over` it. */
  put({ bitmap, x, y }, over = false) {
    if (!over && x === 0 && y === 0 && bitmap.width === this.width && bitmap.height === this.height) return new Sheet(bitmap);
    const tiles = new Map(this.tiles);
    const last = (v, all) => Math.min(all - 1, Math.floor((v - 1) / TILE));
    for (let row = Math.max(0, Math.floor(y / TILE)); row <= last(y + bitmap.height, this.down); row++) {
      for (let col = Math.max(0, Math.floor(x / TILE)); col <= last(x + bitmap.width, this.across); col++) {
        const i = row * this.across + col;
        const at = this.cell(i);
        const c = new OffscreenCanvas(at.w, at.h).getContext('2d');
        if (this.tiles.has(i)) c.drawImage(this.tiles.get(i), 0, 0);
        else c.drawImage(this.base, -at.x, -at.y);
        if (!over) c.clearRect(x - at.x, y - at.y, bitmap.width, bitmap.height);
        c.drawImage(bitmap, x - at.x, y - at.y);
        tiles.set(i, c.canvas.transferToImageBitmap());
      }
    }
    return new Sheet(this.base, tiles);
  }

  /** All of it as one bitmap. */
  flat() {
    if (!this.tiles.size) return this.base;
    const c = new OffscreenCanvas(this.width, this.height);
    this.drawOn(c.getContext('2d'));
    return c.transferToImageBitmap();
  }
}

export const asSheet = (image) => (image instanceof Sheet ? image : new Sheet(image));

/** Draws a sheet or an ordinary picture at full size. */
export function draw(c, image, x = 0, y = 0) {
  if (image instanceof Sheet) image.drawOn(c, x, y);
  else c.drawImage(image, x, y);
}

/** Draws it at another size. Good enough to look at, not to save: see-through spots may be off. */
export function drawSized(c, image, x, y, scale) {
  if (!(image instanceof Sheet)) { c.drawImage(image, x, y, image.width * scale, image.height * scale); return; }
  c.drawImage(image.base, x, y, image.width * scale, image.height * scale);
  for (const [i, tile] of image.tiles) {
    const at = image.cell(i);
    c.drawImage(tile, x + at.x * scale, y + at.y * scale, at.w * scale, at.h * scale);
  }
}
