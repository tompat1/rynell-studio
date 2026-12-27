import { aiFill } from './aifill.js';
import { addTo, along, closeLayer, dab, openLayer } from './brush.js';
import { boxMean, dilate, threshold } from './masks.js';
import { drawPoster } from './poster.js';
import { createZoom } from './zoom.js';

const MAX_SIDE = 2048; // prototype limit: bigger photos are scaled down
const $ = (id) => document.getElementById(id);
const view = $('view');
const g = view.getContext('2d');
const stage = $('stage');
const o = $('over').getContext('2d'); // outlines and the brush, sharp at any zoom

let photo = null; // the opened bitmap, for running it again
let doc = null; // { w, h, background, original }
let layers = []; // bottom to top: { id, label, bitmap, x, y, scale, visible, home, group }
let cuts = []; // everything that was cut out: { id, order, area, shape: { bitmap, x, y }, host, ai }
let selected = new Set(); // layer ids
let groups = {}; // group id: name
let depth = 0; // picks in the current state
let picksRunning = 0;
let tool = 'move'; // or pick, erase, restore
let onBackground = false; // the Background row is selected
let stroke = null; // the brush stroke being made
let cursor = null; // where the brush is, in window pixels: { clientX, clientY }
let pan = null; // dragging the photo around: { x, y }
let spaceDown = false;
const fingers = new Map(); // touches on the stage
let pinch = null;
let strokesRunning = 0; // strokes on the background that the engine is working on (also in picksRunning)
let waiting = []; // those strokes, shown until they are done: { canvas, x, y }
let afterStroke = []; // answers from the engine that came in during a stroke
let backJobs = {}; // what to do when the engine has changed the background, by token
let history = [];
let nextId = 1;
let drag = null;
let marquee = null; // the box being drawn with Pick object: { a, b } in photo pixels
let summary = null;

const worker = new Worker(new URL('./engine.worker.js', import.meta.url), { type: 'module' });

// Progress stays up while work is going on; other messages leave after enough time to read them.
let hideTimer = 0;
const say = (text, busy = false) => {
  clearTimeout(hideTimer);
  $('status').classList.remove('gone');
  if (!busy) hideTimer = setTimeout(() => $('status').classList.add('gone'), Math.max(4000, text.length * 60));
  $('status').textContent = text;
  $('status').classList.toggle('busy', busy);
};
const chosen = () => layers.filter((l) => selected.has(l.id));
const membersOf = (l) => (l.group ? layers.filter((o) => o.group === l.group) : [l]);

// Everything undo has to bring back. `depth` tells how many picks the engine should have done.
const snapshot = () => ({ layers: layers.map((l) => ({ ...l })), groups: { ...groups }, background: doc.background, cuts, depth });
const remember = (entry = snapshot()) => {
  history.push(entry);
  if (history.length > 60) history.shift();
};

// --- drawing ------------------------------------------------------------------------------------
const drawLayer = (c, l) => c.drawImage(l.bitmap, l.x, l.y, l.bitmap.width * l.scale, l.bitmap.height * l.scale);

// While a layer and everything it was cut out in front of are untouched, its original pixels are
// drawn (the patch covers a thin rim around it too). So opening a photo changes nothing.
const atHome = (l) => l.visible && l.x === l.home.x && l.y === l.home.y && l.scale === l.home.scale;
const box = (l) => ({ x0: l.x, y0: l.y, x1: l.x + l.bitmap.width * l.scale, y1: l.y + l.bitmap.height * l.scale });
const around = (ls) => ls.map(box).reduce((a, b) => ({
  x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1)
}));
const touch = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
function untouched(i) {
  const l = layers[i];
  if (!l.patch || !atHome(l)) return false;
  const area = box({ ...l.patch, scale: 1 });
  const below = layers.slice(0, i);
  if (below.some((o) => (!o.patch || !atHome(o) || (o.minOrder ?? o.order) < l.order) && touch(area, box(o)))) return false;
  // Layers cut out after this one must still be in place under it.
  return cuts.every((o) => o.order <= l.order || !touch(area, o.area) || below.some((b) => (b.id === o.id || b.merged?.includes(o.id)) && atHome(b)));
}

function paint(c) {
  c.imageSmoothingQuality = 'high';
  c.drawImage(doc.background, 0, 0);
  if (stroke?.under) c.drawImage(stroke.under.canvas, 0, 0);
  layers.forEach((l, i) => {
    if (!l.visible) return;
    if (untouched(i)) c.drawImage(l.patch.bitmap, l.patch.x, l.patch.y);
    else drawLayer(c, l);
  });
}

const zoom = createZoom(stage, view, () => doc, () => {
  $('zoom-now').textContent = `${Math.round(zoom.at.s * 100)}%`;
  $('zoom-fit').setAttribute('aria-pressed', zoom.isFitted());
  renderOver();
});
const cssScale = () => zoom.at.s;

function render() {
  if (!doc) return;
  g.clearRect(0, 0, doc.w, doc.h);
  paint(g);
  renderOver();
}

/** Everything that isn't part of the picture. In photo pixels, on a canvas that covers the stage. */
function renderOver() {
  const sharp = devicePixelRatio || 1;
  const w = Math.round(stage.clientWidth * sharp);
  const h = Math.round(stage.clientHeight * sharp);
  if (o.canvas.width !== w || o.canvas.height !== h) Object.assign(o.canvas, { width: w, height: h });
  o.setTransform(1, 0, 0, 1, 0, 0);
  o.clearRect(0, 0, w, h);
  const { s, x, y } = zoom.at;
  o.setTransform(s * sharp, 0, 0, s * sharp, x * sharp, y * sharp);
  const px = 1 / s;
  if (marquee) {
    const m = marqueeBox();
    o.lineWidth = 2 * px;
    o.strokeStyle = '#ff6a00';
    o.setLineDash([8 * px, 5 * px]);
    o.strokeRect(m.x, m.y, m.w, m.h);
    o.setLineDash([]);
  }
  if (brushing()) { renderBrush(px); return; }
  const shown = chosen().filter((l) => l.visible);
  if (!shown.length) return;
  o.strokeStyle = '#00e5ff';
  if (shown.length > 1) {
    o.lineWidth = px;
    for (const l of shown) o.strokeRect(l.x, l.y, l.bitmap.width * l.scale, l.bitmap.height * l.scale);
  }
  const b = around(shown);
  o.lineWidth = 2 * px;
  o.strokeRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
  o.fillStyle = '#ff6a00';
  o.fillRect(b.x1 - 7 * px, b.y1 - 7 * px, 14 * px, 14 * px);
}

/** A click in the list or photo. Shift or Cmd/Ctrl adds or removes; in the list, Shift takes a range. */
let anchor = null;
function choose(ls, e, range) {
  onBackground = false;
  const ids = ls.map((l) => l.id);
  if (range && e.shiftKey && layers.some((l) => l.id === anchor)) {
    const [a, b] = [layers.findIndex((l) => l.id === anchor), layers.findIndex((l) => l.id === ids[0])].sort((p, q) => p - q);
    selected = new Set([...layers.slice(a, b + 1).map((l) => l.id), ...ids]);
    return;
  }
  anchor = ids[0];
  if (e.shiftKey || e.metaKey || e.ctrlKey) {
    const drop = ids.every((id) => selected.has(id));
    for (const id of ids) if (drop) selected.delete(id); else selected.add(id);
  } else selected = new Set(ids);
}

