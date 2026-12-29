// AI styles: sends the picture, made small, to be redrawn in a style, and fits the answer to where it came from.
import { LONG, ask } from './aifill.js';

export const AI_STYLES = {
  game: 'Game cover', manga: 'Manga', anime: 'Anime', cyber: 'Cyberpunk',
  eighties: 'Retro 80s', sixties: '60s hippie', soul: '70s soul', comic: 'Pop comic'
};

/**
 * `scene(c, k)` draws the picture on a 2d context that is already placed, `k` being how big. `f` is the part
 * to redraw: { x, y, w, h }. `service` is { styleUrl, who }.
 * Returns { bitmap, x, y, scale, credits }: the picture as a layer that covers the part.
 */
export async function aiStyle({ f, scene }, style, { styleUrl, who }, seed) {
  const s = LONG / Math.max(f.w, f.h);
  const [w, h] = [f.w, f.h].map((n) => Math.max(256, Math.round((n * s) / 16) * 16)); // what the model takes
  const send = new OffscreenCanvas(w, h).getContext('2d');
  send.fillStyle = '#fff';
  send.fillRect(0, 0, w, h);
  send.setTransform(w / f.w, 0, 0, h / f.h, -f.x * (w / f.w), -f.y * (h / f.h));
  scene(send, Math.min(1, s));
  const image = await send.canvas.convertToBlob({ type: 'image/png' });
  const { images: [answer], credits } = await ask({ url: styleUrl, who, name: 'AI styles' }, image, w, h, seed, { style });

  // Back in the shape of the part, or a few pixels past it, so no edge of the photo shows.
  const out = new OffscreenCanvas(Math.ceil(f.w * s), Math.ceil(f.h * s));
  const c = out.getContext('2d');
  c.imageSmoothingQuality = 'high';
  c.drawImage(answer, 0, 0, out.width, out.height);
  answer.close();
  if (style === 'manga') { // now and then the model leaves a thing in colour
    c.globalCompositeOperation = 'saturation';
    c.fillStyle = '#808080';
    c.fillRect(0, 0, out.width, out.height);
  }
  const scale = Math.max(f.w / out.width, f.h / out.height);
  return { bitmap: out.transferToImageBitmap(), x: f.x + (f.w - out.width * scale) / 2, y: f.y + (f.h - out.height * scale) / 2, scale, credits };
}
