// The window that makes the finished picture bigger or sharper. Anyone can see what it does to their
// own picture. The first one can be saved for free; after that, saving needs Pro.
import { steadyWorker } from '../utils/steady.js';

const TRIED = 'editor-bigger-tried';
const HOW = { 1: 'Same size, sharper', 2: '2× bigger', 4: '4× bigger' };
const TYPES = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' };

/** The sizes a picture can get. `little`: a phone, a tablet or a computer with little memory. */
export function sizesFor(w, h, little) {
  const [side, area] = little ? [4096, 12e6] : [8192, 36e6];
  return [1, 2, 4].map((size) => ({ size, w: w * size, h: h * size, fits: Math.max(w, h) * size <= side && w * h * size * size <= area }));
}

/**
 * `draw()`: the picture as it would be saved, as a canvas. `step()`: something that changes when the
 * picture does. `saved(blob, end, size)`: hands over what was made.
 */
export function createBigger({ $, little, draw, step, isPro, askPro, saved, back }) {
  let worker = null;
  let from = null; // the picture as it is
  let made = null; // what the model made of it: { image, size, step }
  let have = null; // are the files on this device?
  let light = false; // the biggest one is, from finding objects
  let slow = false;
  let size = 2;
  let token = 0;
  let busy = ''; // or get, make, save
  let at = { x: 0.5, y: 0.5 }; // what is in the middle of the view
  let tried = false;
  try { tried = Boolean(localStorage.getItem(TRIED)); } catch { /* storage is off: once a visit */ }

  const sizes = () => sizesFor(from.width, from.height, little);
  const free = () => !isPro() && !tried;

  function panel(text = '') {
    const all = sizes();
    for (const b of $('bigger-sizes').children) {
      const s = all.find((o) => String(o.size) === b.dataset.size);
      b.disabled = !s.fits || Boolean(busy);
      b.setAttribute('aria-pressed', s.size === size && s.fits);
      b.lastChild.textContent = s.fits ? `${s.w} × ${s.h}` : 'too big';
    }
    const none = !all.some((s) => s.fits);
    $('bigger-go').hidden = Boolean(made) || Boolean(busy);
    $('bigger-go').disabled = have === null || none;
    $('bigger-go').textContent = have === false ? `Download ${light ? 3 : 10} MB and start` : 'Show me';
    $('bigger-busy').hidden = !busy || busy === 'save';
    $('bigger-done').hidden = !made;
    $('bigger-save').disabled = Boolean(busy);
    $('bigger-save').textContent = busy === 'save' ? 'Saving…' : 'Save picture';
    $('bigger-free').hidden = isPro();
    $('bigger-free').textContent = free() ? 'Your first one is free to save.' : 'You have saved your free one. With Pro there is no limit.';
    $('bigger-note').textContent = text || (none ? 'This picture is too big for this device.'
      : made ? 'Drag the picture to look around, and move the slider to compare.'
        : have === false ? 'The AI is downloaded once and runs on this device. Your picture isn’t sent anywhere.'
          : `It runs on this device. Your picture isn’t sent anywhere.${slow ? ' In this browser it can take a minute or more.' : ''}`);
  }
  function progress(part, text) {
    $('bigger-bar').value = part;
    $('bigger-text').textContent = text;
  }

  /** The before on the left, the after on the right, in the picture's new pixels. */
  function show() {
    const view = $('bigger-view');
    if (!from || !view.clientWidth) return;
    const sharp = devicePixelRatio || 1;
    const [w, h] = [Math.round(view.clientWidth * sharp), Math.round(view.clientHeight * sharp)];
    if (view.width !== w || view.height !== h) Object.assign(view, { width: w, height: h });
    const c = view.getContext('2d');
    c.clearRect(0, 0, w, h);
    c.imageSmoothingQuality = 'high';
    const k = made?.size ?? 1;
    // Before there is anything to compare: all of the picture. After: close enough to see it.
    const s = made ? Math.max(1, Math.min(w / (from.width * k), h / (from.height * k))) : Math.min(w / from.width, h / from.height);
    const [W, H] = [from.width * k * s, from.height * k * s];
    const place = (all, room, part) => (all <= room ? (room - all) / 2 : Math.min(0, Math.max(room - all, room / 2 - part * all)));
    const [x, y] = [place(W, w, at.x), place(H, h, at.y)];
    c.drawImage(from, x, y, W, H);
    if (!made) return;
    const line = (Number($('bigger-line').value) / 100) * w;
    c.save();
    c.beginPath();
    c.rect(line, 0, w, h);
    c.clip();
    c.globalCompositeOperation = 'source-atop'; // see-through parts stay that
    c.globalAlpha = Number($('bigger-strength').value) / 100;
    c.drawImage(made.image, x, y, W, H);
    c.restore();
    c.fillStyle = '#ff6a00';
    c.fillRect(line - sharp, 0, 2 * sharp, h);
    c.font = `600 ${14 * sharp}px Inter, sans-serif`;
    c.textBaseline = 'middle';
    for (const [word, right] of [['Before', true], ['After', false]]) { // on its own side of the line, if there is room
      const wide = c.measureText(word).width + 16 * sharp;
      const left = right ? line - wide - 8 * sharp : line + 8 * sharp;
      if (left < 0 || left + wide > w) continue;
      c.fillStyle = '#000b';
      c.fillRect(left, 8 * sharp, wide, 26 * sharp);
      c.fillStyle = '#fff';
      c.fillText(word, left + 8 * sharp, 21.5 * sharp);
    }
    view.dataset.room = JSON.stringify([W, H, w, h]);
  }

  function forget() {
    made?.image.close();
    made = null;
  }
  const stopWorker = () => { worker?.terminate(); worker = null; busy = ''; token++; };
  function startWorker() {
    worker = steadyWorker(() => new Worker(new URL('./bigger.worker.js', import.meta.url), { type: 'module' }));
    worker.onmessage = ({ data }) => {
      if (data.type === 'have') {
        ({ have } = data);
        light = data.runtime ?? light;
        slow = data.slow ?? slow;
        if (busy === 'get') make(); else panel();
      }
      if (data.type === 'getting') progress(data.part, `Downloading, ${Math.floor(data.part * 100)}%`);
      if (data.type === 'notgot') { busy = ''; panel(data.text ? `The download stopped: ${data.text}` : 'Download stopped. The finished parts are kept.'); }
      if (data.token !== token) return;
      if (data.type === 'part') {
        const s = data.left === null ? 0 : Math.ceil(data.left / 1000);
        progress(data.part, `Drawing it anew, ${Math.floor(data.part * 100)}%${s > 5 ? `, about ${s} seconds left` : ''}`);
      }
      if (data.type === 'made') {
        busy = '';
        made = { image: data.image, size, step: step() };
        $('bigger-line').value = 50;
        $('bigger-strength').value = 100;
        panel();
        show();
        $('bigger-line').focus({ preventScroll: true });
      }
      if (data.type === 'failed') { busy = ''; panel('This device could not do it. Try a smaller size, or crop the picture first.'); }
    };
    worker.onerror = () => { busy = ''; panel('This could not be started. Reload the page and try again.'); };
  }
  async function make() {
    busy = 'make';
    token++;
    const mine = token;
    progress(0, 'Getting ready…');
    panel();
    const bitmap = await createImageBitmap(from);
    if (mine === token) worker.postMessage({ type: 'make', bitmap, size, token }, [bitmap]);
  }

  $('bigger-sizes').append(...Object.entries(HOW).map(([id, name]) => {
    const b = document.createElement('button');
    b.dataset.size = id;
    b.append(name, document.createElement('small'));
    b.onclick = () => {
      if (Number(id) === size && made) return;
      size = Number(id);
      askPro(null);
      if (made) { forget(); make(); } else panel();
      show();
    };
    return b;
  }));
  $('bigger-go').onclick = () => {
    if (have) { make(); return; }
    busy = 'get';
    progress(0, 'Downloading, 0%');
    panel();
    worker.postMessage({ type: 'get' });
  };
  $('bigger-stop').onclick = () => {
    const what = busy;
    worker.postMessage({ type: 'stop' });
    busy = '';
    token++;
    panel(what === 'make' ? 'Stopped.' : '');
  };
  $('bigger-line').oninput = $('bigger-strength').oninput = show;
  let drag = null;
  $('bigger-view').onpointerdown = (e) => {
    if (!made) return;
    drag = { x: e.clientX, y: e.clientY, at };
    $('bigger-view').setPointerCapture(e.pointerId);
  };
  $('bigger-view').onpointermove = (e) => {
    if (!drag) return;
    const [W, H, w, h] = JSON.parse($('bigger-view').dataset.room);
    const sharp = devicePixelRatio || 1;
    const move = (part, by, all, room) => (all <= room ? 0.5 : Math.min(1 - room / 2 / all, Math.max(room / 2 / all, part - (by * sharp) / all)));
    at = { x: move(drag.at.x, e.clientX - drag.x, W, w), y: move(drag.at.y, e.clientY - drag.y, H, h) };
    show();
  };
  $('bigger-view').onpointerup = $('bigger-view').onpointercancel = () => { drag = null; };

  $('bigger-save').onclick = async () => {
    if (!made || busy) return;
    if (!isPro() && tried) { askPro('editor-bigger'); return; }
    askPro(null);
    busy = 'save';
    panel();
    const end = $('bigger-type').value;
    const mine = made;
    try {
      const c = new OffscreenCanvas(from.width * mine.size, from.height * mine.size);
      const g = c.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.drawImage(from, 0, 0, c.width, c.height);
      g.globalCompositeOperation = 'source-atop';
      g.globalAlpha = Number($('bigger-strength').value) / 100;
      g.drawImage(mine.image, 0, 0);
      if (end === 'jpg') { // has no see-through parts
        g.globalAlpha = 1;
        g.globalCompositeOperation = 'destination-over';
        g.fillStyle = '#fff';
        g.fillRect(0, 0, c.width, c.height);
      }
      const blob = await c.convertToBlob({ type: TYPES[end], quality: 0.92 });
      if (made !== mine) return; // closed meanwhile
      if (blob.type !== TYPES[end]) { busy = ''; panel('This browser can’t make WebP. Choose JPG or PNG.'); return; }
      if (free()) {
        tried = true;
        try { localStorage.setItem(TRIED, '1'); } catch { /* it is free again next visit */ }
      }
      busy = '';
      saved(blob, end, mine.size);
      $('bigger-box').close();
    } catch (err) {
      console.error(err);
      busy = '';
      panel('The picture could not be saved. Try a smaller size.');
    }
  };

  $('bigger-close').onclick = () => $('bigger-box').close();
  $('bigger-box').onclick = (e) => { if (e.target === $('bigger-box')) $('bigger-box').close(); }; // outside it
  $('bigger-box').onclose = () => {
    if ($('bigger-box').open) return; // the event comes a little later: it is open again
    stopWorker();
    // Someone who went to look at Pro finds their picture again.
    if (!$('bigger-hint').childElementCount || isPro()) forget();
    from = null;
    askPro(null);
    back();
  };

  return {
    open() {
      askPro(null);
      from = draw();
      if (made && made.step !== step()) forget();
      const fits = sizes().filter((s) => s.fits).map((s) => s.size);
      if (made) ({ size } = made);
      else size = fits.includes(2) ? 2 : fits[0] ?? 1;
      if (!made) at = { x: 0.5, y: 0.5 };
      busy = '';
      have = null;
      $('bigger-box').showModal();
      startWorker();
      panel();
      show();
    },
    refresh: () => { if (from) panel(); },
    stop: () => { stopWorker(); forget(); }
  };
}