function row(ls, name, rename) {
  const li = document.createElement('li');
  const on = ls.every((l) => selected.has(l.id));
  li.classList.toggle('on', on);
  const main = document.createElement('button');
  main.className = 'pickrow';
  main.dataset.key = `${rename.key}-row`;
  main.setAttribute('aria-pressed', on);
  const c = document.createElement('canvas');
  c.width = c.height = 88;
  const b = around(ls);
  const s = 84 / Math.max(b.x1 - b.x0, b.y1 - b.y0);
  const cg = c.getContext('2d');
  cg.setTransform(s, 0, 0, s, 44 - ((b.x0 + b.x1) / 2) * s, 44 - ((b.y0 + b.y1) / 2) * s);
  for (const l of ls) drawLayer(cg, l);
  main.append(c, name);
  main.onclick = (e) => { choose(ls, e, true); update(); };
  main.ondblclick = () => {
    const text = prompt('Name', name);
    if (text) { remember(); rename.to(text); update(); }
  };
  const shown = ls.some((l) => l.visible);
  const eye = document.createElement('button');
  eye.textContent = shown ? 'Hide' : 'Show';
  eye.className = shown ? '' : 'off';
  eye.dataset.key = `${rename.key}-eye`;
  eye.setAttribute('aria-label', `${eye.textContent} ${name}`);
  eye.onclick = () => { remember(); for (const l of ls) l.visible = !shown; update(); };
  li.append(main, eye);
  return li;
}

/** What the brush works on when it isn't a layer. */
function backgroundRow() {
  const li = document.createElement('li');
  const on = onBackground && !selected.size;
  li.classList.toggle('on', on);
  const main = document.createElement('button');
  main.className = 'pickrow';
  main.dataset.key = 'bg-row';
  main.setAttribute('aria-pressed', on);
  const c = document.createElement('canvas');
  c.width = c.height = 88;
  const s = 84 / Math.max(doc.w, doc.h);
  c.getContext('2d').drawImage(doc.background, 44 - (doc.w * s) / 2, 44 - (doc.h * s) / 2, doc.w * s, doc.h * s);
  main.append(c, 'Background');
  main.onclick = () => { selected = new Set(); onBackground = true; update(); };
  li.append(main);
  return li;
}

function list() {
  const focus = document.activeElement?.dataset?.key;
  const rows = [];
  let open = null;
  for (const l of [...layers].reverse()) {
    if (l.group && l.group !== open) {
      const head = row(membersOf(l), groups[l.group], { key: `g${l.group}`, to: (t) => { groups[l.group] = t; } });
      head.classList.add('group');
      rows.push(head);
    }
    open = l.group;
    const li = row([l], l.label, { key: `l${l.id}`, to: (t) => { l.label = t; } });
    li.classList.toggle('member', Boolean(l.group));
    rows.push(li);
  }
  if (doc) rows.push(backgroundRow());
  $('layers').replaceChildren(...rows);
  if (focus) document.querySelector(`[data-key="${focus}"]`)?.focus();

  const n = selected.size;
  const whole = wholeGroup();
  $('hint').hidden = layers.length < 2 || n > 1;
  $('actions').hidden = !n;
  $('merge').textContent = n > 1 ? `Merge ${n} layers` : 'Merge down';
  $('merge').disabled = n === 1 && layers[0].id === [...selected][0];
  $('group').textContent = whole ? 'Ungroup' : 'Group';
  $('group').disabled = !whole && n < 2;
  $('brush').hidden = !brushing();
  $('brush-on').textContent = `${tool === 'erase' ? 'Erase' : 'Restore'}: ${n > 1 ? `${n} layers` : n ? chosen()[0].label : onBackground ? 'Background' : 'nothing selected yet'}`;
  $('undo').disabled = !history.length || picksRunning > 0;
  $('reset').disabled = $('save').disabled = !doc;
  $('ai').disabled = !summary || picksRunning > 0 || !openHoles().length;
}
const update = () => { render(); list(); };

// --- opening --------------------------------------------------------------------------------------
async function decode(blob) {
  try {
    return await createImageBitmap(blob, { imageOrientation: 'from-image' });
  } catch {
    // SVG and other formats that only an <img> can read.
    const img = new Image();
    img.src = URL.createObjectURL(blob);
    await img.decode();
    const w = img.naturalWidth || 1024;
    const h = img.naturalHeight || 1024;
    const c = new OffscreenCanvas(w, h);
    c.getContext('2d').drawImage(img, 0, 0, w, h);
    URL.revokeObjectURL(img.src);
    return c.transferToImageBitmap();
  }
}

async function shrink(bmp) {
  const s = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  return s === 1 ? bmp : createImageBitmap(bmp, { resizeWidth: Math.round(bmp.width * s), resizeHeight: Math.round(bmp.height * s), resizeQuality: 'high' });
}

async function openPhoto(blob) {
  try {
    start(await shrink(await decode(blob)));
  } catch {
    say('That file could not be read as an image.');
  }
}

function start(bmp) {
  photo = bmp;
  doc = { w: bmp.width, h: bmp.height, background: bmp };
  layers = [];
  cuts = [];
  groups = {};
  depth = 0;
  picksRunning = strokesRunning = 0;
  waiting = [];
  afterStroke = [];
  backJobs = {};
  stroke = null;
  onBackground = false;
  history = [];
  drag = null;
  selected = new Set();
  summary = null;
  view.width = doc.w;
  view.height = doc.h;
  $('empty').hidden = true;
  view.hidden = $('zoom').hidden = false;
  render();
  zoom.fit();
  toPhoto();
  list();
  say('Starting…', true);
  worker.postMessage({ type: 'open', bitmap: bmp, filler: $('filler').value });
}

// Another fill means the holes must be made again, so ask before throwing edits away.
$('filler').onchange = () => {
  if (!photo) return;
  if (!history.length || confirm('Run the photo again with this fill? Your edits will be lost.')) start(photo);
};

async function addImage(blob) {
  if (!doc) return openPhoto(blob);
  try {
    const bmp = await shrink(await decode(blob));
    const scale = Math.min(1, (doc.w * 0.6) / bmp.width, (doc.h * 0.6) / bmp.height);
    remember();
    addLayer({ label: 'added image', bitmap: bmp, x: (doc.w - bmp.width * scale) / 2, y: (doc.h - bmp.height * scale) / 2, scale }, true);
    selected = new Set([layers.at(-1).id]);
    update();
  } catch {
    say('That file could not be read as an image.');
  }
}

/** Removes layers that went into a new one, and shows them again in the patches of layers cut after them. */
function joinIn(all, ids) {
  const old = all.filter((o) => ids.includes(o.id)).sort((a, b) => b.order - a.order);
  return all.filter((o) => !ids.includes(o.id)).map((o) => {
    const under = o.patch ? old.filter((a) => a.patch && a.order < o.order && touch(box({ ...a.patch, scale: 1 }), box({ ...o.patch, scale: 1 }))) : [];
    if (!under.length) return o;
    return { ...o, patch: paintInto(o.patch, under.map((a) => a.patch)) };
  });
}

/** A copy of a patch with other images drawn on it, inside its own shape. */
function paintInto(patch, images) {
  const c = new OffscreenCanvas(patch.bitmap.width, patch.bitmap.height);
  const cg = c.getContext('2d');
  cg.drawImage(patch.bitmap, 0, 0);
  cg.globalCompositeOperation = 'source-atop';
  for (const i of images) cg.drawImage(i.bitmap, i.x - patch.x, i.y - patch.y);
  return { bitmap: c.transferToImageBitmap(), x: patch.x, y: patch.y };
}

