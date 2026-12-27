// Where the photo is on the stage: zoom, pan, pinch. Only moves the canvas; the picture isn't redrawn.
const EDGE = 16; // room around a photo that fits
const MAX = 16;

/**
 * `size()` gives the photo's { w, h } or null. `moved()` is called when the view changed.
 * `at` is { s, x, y }: screen pixels per photo pixel, and the photo's top left corner on the stage.
 */
export function createZoom(stage, view, size, moved) {
  const at = { s: 1, x: 0, y: 0 };
  const exact = { x: 0, y: 0 }; // `at` is rounded to whole pixels; this isn't, so zooming doesn't drift
  let fitted = true;

  const fitScale = () => {
    const { w, h } = size();
    return Math.max(0.01, Math.min((stage.clientWidth - EDGE * 2) / w, (stage.clientHeight - EDGE * 2) / h));
  };
  // In the middle when all of it fits. Otherwise free, as long as some of it is in the middle of the
  // stage: so it can't get lost, and zooming never has to pull it away from the mouse.
  const hold = (pos, length, room) => {
    if (at.s <= fitScale() * 1.001) return (room - length) / 2;
    return Math.min(room / 2, Math.max(room / 2 - length, pos));
  };
  function place() {
    const { w, h } = size();
    exact.x = hold(exact.x, w * at.s, stage.clientWidth);
    exact.y = hold(exact.y, h * at.s, stage.clientHeight);
    at.x = Math.round(exact.x);
    at.y = Math.round(exact.y);
    view.style.width = `${w * at.s}px`;
    view.style.height = `${h * at.s}px`;
    view.style.left = `${at.x}px`;
    view.style.top = `${at.y}px`;
    view.style.imageRendering = at.s >= 3 ? 'pixelated' : '';
    moved();
  }
  /** Zooms so that the point under (x, y), in window pixels, stays there. Without a point: the middle. */
  function to(s, x, y) {
    if (!size()) return;
    const box = stage.getBoundingClientRect();
    const px = x === undefined ? stage.clientWidth / 2 : x - box.left;
    const py = y === undefined ? stage.clientHeight / 2 : y - box.top;
    const fit = fitScale();
    const next = Math.min(Math.max(MAX, fit), Math.max(Math.min(1, fit) / 2, s));
    exact.x = px - ((px - exact.x) / at.s) * next;
    exact.y = py - ((py - exact.y) / at.s) * next;
    at.s = next;
    fitted = false;
    place();
  }
  function by(dx, dy) {
    if (!size()) return;
    exact.x += dx;
    exact.y += dy;
    fitted = false;
    place();
  }
  function fit() {
    if (!size()) return;
    at.s = fitScale();
    fitted = true;
    place();
  }
  /** One step in or out, along round numbers. */
  function step(dir) {
    const stops = [0.05, 0.1, 0.17, 0.25, 0.33, 0.5, 0.67, 1, 1.5, 2, 3, 4, 6, 8, 12, 16];
    to((dir > 0 ? stops.find((v) => v > at.s * 1.01) : stops.findLast((v) => v < at.s * 0.99)) ?? at.s);
  }
  // Another window size: a fitted photo keeps fitting, a zoomed one keeps its zoom.
  new ResizeObserver(() => { if (size()) (fitted ? fit : place)(); }).observe(stage);

  return { at, to, by, fit, step, isFitted: () => fitted };
}