/** A part was cut out of a layer: the part goes right on top of what is left. */
function splitInto({ id, piece, x, y, patch, rest }) {
  if (drag) endDrag();
  const l = layers.find((o) => o.id === id);
  if (!l) return;
  remember();
  const at = (p) => ({ x: p.x + x * p.scale, y: p.y + y * p.scale, scale: p.scale });
  const part = { ...l, ...at(l), id: nextId++, bitmap: piece, home: at(l.home), src: { ...l.src, x: l.src.x + x, y: l.src.y + y }, auto: false, base: `part of ${l.label}`, label: `part of ${l.label}`, merged: null, patch: null };
  l.bitmap = rest;
  if (l.patch) {
    const ox = l.home.x + patch.x;
    const oy = l.home.y + patch.y;
    // What is left shows the filled hole; the part shows the original pixels.
    const hole = new OffscreenCanvas(patch.bitmap.width, patch.bitmap.height);
    const hg = hole.getContext('2d');
    hg.drawImage(patch.bitmap, 0, 0);
    hg.globalCompositeOperation = 'source-in';
    hg.drawImage(rest, -patch.x, -patch.y);
    l.patch = paintInto(l.patch, [{ bitmap: hole, x: ox, y: oy }]);
    part.patch = { bitmap: patch.bitmap, x: ox, y: oy };
    // In front of the layer it came from, behind everything cut before that.
    const start = l.minOrder ?? l.order;
    part.order = (start + Math.max(-1, ...cuts.map((c) => c.order).filter((o) => o < start))) / 2;
    part.minOrder = undefined;
  }
  // The hole is in the layer it came from, so its shape is kept in that layer's own pixels.
  cuts = [...cuts, { id: part.id, order: part.order ?? Infinity, area: part.patch ? box({ ...part.patch, scale: 1 }) : { x0: 0, y0: 0, x1: 0, y1: 0 }, shape: patch, host: id, off: { x, y } }];
  layers.splice(layers.indexOf(l) + 1, 0, part);
  selected = new Set([part.id]);
  update();
}

/** The background with some layers put back in it: what a new layer is cut from. */
function sceneWith(ids) {
  if (!ids?.length) return doc.background;
  const c = new OffscreenCanvas(doc.w, doc.h);
  const cg = c.getContext('2d');
  cg.drawImage(doc.background, 0, 0);
  for (const l of layers) if (ids.includes(l.id) && l.patch) cg.drawImage(l.patch.bitmap, l.patch.x, l.patch.y);
  return c.transferToImageBitmap();
}

function addLayer(l, top, background) {
  const same = layers.filter((o) => o.base === l.label).length;
  const layer = { id: nextId++, scale: 1, visible: true, group: null, auto: !top, ...l, base: l.label, label: same ? `${l.label} ${same + 1}` : l.label };
  layer.home = { x: layer.x, y: layer.y, scale: layer.scale };
  layer.src = top ? { bitmap: layer.bitmap, x: 0, y: 0 } : { bitmap: sceneWith(l.absorbed), x: layer.x, y: layer.y };
  if (top) {
    layers.push(layer);
    return;
  }
  // The engine finds things from front to back, so each new one goes under the rest.
  layer.order = cuts.length;
  const cut = { id: layer.id, order: layer.order, area: box({ ...layer.patch, scale: 1 }), shape: layer.patch };
  // What went into this layer has no hole of its own any more.
  const without = (all) => (layer.merged ? all.map((c) => (layer.merged.includes(c.id) ? { ...c, gone: true } : c)) : all);
  const insert = (state) => {
    if (l.absorbed?.length) state.layers = joinIn(state.layers, l.absorbed);
    state.cuts = without(state.cuts);
    state.layers.unshift({ ...layer });
    state.background = background;
    state.cuts = [...state.cuts, cut];
  };
  if (l.picked) {
    // A pick is a step of its own. If it lands during a drag, it comes before the drag.
    remember(drag ? { ...drag.before, layers: drag.before.layers.map((o) => ({ ...o })) } : snapshot());
    depth++;
    if (drag) { insert(drag.before); drag.before.depth = depth; }
    selected = new Set([layer.id]);
  } else {
    // Automatic layers aren't a step: earlier steps get them too.
    for (const state of history) insert(state);
    if (drag) insert(drag.before);
  }
  if (l.absorbed?.length) {
    layer.merged = layers.filter((o) => l.absorbed.includes(o.id)).flatMap((o) => [o.id, ...(o.merged ?? [])]);
    layers = joinIn(layers, l.absorbed);
    dissolve();
  }
  layers.unshift(layer);
  cuts = [...without(cuts), cut];
  doc.background = background;
}

// A tooltip that would run off the right side of the window opens to the left instead.
for (const b of document.querySelectorAll('header [data-tip]')) {
  b.onpointerenter = b.onfocus = () => b.classList.toggle('left', b.getBoundingClientRect().left + 240 > innerWidth);
}

let ready = false;
worker.onmessage = ({ data }) => {
  if (data.type === 'ready') ready = true;
  if (data.type === 'status') say(data.text, true);
  if (data.type === 'found' && !data.count) say('No clear objects found. Use Pick object and click something.');
  if (data.type === 'layer') {
    addLayer({ label: data.label, bitmap: data.bitmap, x: data.x, y: data.y, patch: data.patch, picked: data.picked, absorbed: data.absorbed, info: data.info }, false, data.background);
    update();
  }
  if (data.type === 'split') splitInto(data);
  if (data.type === 'painted') {
    const finish = () => (backJobs[data.token] ? backgroundDone(data) : painted(data));
    if (stroke) afterStroke.push(finish);
    else finish();
  }
  if (data.type === 'done') {
    summary = data;
    list();
    const n = layers.filter((l) => l.auto).length;
    say(`${n} ${n === 1 ? 'layer' : 'layers'} in ${((data.total - data.load) / 1000).toFixed(1)} s (${data.provider === 'webgpu' ? 'graphics chip' : 'processor'}), plus ${(data.load / 1000).toFixed(1)} s loading models. Drag things around, or use Pick object for anything it missed.`);
  }
  if (data.type === 'picked' || (data.type === 'error' && ['pick', 'paint', 'heal'].some((t) => data.of.startsWith(t)))) {
    if (backJobs[data.token]) forget(data.token);
    picksRunning = Math.max(0, picksRunning - 1);
    list();
  }
  if (data.type === 'picked' && data.ok) setTool('move');
  if (data.type === 'picked') say(data.ok ? 'Made a layer of it. ' + (data.box ? 'Drag it to move it.' : 'Only got a part? Undo, then drag a box around all of it.') : 'Could not find a clear shape there. Try again.');
  if (data.type === 'error') say(`Something went wrong: ${data.text}`);
};
worker.onerror = (e) => say(`The layer engine could not start: ${e.message}`);

// --- pointer --------------------------------------------------------------------------------------
const probe = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true });
function layerAt(x, y) {
  for (const l of [...layers].reverse()) {
    if (!l.visible) continue;
    probe.clearRect(0, 0, 1, 1);
    probe.drawImage(l.bitmap, (l.x - x), (l.y - y), l.bitmap.width * l.scale, l.bitmap.height * l.scale);
    if (probe.getImageData(0, 0, 1, 1).data[3] > 60) return l;
  }
  return null;
}
const toDoc = (e) => {
  const r = view.getBoundingClientRect();
  return { x: ((e.clientX - r.left) * doc.w) / r.width, y: ((e.clientY - r.top) * doc.h) / r.height };
};

function marqueeBox() {
  const fit = (v, max) => Math.min(max, Math.max(0, v));
  const { a, b } = marquee;
  const x = fit(Math.min(a.x, b.x), doc.w);
  const y = fit(Math.min(a.y, b.y), doc.h);
  return { x, y, w: fit(Math.max(a.x, b.x), doc.w) - x, h: fit(Math.max(a.y, b.y), doc.h) - y };
}
function pickWith(message) {
  picksRunning++;
  worker.postMessage({ ...message, filler: $('filler').value });
  list();
}
function pickAt(p) {
  if (layerAt(p.x, p.y)) say('That is already part of a layer. To cut it out again with more around it, drag a box around that part.');
  else pickWith({ type: 'pick', x: p.x, y: p.y });
}
function pickIn(m) {
  // Layers that lie in the box, more or less: they may be parts of the same thing.
  const shown = layers.filter((l) => l.visible);
  const inside = shown.filter((l) => {
    if (!l.patch || !atHome(l)) return false;
    const b = box(l);
    const w = Math.min(b.x1, m.x + m.w) - Math.max(b.x0, m.x);
    const h = Math.min(b.y1, m.y + m.h) - Math.max(b.y0, m.y);
    return w > 0 && h > 0 && (w * h) / ((b.x1 - b.x0) * (b.y1 - b.y0)) > 0.8;
  });
  // If the box mostly covers another layer, cut the part out of that layer.
  const count = new Map();
  const N = 14;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const l = layerAt(m.x + ((i + 0.5) * m.w) / N, m.y + ((j + 0.5) * m.h) / N);
    if (l && !inside.includes(l)) count.set(l, (count.get(l) ?? 0) + 1);
  }
  const [host, hits] = [...count].sort((a, b) => b[1] - a[1])[0] ?? [null, 0];
  if (hits > (N * N) / 2) {
    pickWith({ type: 'pickSplit', id: host.id, bitmap: host.bitmap, box: { x: (m.x - host.x) / host.scale, y: (m.y - host.y) / host.scale, w: m.w / host.scale, h: m.h / host.scale } });
    return;
  }
  pickWith({
    type: 'pickBox',
    box: m,
    layers: shown.filter((l) => l.patch && atHome(l)).map((l) => ({ id: l.id, bitmap: l.bitmap, x: l.x, y: l.y, patch: l.patch, order: l.order, inside: inside.includes(l) }))
  });
}

stage.onpointerdown = (e) => {
  if (!doc || e.target.closest('#zoom')) return;
  if (e.pointerType === 'touch') {
    fingers.set(e.pointerId, e);
    if (fingers.size === 2) return startPinch();
    if (fingers.size > 2 || pinch) return;
  }
  // Space and drag, or the middle button, moves the photo with any tool.
  if (!stroke && !drag && !marquee && (e.button === 1 || (e.button === 0 && spaceDown))) {
    e.preventDefault();
    pan = { x: e.clientX, y: e.clientY };
    stage.setPointerCapture(e.pointerId);
    showCursor();
    return;
  }
  if (e.button !== 0 || pan) return;
  const p = toDoc(e);
  if (brushing()) {
    if (!stroke && startStroke(p)) stage.setPointerCapture(e.pointerId);
    return;
  }
  if (tool === 'pick') {
    marquee = { a: p, b: p };
    stage.setPointerCapture(e.pointerId);
    return;
  }
  const near = 14 / cssScale();
  const shown = chosen().filter((l) => l.visible);
  const b = shown.length ? around(shown) : null;
  const resize = Boolean(b) && Math.abs(p.x - b.x1) < near && Math.abs(p.y - b.y1) < near;
  const hit = resize ? null : layerAt(p.x, p.y);
  const adding = e.shiftKey || e.metaKey || e.ctrlKey;
  let narrow = null;
  if (hit) {
    // A click on one of several selected layers only narrows the selection if it isn't a drag.
    if (selected.has(hit.id) && !adding) narrow = selected.size > membersOf(hit).length ? hit : null;
    else choose(membersOf(hit), e, false);
  } else if (!resize && !adding) { selected = new Set(); onBackground = false; }
  if (resize || (hit && selected.has(hit.id))) {
    const items = chosen().map((l) => ({ l, x: l.x, y: l.y, scale: l.scale }));
    drag = { items, box: b ?? around(chosen()), p, resize, narrow, before: snapshot(), moved: false };
    stage.setPointerCapture(e.pointerId);
  }
  update();
};
stage.onpointermove = (e) => {
  if (!doc) return;
  if (fingers.has(e.pointerId)) fingers.set(e.pointerId, e);
  if (pinch) return movePinch();
  if (pan) {
    zoom.by(e.clientX - pan.x, e.clientY - pan.y);
    pan = { x: e.clientX, y: e.clientY };
    return;
  }
  const p = toDoc(e);
  if (brushing()) {
    // All the points since the last frame, so fast strokes stay round.
    if (stroke) for (const q of e.getCoalescedEvents?.() ?? []) strokeTo(toDoc(q));
    if (stroke) strokeTo(p);
    cursor = e.target.closest('#zoom') ? null : { clientX: e.clientX, clientY: e.clientY };
    if (stroke) renderSoon();
    else renderOver();
    return;
  }
  if (marquee) {
    marquee.b = p;
    render();
    return;
  }
  if (!drag) {
    if (tool === 'move') showCursor(layerAt(p.x, p.y) ? 'move' : '');
    return;
  }
  const dx = p.x - drag.p.x;
  const dy = p.y - drag.p.y;
  if (!drag.moved && Math.hypot(dx, dy) * cssScale() < 3) return;
  drag.moved = true;
  const b = drag.box;
  const w = b.x1 - b.x0;
  const h = b.y1 - b.y0;
  const f = drag.resize ? Math.max(0.05, 1 + (dx * w + dy * h) / (w * w + h * h)) : 1;
  for (const { l, x, y, scale } of drag.items) {
    l.x = drag.resize ? b.x0 + (x - b.x0) * f : x + dx;
    l.y = drag.resize ? b.y0 + (y - b.y0) * f : y + dy;
    l.scale = scale * f;
  }
  render();
};
stage.onpointerleave = () => { if (cursor && !stroke) { cursor = null; renderOver(); } };
stage.onpointerup = stage.onpointercancel = (e) => {
  if (!doc) return;
  fingers.delete(e.pointerId);
  if (pinch) {
    if (!fingers.size) pinch = null;
    return;
  }
  if (pan) {
    pan = null;
    showCursor();
    return;
  }
  if (stroke) {
    if (e.type === 'pointercancel') cancelStroke();
    else endStroke();
    return;
  }
  if (marquee) {
    const m = marqueeBox();
    const { a } = marquee;
    marquee = null;
    render();
    if (e.type === 'pointercancel') return;
    if (Math.max(m.w, m.h) * cssScale() < 6) pickAt(a);
    else if (Math.min(m.w, m.h) * cssScale() < 6) say('That box is too thin. Drag from one corner to the opposite one.');
    else pickIn(m);
    return;
  }
  endDrag();
};
/** The mouse pointer for the tool, or for what is under it. */
function showCursor(over = '') {
  stage.dataset.cursor = pan ? 'grabbing' : spaceDown ? 'grab' : tool === 'pick' ? 'pick' : brushing() ? 'brush' : over;
}

// Two fingers zoom and move the photo. What the first finger had started is dropped.
function startPinch() {
  if (stroke) cancelStroke();
  marquee = null;
  if (drag) for (const { l, x, y, scale } of drag.items) Object.assign(l, { x, y, scale });
  drag = pan = cursor = null;
  update();
  pinch = grip();
}
function grip() {
  const [a, b] = [...fingers.values()];
  return { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2, d: Math.max(20, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)) };
}
function movePinch() {
  if (fingers.size !== 2) return;
  const now = grip();
  zoom.by(now.x - pinch.x, now.y - pinch.y);
  zoom.to((zoom.at.s * now.d) / pinch.d, now.x, now.y);
  pinch = now;
}

// Two fingers on a trackpad or the mouse wheel move the photo; pinching, or Cmd/Ctrl/Alt with the wheel, zooms.
stage.addEventListener('wheel', (e) => {
  if (!doc) return;
  e.preventDefault();
  if (pinch || pan) return;
  const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? stage.clientHeight : 1;
  if (e.ctrlKey || e.metaKey || e.altKey) {
    const d = Math.max(-60, Math.min(60, (e.deltaY || e.deltaX) * unit));
    zoom.to(zoom.at.s * Math.exp(-d * 0.01), e.clientX, e.clientY);
  } else if (e.shiftKey && !e.deltaX) zoom.by(-e.deltaY * unit, 0);
  else zoom.by(-e.deltaX * unit, -e.deltaY * unit);
}, { passive: false });

$('zoom-in').onclick = () => zoom.step(1);
$('zoom-out').onclick = () => zoom.step(-1);
$('zoom-now').onclick = () => zoom.to(1);
$('zoom-fit').onclick = () => zoom.fit();

// After a mouse click on a button, the keyboard goes back to the photo: for Space and the arrow keys.
// The photo only shows a focus ring when it was reached with Tab.
let tabbed = false;
addEventListener('keydown', (e) => { tabbed = e.key === 'Tab'; }, true);
addEventListener('pointerdown', () => { tabbed = false; }, true);
const toPhoto = () => view.focus({ preventScroll: true });
view.onfocus = () => view.classList.toggle('ring', tabbed);
addEventListener('click', (e) => { if (doc && e.detail > 0 && e.target.closest('button')) toPhoto(); });

// Space is for moving the photo while the mouse is over it. Elsewhere it still presses buttons.
const holdsSpace = (e) => e.code === 'Space' && doc && stage.matches(':hover') && !e.target.matches('button:focus-visible, select:focus-visible');
addEventListener('keydown', (e) => {
  if (!holdsSpace(e)) return;
  e.preventDefault();
  if (spaceDown || stroke || drag || marquee) return;
  spaceDown = true;
  cursor = null;
  showCursor();
  renderOver();
});
const spaceUp = () => { spaceDown = false; showCursor(); };
addEventListener('keyup', (e) => {
  if (e.code !== 'Space' || !spaceDown) return;
  e.preventDefault(); // or a focused button would be pressed
  spaceUp();
});
addEventListener('blur', spaceUp);

const full = $('full');
full.hidden = !document.fullscreenEnabled;
full.onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => say('The browser did not allow full screen.'));
document.onfullscreenchange = () => {
  const on = Boolean(document.fullscreenElement);
  full.setAttribute('aria-pressed', on);
  full.setAttribute('aria-label', on ? 'Leave full screen' : 'Full screen');
};

function endDrag() {
  if (drag?.moved) remember(drag.before);
  else if (drag?.narrow) selected = new Set(membersOf(drag.narrow).map((l) => l.id));
  drag = null;
  update();
}

// --- brush ----------------------------------------------------------------------------------------
const brushing = () => tool === 'erase' || tool === 'restore';
const radius = () => Number($('size').value) / 2 / cssScale();
let frame = 0;
const renderSoon = () => { frame ||= requestAnimationFrame(() => { frame = 0; render(); }); };

function renderBrush(px) {
  // Rubbed out of the background, and being filled in.
  const marks = [...waiting, ...(stroke?.mask && !stroke.under ? [{ canvas: stroke.mask.canvas, x: 0, y: 0 }] : [])];
  for (const m of marks) {
    const c = context(m.canvas.width, m.canvas.height);
    c.drawImage(m.canvas, 0, 0);
    c.globalCompositeOperation = 'source-in';
    c.fillStyle = '#ff6a00';
    c.fillRect(0, 0, m.canvas.width, m.canvas.height);
    o.globalAlpha = 0.55;
    o.drawImage(c.canvas, m.x, m.y);
    o.globalAlpha = 1;
  }
  if (!cursor || spaceDown) return;
  const r = radius();
  const mid = toDoc(cursor);
  const circle = () => { o.beginPath(); o.arc(mid.x, mid.y, r, 0, 7); };
  if (tool === 'restore' && !stroke) {
    // A look at what would come back.
    const [l] = chosen();
    const from = l ? l.src : onBackground ? { bitmap: photo, x: 0, y: 0 } : null;
    const at = l ?? { x: 0, y: 0, scale: 1 };
    if (from && selected.size < 2) {
      o.save();
      o.beginPath();
      o.rect(0, 0, doc.w, doc.h);
      o.clip();
      circle();
      o.clip();
      o.globalAlpha = 0.6;
      o.drawImage(from.bitmap, at.x - from.x * at.scale, at.y - from.y * at.scale, from.bitmap.width * at.scale, from.bitmap.height * at.scale);
      o.restore();
    }
  }
  for (const [colour, width] of [['#000', 4], ['#fff', 2]]) {
    circle();
    o.strokeStyle = colour;
    o.lineWidth = width * px;
    o.stroke();
  }
}

function startStroke(p) {
  const no = (text) => { say(text); return false; };
  if (!summary) return no('Still finding the layers. Try again in a moment.');
  if (picksRunning > strokesRunning) return no('Wait until the current step is done.');
  const restore = tool === 'restore';
  if (!selected.size && !onBackground) {
    const hit = layerAt(p.x, p.y);
    if (!hit && restore) return no('First click what to restore in the Layers list.');
    if (hit) selected = new Set([hit.id]);
    else onBackground = true;
  }
  const ls = chosen().filter((l) => l.visible);
  if (selected.size && !ls.length) return no('That layer is hidden. Show it first.');
  if (restore && ls.length > 1) return no('Restore works on one layer at a time. Click one in the Layers list.');
  stroke = { before: snapshot(), restore, last: p, path: [p], r: radius(), area: { x0: p.x, y0: p.y, x1: p.x, y1: p.y }, work: ls.map((l) => openLayer(l, restore)) };
  if (!ls.length) {
    stroke.mask = context(doc.w, doc.h);
    if (restore) stroke.under = context(doc.w, doc.h);
  }
  touchAt(p);
  list();
  render();
  return true;
}

function touchAt(p) {
  const { r, area, work, mask, under } = stroke;
  for (const w of work) dab(w, p, r);
  if (mask) addTo(mask, p, r);
  if (under) {
    under.globalCompositeOperation = 'copy';
    under.drawImage(mask.canvas, 0, 0);
    under.globalCompositeOperation = 'source-in';
    under.drawImage(photo, 0, 0);
  }
  Object.assign(area, { x0: Math.min(area.x0, p.x - r), y0: Math.min(area.y0, p.y - r), x1: Math.max(area.x1, p.x + r), y1: Math.max(area.y1, p.y + r) });
}
function strokeTo(p) {
  along(stroke.last, p, stroke.r, touchAt);
  stroke.last = p;
  stroke.path.push(p);
}

function strokeOver() {
  stroke = null;
  for (const f of afterStroke.splice(0)) f();
  update();
}
function cancelStroke() {
  for (const w of stroke.work) Object.assign(w.l, w.saved);
  strokeOver();
}

function endStroke() {
  const { work, area, mask, restore, before, path, r } = stroke;
  if (mask) {
    brushBackground(mask, area, restore, path, r);
    return strokeOver();
  }
  const done = work.map((w) => ({ l: w.l, moved: closeLayer(w, area) })).filter((w) => w.moved);
  if (!done.length) {
    say(`That didn’t touch ${work.length > 1 ? 'the selected layers' : work[0].l.label}. To brush something else, click it in the Layers list.`);
    return strokeOver();
  }
  remember(before);
  for (const { l, moved } of done) {
    // Then there is a hole to look into, though the layer is still in its place.
    if (!restore) l.worn = true;
    // Holes in this layer, and the hole it left in another one, are measured from its corner.
    if (moved.x || moved.y) cuts = cuts.map((c) => {
      if (c.host === l.id) return { ...c, shape: { ...c.shape, x: c.shape.x - moved.x, y: c.shape.y - moved.y }, off: { x: c.off.x - moved.x, y: c.off.y - moved.y } };
      return c.host !== undefined && c.id === l.id ? { ...c, off: { x: c.off.x + moved.x, y: c.off.y + moved.y } } : c;
    });
  }
  strokeOver();
}

/**
 * A long thin stroke in short pieces. The fill model sees a small picture, so a long hole would be
 * shrunk a lot and come back as a smear. Rubbing back and forth over one spot stays one hole.
 */
function shortPieces(whole, path, r) {
  const steps = path.slice(1).map((p, i) => Math.hypot(p.x - path[i].x, p.y - path[i].y));
  const length = steps.reduce((a, b) => a + b, 0);
  const n = Math.round(length / Math.max(96, r * 3.3));
  if (n < 2) return [whole];
  const px = whole.canvas.getImageData(0, 0, whole.canvas.canvas.width, whole.canvas.canvas.height).data;
  let covered = 0;
  for (let i = 3; i < px.length; i += 4) if (px[i] > 127) covered++;
  if (covered < length * r * 2 * 0.7) return [whole];

  const at = (d) => {
    let i = 0;
    while (i < steps.length - 1 && d > steps[i]) d -= steps[i++];
    const t = steps[i] ? Math.min(1, d / steps[i]) : 0;
    return { i, x: path[i].x + (path[i + 1].x - path[i].x) * t, y: path[i].y + (path[i + 1].y - path[i].y) * t };
  };
  return Array.from({ length: n }, (_, k) => {
    const a = at((length * k) / n);
    const b = at((length * (k + 1)) / n);
    const points = [a, ...path.slice(a.i + 1, b.i + 1), b];
    const x = Math.floor(Math.min(...points.map((p) => p.x)) - r);
    const y = Math.floor(Math.min(...points.map((p) => p.y)) - r);
    const c = context(Math.ceil(Math.max(...points.map((p) => p.x)) + r) - x, Math.ceil(Math.max(...points.map((p) => p.y)) + r) - y);
    const put = (p) => addTo(c, { x: p.x - x, y: p.y - y }, r);
    put(a);
    points.slice(1).forEach((p, i) => along(points[i], p, r, put));
    return { canvas: c, x, y };
  });
}

/** The background is the engine's, so that later picks see it as it is now. */
function brushBackground(mask, area, restore, path, r) {
  const x = Math.max(0, Math.floor(area.x0));
  const y = Math.max(0, Math.floor(area.y0));
  const w = Math.min(doc.w, Math.ceil(area.x1)) - x;
  const h = Math.min(doc.h, Math.ceil(area.y1)) - y;
  if (w < 1 || h < 1) return;
  const part = context(w, h);
  part.drawImage(mask.canvas, -x, -y);
  const shape = { bitmap: part.canvas, x, y };
  const token = nextId++;
  const mark = { canvas: part.canvas, x, y };
  picksRunning++;
  strokesRunning++;
  if (!restore) {
    waiting.push(mark);
    backJobs[token] = { mark, done: ({ piece }) => {
      renew(piece);
      cuts = [...cuts, { id: token, order: -1, area: { x0: x, y0: y, x1: x + w, y1: y + h }, shape, healed: true }];
    } };
    const parts = shortPieces({ canvas: part, x, y }, path, r).map((q) => ({ bitmap: snap(q.canvas), x: q.x, y: q.y }));
    worker.postMessage({ type: 'heal', parts, token, filler: $('filler').value });
    return;
  }
  const old = context(w, h);
  old.drawImage(part.canvas, 0, 0);
  old.globalCompositeOperation = 'source-in';
  old.drawImage(photo, -x, -y);
  backJobs[token] = { done: () => {
    renew({ bitmap: old.canvas, x, y });
    // AI fill shouldn't go over what was brought back.
    const open = new Set(openHoles().filter((c) => c.host === undefined).map((c) => c.id));
    cuts = cuts.map((c) => {
      if (!open.has(c.id)) return c;
      const left = context(c.shape.bitmap.width, c.shape.bitmap.height);
      left.drawImage(c.shape.bitmap, 0, 0);
      left.globalCompositeOperation = 'destination-out';
      left.drawImage(part.canvas, x - c.shape.x, y - c.shape.y);
      return { ...c, shape: { ...c.shape, bitmap: left.canvas } };
    });
  } };
  worker.postMessage({ type: 'paint', bitmap: snap(old), x, y, token });
}
/** A copy to send away, so the canvas can still be used here. */
function snap(c) {
  const copy = new OffscreenCanvas(c.canvas.width, c.canvas.height);
  copy.getContext('2d').drawImage(c.canvas, 0, 0);
  return copy.transferToImageBitmap();
}

/** Layers in their place show a rim of the background around them: put new background pixels in it. */
function renew(piece, ls = layers) {
  for (const l of ls) {
    if (!l.patch || !touch(box({ ...piece, scale: 1 }), box({ ...l.patch, scale: 1 }))) continue;
    const rim = context(piece.bitmap.width, piece.bitmap.height);
    rim.drawImage(piece.bitmap, 0, 0);
    rim.globalCompositeOperation = 'destination-out';
    rim.drawImage(l.bitmap, l.home.x - piece.x, l.home.y - piece.y);
    l.patch = paintInto(l.patch, [{ ...piece, bitmap: rim.canvas }]);
  }
}

function forget(token) {
  waiting = waiting.filter((m) => m !== backJobs[token].mark);
  delete backJobs[token];
  strokesRunning--;
}
function backgroundDone(data) {
  const { done } = backJobs[data.token];
  if (drag) endDrag();
  forget(data.token);
  picksRunning--;
  remember();
  depth++;
  doc.background = data.background;
  done(data);
  update();
}

// --- actions --------------------------------------------------------------------------------------
/** The group id if exactly one whole group is selected. */
function wholeGroup() {
  const ls = chosen();
  const id = ls[0]?.group;
  return id && ls.every((l) => l.group === id) && ls.length === membersOf(ls[0]).length ? id : null;
}

/** The stack as blocks that move together: single layers and whole groups, bottom to top. */
function blocks() {
  const out = [];
  for (const l of layers) {
    if (l.group && out.at(-1)?.[0].group === l.group) out.at(-1).push(l);
    else out.push([l]);
  }
  return out;
}
/** Puts new layers right above the block that holds `top`. */
function insertAbove(top, items) {
  const bs = blocks();
  bs.splice(bs.findIndex((b) => b.includes(top)) + 1, 0, items);
  layers = bs.flat();
}
const isOn = (b) => b.some((l) => selected.has(l.id));
function shift(items, on, dir) {
  const order = items.map((_, i) => i);
  if (dir > 0) order.reverse();
  for (const i of order) {
    const j = i + dir;
    if (j >= 0 && j < items.length && on(items[i]) && !on(items[j])) [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}
function reorder(dir) {
  const ls = chosen();
  const id = ls[0].group;
  if (id && !wholeGroup() && ls.every((l) => l.group === id)) {
    // Part of one group: move inside it.
    const start = layers.findIndex((l) => l.group === id);
    const inner = shift(membersOf(ls[0]), (l) => selected.has(l.id), dir);
    layers.splice(start, inner.length, ...inner);
  } else layers = shift(blocks(), isOn, dir).flat();
}

/** Draws several layers into one. Pieces still in their place are joined with the photo's own pixels. */
function flatten(ls) {
  const inPlace = ls.every((l) => l.patch && untouched(layers.indexOf(l)));
  const b = around(inPlace ? ls.map((l) => ({ ...l.patch, scale: 1 })) : ls);
  const x = Math.floor(b.x0);
  const y = Math.floor(b.y0);
  const w = Math.ceil(b.x1) - x;
  const h = Math.ceil(b.y1) - y;
  const blank = () => {
    const c = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
    c.imageSmoothingQuality = 'high';
    c.translate(-x, -y);
    return c;
  };
  const out = blank();
  for (const l of ls) if (l.visible) drawLayer(out, l);
  const layer = { x, y, scale: 1, patch: null };
  if (inPlace) {
    // Cutting pieces apart leaves a thin seam between them. Where two pieces meet, and only there,
    // put the original pixels back.
    const original = blank();
    for (const l of ls) original.drawImage(l.patch.bitmap, l.patch.x, l.patch.y);
    const r = Math.min(10, Math.max(3, Math.round(Math.max(w, h) * 0.012)));
    const near = new Uint8Array(w * h);
    const all = new Uint8Array(w * h);
    for (const l of ls) {
      const one = blank();
      drawLayer(one, l);
      const px = one.getImageData(0, 0, w, h).data;
      const m = new Uint8Array(w * h).map((_, i) => (px[i * 4 + 3] > 127 ? 1 : 0));
      dilate(m, w, h, r).forEach((v, i) => { near[i] += v; });
      for (let i = 0; i < m.length; i++) all[i] |= m[i];
    }
    const closed = threshold(boxMean(Float32Array.from(dilate(all, w, h, r)), w, h, r), 0.9999);
    const to = out.getImageData(0, 0, w, h);
    const from = original.getImageData(0, 0, w, h).data;
    for (let i = 0; i < near.length; i++) {
      if (near[i] < 2 || !closed[i] || from[i * 4 + 3] < 255) continue;
      for (let k = 0; k < 4; k++) to.data[i * 4 + k] = from[i * 4 + k];
    }
    out.putImageData(to, 0, 0);
    layer.patch = { bitmap: original.canvas.transferToImageBitmap(), x, y };
    layer.order = Math.max(...ls.map((l) => l.order));
    layer.minOrder = Math.min(...ls.map((l) => l.minOrder ?? l.order));
    layer.merged = ls.flatMap((l) => [l.id, ...(l.merged ?? [])]);
  }
  layer.bitmap = out.canvas.transferToImageBitmap();
  // The one cut first came out of a picture that still had all the others in it.
  const first = ls.reduce((a, b) => ((b.minOrder ?? b.order) < (a.minOrder ?? a.order) ? b : a));
  layer.src = inPlace ? { bitmap: first.src.bitmap, x, y } : { bitmap: layer.bitmap, x: 0, y: 0 };
  return layer;
}

// --- AI fill --------------------------------------------------------------------------------------
const holds = (l, id) => l.id === id || l.merged?.includes(id);
/** Holes you can see into: what was cut out there has been moved, resized, hidden or deleted. */
function openHoles() {
  return cuts.filter((c) => {
    if (c.gone) return false;
    if (c.host === undefined) return !layers.some((l) => holds(l, c.id) && atHome(l) && !l.worn);
    const host = layers.find((l) => l.id === c.host);
    if (!host) return false;
    const near = (a, b) => Math.abs(a - b) < 0.5;
    return !layers.some((l) => holds(l, c.id) && l.visible && !l.worn && (l.id !== c.id ? atHome(l)
      : near(l.x, host.x + c.off.x * host.scale) && near(l.y, host.y + c.off.y * host.scale) && near(l.scale, host.scale)));
  });
}

const context = (w, h) => new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
const stencil = (c, shape) => { if (shape) c.drawImage(shape.bitmap, shape.x, shape.y); };
let paintJobs = {};

async function fillHoles() {
  let holes = openHoles();
  if (!holes.length || picksRunning) return;
  if (!localStorage.getItem('editor-ai-ok')) {
    if (!confirm('AI fill sends the part of the photo around the hole to Cloudflare, which fills it in and does not keep it. Everything else in the editor stays on this computer. Continue?')) return;
    localStorage.setItem('editor-ai-ok', '1');
  }
  // Holes that haven't had it yet; if all have, make a new version of them all.
  if (holes.some((c) => !c.ai)) holes = holes.filter((c) => !c.ai);
  const opened = photo;
  const seed = Math.floor(Math.random() * 1e9);
  picksRunning++;
  list();
  say('Filling in what is behind…', true);
  try {
    const jobs = [];
    const inPhoto = holes.filter((c) => c.host === undefined);
    if (inPhoto.length) {
      // The photo with only what is still in its place, and the holes minus what stands in them.
      const scene = context(doc.w, doc.h);
      scene.drawImage(doc.background, 0, 0);
      const hole = context(doc.w, doc.h);
      for (const c of inPhoto) stencil(hole, c.shape);
      hole.globalCompositeOperation = 'destination-out';
      layers.forEach((l, i) => {
        if (!l.patch || !atHome(l)) return;
        if (untouched(i)) stencil(scene, l.patch);
        else drawLayer(scene, l);
        drawLayer(hole, l);
      });
      jobs.push(aiFill(scene, hole, seed).then((r) => r && { ...r, holes: inPhoto }));
    }
    for (const id of new Set(holes.map((c) => c.host).filter((h) => h !== undefined))) {
      const host = layers.find((l) => l.id === id);
      const { width: w, height: h } = host.bitmap;
      const scene = context(w, h);
      if (host.patch) scene.drawImage(photo, -host.home.x, -host.home.y);
      else { scene.fillStyle = '#888'; scene.fillRect(0, 0, w, h); }
      scene.drawImage(host.bitmap, 0, 0);
      const hole = context(w, h);
      const own = holes.filter((c) => c.host === id);
      for (const c of own) stencil(hole, c.shape);
      jobs.push(aiFill(scene, hole, seed).then((r) => r && { ...r, holes: own, host: id }));
    }
    const results = (await Promise.all(jobs)).filter(Boolean);
    if (photo !== opened) return;
    if (!results.length) {
      picksRunning--;
      list();
      say('There is nothing to fill: something else covers the hole.');
      return;
    }
    const token = nextId++;
    const back = results.find((r) => r.host === undefined);
    paintJobs[token] = results;
    if (back) worker.postMessage({ type: 'paint', bitmap: await createImageBitmap(back.canvas), x: back.x, y: back.y, token });
    else painted({ token });
  } catch (err) {
    if (photo !== opened) return;
    picksRunning--;
    list();
    say(`${err.message} Nothing was changed.`);
  }
}

function painted({ background, token }) {
  const results = paintJobs[token];
  delete paintJobs[token];
  if (!results) return;
  if (drag) endDrag();
  picksRunning--;
  remember();
  if (background) {
    depth++;
    doc.background = background;
  }
  for (const r of results) {
    const only = (c, dx = 0, dy = 0) => {
      const m = context(r.canvas.width, r.canvas.height);
      m.drawImage(r.canvas, 0, 0);
      m.globalCompositeOperation = 'destination-in';
      m.drawImage(c.shape.bitmap, c.shape.x - r.x, c.shape.y - r.y);
      return { bitmap: m.canvas, x: r.x + dx, y: r.y + dy };
    };
    if (r.host === undefined) {
      // Layers cut after these holes were made show a rim of the old fill: renew it.
      for (const l of layers) {
        const seen = l.patch ? r.holes.filter((c) => !c.healed && c.order < l.order && touch(c.area, box({ ...l.patch, scale: 1 }))) : [];
        if (seen.length) l.patch = paintInto(l.patch, seen.map((c) => only(c)));
      }
      for (const c of r.holes) if (c.healed) renew(only(c));
    } else {
      const host = layers.find((l) => l.id === r.host);
      if (!host) continue;
      host.bitmap = paintInto({ bitmap: host.bitmap, x: 0, y: 0 }, r.holes.map((c) => only(c))).bitmap;
      if (host.patch) {
        const clip = context(host.bitmap.width, host.bitmap.height);
        for (const c of r.holes) stencil(clip, only(c));
        clip.globalCompositeOperation = 'destination-in';
        clip.drawImage(host.bitmap, 0, 0);
        host.patch = paintInto(host.patch, [{ bitmap: clip.canvas, x: host.home.x, y: host.home.y }]);
      }
    }
  }
  const done = new Set(results.flatMap((r) => r.holes.map((c) => c.id)));
  cuts = cuts.map((c) => (done.has(c.id) ? { ...c, ai: true } : c));
  update();
  say('Filled. Click AI fill again for another version, or Undo to go back.');
}
$('ai').onclick = fillHoles;

const actions = {
  up: () => reorder(1),
  down: () => reorder(-1),
  copy: () => {
    const ls = chosen();
    const ids = {};
    const copies = ls.map((l) => {
      const all = l.group && membersOf(l).every((o) => selected.has(o.id));
      if (all && !ids[l.group]) {
        ids[l.group] = nextId++;
        groups[ids[l.group]] = `${groups[l.group]} copy`;
      }
      const c = { ...l, id: nextId++, auto: false, patch: null, group: all ? ids[l.group] : null, label: `${l.label} copy`, x: l.x + doc.w * 0.04, y: l.y + doc.h * 0.04 };
      c.home = { x: c.x, y: c.y, scale: c.scale };
      return c;
    });
    insertAbove(ls.at(-1), copies);
    selected = new Set(copies.map((c) => c.id));
  },
  merge: () => {
    let ls = chosen();
    if (ls.length === 1) ls = layers.slice(Math.max(0, layers.indexOf(ls[0]) - 1), layers.indexOf(ls[0]) + 1);
    if (ls.length < 2) return;
    const size = (l) => l.bitmap.width * l.bitmap.height * l.scale * l.scale;
    const main = ls.reduce((a, b) => (size(b) > size(a) ? b : a));
    const whole = wholeGroup();
    const m = { ...main, patch: null, merged: null, ...flatten(ls), id: nextId++, auto: false, visible: true, group: null, worn: ls.some((l) => l.worn), label: whole ? groups[whole] : main.label };
    m.home = { x: m.x, y: m.y, scale: 1 };
    const id = ls[0].group;
    if (id && !whole && ls.every((l) => l.group === id)) {
      m.group = id;
      layers.splice(layers.indexOf(ls.at(-1)) + 1, 0, m);
    } else insertAbove(ls.at(-1), [m]);
    layers = layers.filter((l) => !ls.includes(l));
    selected = new Set([m.id]);
  },
  group: () => {
    const whole = wholeGroup();
    if (whole) {
      for (const l of chosen()) l.group = null;
      return;
    }
    const ls = chosen();
    if (ls.length < 2) return;
    const id = nextId++;
    groups[id] = `Group ${1 + Math.max(0, ...Object.values(groups).map((n) => Number(n.match(/^Group (\d+)$/)?.[1] ?? 0)))}`;
    const members = ls.map((l) => ({ ...l, group: id }));
    insertAbove(ls.at(-1), members);
    layers = layers.filter((l) => !ls.includes(l));
  },
  delete: () => {
    layers = layers.filter((l) => !selected.has(l.id));
    selected = new Set();
  }
};
/** A group of one is just a layer. */
function dissolve() {
  for (const l of layers) if (l.group && membersOf(l).length < 2) l.group = null;
}
function act(name) {
  if (!selected.size || drag || stroke) return;
  remember();
  actions[name]();
  dissolve();
  update();
}
$('actions').onclick = (e) => { if (e.target.dataset.do) act(e.target.dataset.do); };

function undo() {
  if (!history.length || drag || stroke || picksRunning) return;
  const s = history.pop();
  for (; depth > s.depth; depth--) worker.postMessage({ type: 'unpick' });
  ({ layers, groups, cuts } = s);
  doc.background = s.background;
  selected = new Set(chosen().map((l) => l.id));
  update();
}
$('undo').onclick = undo;
$('reset').onclick = () => { remember(); for (const l of layers) { Object.assign(l, l.home); l.visible = true; } update(); };
function setTool(name) {
  if (stroke) return;
  tool = name;
  for (const t of ['move', 'pick', 'erase', 'restore']) $(t).setAttribute('aria-pressed', t === name);
  showCursor();
  cursor = null;
  update();
}
$('erase').onclick = () => setTool('erase');
$('restore').onclick = () => setTool('restore');
$('size').oninput = () => { $('size-now').textContent = $('size').value; render(); };
$('move').onclick = () => setTool('move');
$('pick').onclick = () => setTool('pick');
$('save').onclick = async () => {
  const c = new OffscreenCanvas(doc.w, doc.h);
  paint(c.getContext('2d'));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(await c.convertToBlob({ type: 'image/png' }));
  a.download = 'editor.png';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
};

for (const [button, input, load] of [['open', 'file', openPhoto], ['add', 'file-add', addImage]]) {
  $(button).onclick = () => $(input).click();
  $(input).onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) load(f); };
}
addEventListener('dragover', (e) => { e.preventDefault(); $('stage').classList.add('over'); });
addEventListener('dragleave', () => $('stage').classList.remove('over'));
addEventListener('drop', (e) => {
  e.preventDefault();
  $('stage').classList.remove('over');
  const f = e.dataTransfer.files[0];
  if (f) (doc ? addImage : openPhoto)(f);
});
addEventListener('paste', (e) => {
  const f = [...e.clipboardData.files].find((x) => x.type.startsWith('image/'));
  if (f) (doc ? addImage : openPhoto)(f);
});
addEventListener('keydown', (e) => {
  if (stroke) {
    e.preventDefault();
    if (e.key === 'Escape') cancelStroke();
    return;
  }
  if ((e.metaKey || e.ctrlKey) && e.key === 'z') { e.preventDefault(); undo(); return; }
  if (!e.altKey && doc && !e.target.matches('select, input:not([type=range])')) {
    const look = { '+': () => zoom.step(1), '=': () => zoom.step(1), '-': () => zoom.step(-1), 0: zoom.fit, 1: () => zoom.to(1) }[e.key];
    if (look && !((e.metaKey || e.ctrlKey) && e.key === '1')) {
      e.preventDefault();
      look();
      return;
    }
  }
  if (e.metaKey || e.ctrlKey) {
    const key = e.key.toLowerCase();
    if (!selected.size || !['g', 'e'].includes(key)) return;
    e.preventDefault();
    if (key === 'e') act('merge');
    else if (Boolean(wholeGroup()) === e.shiftKey) act('group');
    return;
  }
  if (e.key === 'Escape' && marquee) {
    marquee = null;
    render();
    return;
  }
  if (e.altKey || e.target.matches('select, input:not([type=range])')) return;
  const next = { v: 'move', w: 'pick', e: 'erase', r: 'restore' }[e.key.toLowerCase()];
  if (next) setTool(next);
  if (e.key.toLowerCase() === 'f' && !full.hidden && !e.repeat) full.click();
  if (brushing() && (e.key === '[' || e.key === ']')) {
    const now = Number($('size').value);
    $('size').value = e.key === ']' ? Math.max(now + 2, now * 1.2) : Math.min(now - 2, now / 1.2);
    $('size').oninput();
  }
  if (!selected.size) return;
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); act('delete'); }
  const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (step && document.activeElement === view) {
    e.preventDefault();
    remember();
    const n = e.shiftKey ? 10 : 1;
    for (const l of chosen()) {
      l.x += step[0] * n;
      l.y += step[1] * n;
    }
    update();
  }
});

for (const name of ['campaign_06', 'campaign_04', 'campaign_05', 'thomas-coffee-800']) {
  const b = document.createElement('button');
  const img = new Image();
  img.src = `/samples/${name}.webp`;
  img.alt = `Try the sample ${name}`;
  b.append(img);
  b.onclick = async () => openPhoto(await (await fetch(img.src)).blob());
  $('samples').append(b);
}

// For the test script.
window.editor = { state: () => ({ zoom: { ...zoom.at }, photo, doc, layers, groups, cuts, holes: openHoles().map((c) => c.id), selected: [...selected], summary, history, ready }), paint, update, setSelected: (ids) => { selected = new Set(ids); update(); } };

// The poster behind the opening page: redrawn when the window or the text (font, samples) changes size.
const poster = new ResizeObserver(() => {
  if (!$('empty').hidden) drawPoster($('poster'), { w: $('welcome').offsetWidth, h: $('welcome').offsetHeight });
});
poster.observe($('poster'));
poster.observe($('welcome'));
