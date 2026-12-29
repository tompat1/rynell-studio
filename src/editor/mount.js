import './editor.css';
import markup from './markup.html?raw';
import van from '../assets/campaigns/campaign_06.webp';
import hoodie from '../assets/campaigns/campaign_04.webp';
import billboard from '../assets/campaigns/campaign_05.webp';
import portrait from '../assets/thomas-coffee-800.webp';
import game from '../assets/styles/game.webp';
import manga from '../assets/styles/manga.webp';
import anime from '../assets/styles/anime.webp';
import cyber from '../assets/styles/cyber.webp';
import eighties from '../assets/styles/eighties.webp';
import sixties from '../assets/styles/sixties.webp';
import soul from '../assets/styles/soul.webp';
import comic from '../assets/styles/comic.webp';
import { aiFill } from './aifill.js';
import { AI_STYLES, aiStyle } from './aistyle.js';
import { areaOf, boxOf, corners, createMagnet, oval, pathOf } from './lasso.js';
import { addTo, along, closeLayer, dab, openLayer } from './brush.js';
import { HANDLES, handleAt, move, resize, shaped, whole } from './crop.js';
import { enhance, measure, mild, sameFix } from './enhance.js';
import { EFFECTS, LOOKS, SETTINGS, dress, effect, effectsOf, padOf } from './effects.js';
import { FONTS, STYLE, drawText, fontsReady, isProFont, loadFont } from './text.js';
import { boxMean, bounds, dilate, threshold } from './masks.js';
import { isProject, pack, unpack } from './project.js';
import { drawPoster } from './poster.js';
import { Sheet, asSheet, draw, drawSized } from './sheet.js';
import { SHAPES, canSlide, cutFor, drawShape, suggest } from './shapes.js';
import { createBigger } from './bigger.js';
import { STYLES, canStyle, renamed, stylize } from './styles.js';
import { createPosts } from './posts.js';
import { layOut } from './templates.js';
import { createZoom } from './zoom.js';
import { steadyWorker } from '../utils/steady.js';

// Bigger photos are scaled down. A computer can take the full size of most cameras: 24 megapixels.
// Phones and tablets close a page that uses too much memory, and so may a computer with little of it.
const { userAgent, maxTouchPoints, deviceMemory = 8 } = navigator;
const LITTLE = /Android|iPhone|iPad|Mobile/.test(userAgent) || (/Mac/.test(userAgent) && maxTouchPoints > 1) || deviceMemory <= 4;
const MAX_SIDE = LITTLE ? 2048 : 7000;
const MAX_PIXELS = 24.6e6;
const SAMPLES = [[van, 'a van'], [hoodie, 'a hoodie'], [billboard, 'a billboard'], [portrait, 'a portrait']];
/** The ways to select, and what to do with each. */
const HOW = {
  object: 'Click what you want, or drag a box around it.',
  box: 'Rectangle: drag from corner to corner. Hold Shift for a square.',
  oval: 'Circle: drag an oval. Hold Shift to make it round.',
  lasso: 'Lasso: hold and draw around it. Let go to close the line.',
  polygon: 'Polygon: click from corner to corner, and the first one to finish.',
  magnet: 'Magnetic lasso: hold and follow the edge, or click and follow it. Esc lets go of the nearest node.'
};
const MODES = Object.keys(HOW);
const AI_EXAMPLES = { game, manga, anime, cyber, eighties, sixties, soul, comic }; // one portrait in each AI style

/**
 * Puts the editor in `root`. Returns { stop, refresh }: `stop` takes it away again; call `refresh`
 * when the answer of `isPro` has changed. `askPro(id)` is called when someone without Pro wants an
 * extra, and with null when a note about it can go.
 * `ai`: { url, styleUrl, who, credits, buy } where AI fill sends part of the photo and AI styles the picture;
 * `who` gives the fields that say who asks (the Pro key). Without `ai` there is neither. `credits` asks how many
 * AI credits are left: { left, extra, each, renews }, or null. `buy`: { label, about, pack, open }
 * to get more of them, `pack` at a time.
 * `onUse(what, detail)`: told when someone opens something ('open'), makes layers ('layers', 'all' or
 * 'pick', once each for a photo), enhances the photo ('enhance'), uses AI fill ('fill'), begins with a template ('template', which), makes a picture
 * bigger ('bigger', how much) or saves ('save', the format). For counting; never gets anything of the photo.
 */
export function mountEditor(root, { ai = null, onUse = () => {}, isPro = () => true, askPro = () => {} } = {}) {
  root.innerHTML = markup;
  const gone = new AbortController();
  const { signal } = gone;
  const listen = (type, fn, options) => addEventListener(type, fn, { signal, capture: options === true });
  const $ = (id) => root.querySelector(`#${id}`);
  const view = $('view');
  const g = view.getContext('2d');
  const stage = $('stage');
  const o = $('over').getContext('2d'); // outlines and the brush, sharp at any zoom

  let photo = null; // the opened bitmap, for running it again
  let doc = null; // { w, h, background, crop, look, fix, style, design }; design: it began as a template
  let layers = []; // bottom to top: { id, label, bitmap, x, y, scale, visible, home, group, look, fx, fix, own, ai }; own: not a part of the photo; in a template also slot (the photo's place), sample, role and first (its words)
  let cuts = []; // everything that was cut out: { id, order, area, shape: { bitmap, x, y }, host, ai }
  let selected = new Set(); // layer ids
  let tab = 'design'; // of the panel: 'layers', 'design' or 'ai'
  let groups = {}; // group id: name
  let depth = 0; // picks in the current state
  let picksRunning = 0;
  let fillNote = false; // the note about AI fill and Pro is showing
  let tool = 'move'; // or pick, erase, restore, crop, text
  let onBackground = false; // the Background row is selected
  let stroke = null; // the brush stroke being made
  let cursor = null; // where the brush is, in window pixels: { clientX, clientY }
  let pan = null; // dragging the photo around: { x, y }
  let spaceDown = false;
  const fingers = new Map(); // touches on the stage
  let pinch = null;
  let cropBox = null; // while cropping: the box as it is now
  let cropDrag = null;
  let textAt = null; // where the text tool was pressed
  /** Is this key meant for a field? */
  const typing = (e) => e.target.matches?.('textarea, select, input:not([type=range])');
  /** Keys pressed elsewhere on the page, such as in the search window, are not for the editor. */
  const inside = (e) => e.composedPath().includes(root); // also if what was clicked has been redrawn since
  const mine = (e) => inside(e) || e.target === document.body || e.target === document.documentElement;
  let strokesRunning = 0; // strokes on the background that the engine is working on (also in picksRunning)
  let waiting = []; // those strokes, shown until they are done: { canvas, x, y }
  let afterStroke = []; // answers from the engine that came in during a stroke
  let backJobs = {}; // what to do when the engine has changed the background, by token
  let history = [];
  let future = []; // what undo took back: { now, step }
  let savedAt; // the latest step when the work was last saved
  let reopened = false; // this came from a project file
  let fileName = 'picture'; // without the ending
  let projectFile = null; // where the project was saved, if the browser lets us write to it again
  let nextId = 1;
  let shapeChoices = {}; // what was chosen for a post shape: id: { on, fit, at }
  let drag = null;
  let marquee = null; // the box being drawn with Select: { a, b, even } in photo pixels
  let mode = 'object'; // how Select selects: or box, oval, lasso, polygon, magnet
  let trace = null; // the line being drawn with one of the last three: see startTrace
  let traced = 0; // when the last one was finished with a click
  let held = null; // an outline that is being cut out
  let summary = null;
  let showOld = false; // showing the photo as it was before it was enhanced

  const worker = steadyWorker(() => new Worker(new URL('./engine.worker.js', import.meta.url), { type: 'module' }));

  // Progress stays up while work is going on; other messages leave after enough time to read them.
  let hideTimer = 0;
  const say = (text, busy = false) => {
    clearTimeout(hideTimer);
    $('status').classList.remove('gone');
    if (!busy) hideTimer = setTimeout(() => $('status').classList.add('gone'), Math.max(4000, text.length * 60));
    $('status').textContent = text;
    $('status').classList.toggle('busy', busy);
  };
  /** Takes away a message about something that is over. */
  const hush = (busy = false) => { if (busy || !$('status').classList.contains('busy')) $('status').classList.add('gone'); };
  const chosen = () => layers.filter((l) => selected.has(l.id));
  const membersOf = (l) => (l.group ? layers.filter((o) => o.group === l.group) : [l]);

  // Everything undo has to bring back. `depth` tells how many picks the engine should have done.
  const snapshot = () => ({ layers: layers.map((l) => ({ ...l })), groups: { ...groups }, background: doc.background, crop: doc.crop, look: doc.look, fix: doc.fix, style: doc.style, cuts, depth });
  const remember = (entry = snapshot()) => {
    future = [];
    history.push(entry);
    if (history.length > 60) history.shift();
  };

  // --- drawing ------------------------------------------------------------------------------------
  const drawLayer = (c, l) => c.drawImage(l.bitmap, l.x, l.y, l.bitmap.width * l.scale, l.bitmap.height * l.scale);
  const dressed = (l) => Boolean(l.look || l.fx);
  /** A thousandth of the photo's short side. */
  const pixel = () => Math.min(doc.w, doc.h) / 1000;
  /** One size of an effect, in the layer's own pixels: a thousandth of the photo's short side. */
  const unit = (l) => Math.min(doc.w, doc.h) / 1000 / l.home.scale;
  /** The layer enhanced, and with its look and effect. */
  function showLayer(c, l) {
    const fix = showOld ? null : l.fix;
    if (!dressed(l) && !fix) return drawLayer(c, l);
    const fresh = stroke?.work.some((w) => w.l === l);
    const { bitmap, pad, k } = dress({ ...l, fix }, unit(l), { fresh, quick: fresh || sliding });
    const s = l.scale / k;
    c.drawImage(bitmap, l.x - pad * s, l.y - pad * s, bitmap.width * s, bitmap.height * s);
  }
  /** The photo's own pixels, for a layer that is still in its place. */
  function showPatch(c, l) {
    const { bitmap: raw, x, y } = l.patch;
    if (!l.fix || showOld) { c.drawImage(raw, x, y); return; }
    const fresh = stroke?.work.some((w) => w.l === l);
    const { bitmap } = dress({ bitmap: raw, fix: l.fix }, pixel(), { fresh, quick: fresh || sliding });
    c.drawImage(bitmap, x, y, raw.width, raw.height);
  }

  // While a layer and everything it was cut out in front of are untouched, its original pixels are
  // drawn (the patch covers a thin rim around it too). So opening a photo changes nothing.
  const atHome = (l) => l.visible && l.x === l.home.x && l.y === l.home.y && l.scale === l.home.scale;
  const box = (l) => ({ x0: l.x, y0: l.y, x1: l.x + l.bitmap.width * l.scale, y1: l.y + l.bitmap.height * l.scale });
  /** The box with the effect around the layer. */
  const wideBox = (l) => {
    const b = box(l);
    const pad = l.fx ? padOf(l, unit(l)) * l.scale : 0;
    return { x0: b.x0 - pad, y0: b.y0 - pad, x1: b.x1 + pad, y1: b.y1 + pad };
  };
  const around = (ls, of = box) => ls.map(of).reduce((a, b) => ({
    x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1)
  }));
  const touch = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
  function untouched(i, look = doc.look) {
    const l = layers[i];
    if (look || dressed(l) || !l.patch || !atHome(l) || !sameFix(l.fix, doc.fix)) return false;
    const area = box({ ...l.patch, scale: 1 });
    const below = layers.slice(0, i);
    if (below.some((o) => (!o.patch || !atHome(o) || dressed(o) || (o.minOrder ?? o.order) < l.order) && touch(area, wideBox(o)))) return false;
    // Layers cut out after this one must still be in place under it.
    return cuts.every((o) => o.order <= l.order || !touch(area, o.area) || below.some((b) => (b.id === o.id || b.merged?.includes(o.id)) && atHome(b) && !dressed(b)));
  }

  /** The picture as it is seen and saved. */
  function paint(c) {
    if (!doc.style) { paintPlain(c); return; }
    // The style is drawn over everything together. While something moves, a smaller drawing will do.
    const k = drag || stroke || sliding ? Math.min(1, 1200 / Math.max(doc.w, doc.h)) : 1;
    const plain = blank(Math.round(doc.w * k), Math.round(doc.h * k));
    plain.scale(k, k);
    paintPlain(plain, k);
    c.imageSmoothingQuality = 'high';
    c.drawImage(stylize(plain.canvas, doc.style, (Math.min(doc.w, doc.h) / 1000) * k), 0, 0, doc.w, doc.h);
  }
  /** `k`: how big it is drawn. */
  function paintPlain(c, k = 1) {
    c.imageSmoothingQuality = 'high';
    const back = dress({ bitmap: doc.background, look: doc.look, fix: showOld ? null : doc.fix }, pixel(), { quick: sliding });
    if (back.k === 1 && k === 1) draw(c, back.bitmap);
    else if (back.k === 1) drawSized(c, back.bitmap, 0, 0, 1);
    else c.drawImage(back.bitmap, 0, 0, doc.w, doc.h);
    if (stroke?.under) c.drawImage(stroke.under.canvas, 0, 0);
    layers.forEach((l, i) => {
      if (!l.visible) return;
      if (untouched(i)) showPatch(c, l);
      else showLayer(c, l);
    });
  }

  /** The part of the photo that is shown and saved. While cropping, all of it. */
  const frame = () => (tool === 'crop' || !doc.crop ? { x: 0, y: 0, w: doc.w, h: doc.h } : doc.crop);
  /** Call when the frame may have changed. */
  function reframe() {
    const f = frame();
    if (view.width !== f.w || view.height !== f.h) Object.assign(view, { width: f.w, height: f.h });
    render();
    zoom.fit();
  }

  const zoom = createZoom(stage, view, () => doc && frame(), () => {
    $('zoom-now').textContent = `${Math.round(zoom.at.s * 100)}%`;
    $('zoom-fit').setAttribute('aria-pressed', zoom.isFitted());
    renderOver();
  });
  const cssScale = () => zoom.at.s;

  function render() {
    if (!doc) return;
    const f = frame();
    g.setTransform(1, 0, 0, 1, -f.x, -f.y);
    g.clearRect(f.x, f.y, f.w, f.h);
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
    if (!doc) return;
    const f = frame();
    o.setTransform(s * sharp, 0, 0, s * sharp, (x - f.x * s) * sharp, (y - f.y * s) * sharp);
    const px = 1 / s;
    if (tool === 'crop') { renderCrop(px); return; }
    if (marquee) outline(pathOf(mode === 'oval' ? oval(marqueeBox()) : corners(marqueeBox())), px);
    if (held) outline(pathOf(held), px);
    if (trace) renderTrace(px);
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

  /** A dashed line that shows on anything. */
  function outline(path, px) {
    o.lineJoin = 'round';
    o.lineWidth = 4 * px;
    o.strokeStyle = '#000b';
    o.stroke(path);
    o.lineWidth = 2 * px;
    o.strokeStyle = '#fff';
    o.stroke(path);
    o.strokeStyle = '#ff6a00';
    o.setLineDash([8 * px, 5 * px]);
    o.stroke(path);
    o.setLineDash([]);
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
    const b = around(ls, wideBox);
    const s = 84 / Math.max(b.x1 - b.x0, b.y1 - b.y0);
    const cg = c.getContext('2d');
    cg.setTransform(s, 0, 0, s, 44 - ((b.x0 + b.x1) / 2) * s, 44 - ((b.y0 + b.y1) / 2) * s);
    for (const l of ls) showLayer(cg, l);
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
    const back = dress({ bitmap: doc.background, fix: doc.fix }, pixel(), { quick: true });
    drawSized(c.getContext('2d'), back.bitmap, 44 - (doc.w * s) / 2, 44 - (doc.h * s) / 2, s / back.k);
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
    if (focus) root.querySelector(`[data-key="${focus}"]`)?.focus();

    const n = selected.size;
    const whole = wholeGroup();
    $('hint').hidden = layers.length < 2 || n > 1;
    $('actions').hidden = !n;
    $('swap').hidden = n !== 1 || !chosen()[0].slot;
    brandPanel();
    $('all-actions').hidden = !layers.length;
    $('merge-all').disabled = $('delete-all').disabled = !allReady();
    $('merge').textContent = n > 1 ? `Merge ${n} layers` : 'Merge down';
    $('merge').disabled = n === 1 && layers[0].id === [...selected][0];
    $('group').textContent = whole ? 'Ungroup' : 'Group';
    $('group').disabled = !whole && n < 2;
    $('crop-panel').hidden = tool !== 'crop';
    textPanel();
    showTabs();
    enhancePanel();
    stylesPanel();
    aiStylesPanel();
    stylePanel();
    $('brush').hidden = !brushing();
    $('brush-on').textContent = `${tool === 'erase' ? 'Erase' : 'Restore'}: ${n > 1 ? `${n} layers` : n ? chosen()[0].label : onBackground ? 'Background' : 'nothing selected yet'}`;
    $('undo').disabled = tool !== 'crop' && (!history.length || picksRunning > 0);
    $('redo').disabled = tool === 'crop' || !future.length || picksRunning > 0;
    $('reset').disabled = $('save').disabled = !doc;
    askPanel();
    $('ai').disabled = $('ai-fill-go').disabled = !summary || picksRunning > 0 || !openHoles().length;
    $('ai-fill-about').textContent = `${$('ai').disabled ? 'Move, hide or delete an object first. Then AI redraws' : 'AI redraws'} the space behind it, better than the quick fill. Sends that part of the photo to Cloudflare. Asks first.`;
    if (fillNote && $('ai').disabled) { fillNote = false; askPro(null); }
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

  async function shrink(bmp, side = MAX_SIDE) {
    const s = Math.min(1, side / Math.max(bmp.width, bmp.height), Math.sqrt(MAX_PIXELS / (bmp.width * bmp.height)));
    if (s === 1) return bmp;
    const less = await createImageBitmap(bmp, { resizeWidth: Math.round(bmp.width * s), resizeHeight: Math.round(bmp.height * s), resizeQuality: 'high' });
    bmp.close();
    return less;
  }

  const unsaved = () => Boolean(doc) && history.at(-1) !== savedAt;
  const mayDrop = (question = 'Open something else anyway?') => !unsaved() || confirm(`Your changes haven’t been saved. ${question}`);
  const baseName = (file) => file.name?.replace(/\.[^.]*$/, '') || 'picture';
  /** A typed name without its ending, and without what Windows or macOS doesn't allow. */
  const cleanName = (text) => text.replace(/\.(png|jpe?g|webp|rynell)$/i, '').replace(/[\\/:*?"<>|\p{Cc}]+/gu, '-').replace(/^[.\s]+|[.\s]+$/g, '') || 'picture';

  /** Opens a photo or a project file. For a photo it returns if it was opened 'whole' or 'smaller'. */
  async function openPhoto(blob) {
    try {
      if (await isProject(blob)) return await openProject(blob);
      const whole = await decode(blob);
      const size = `${whole.width} × ${whole.height}`;
      const bmp = await shrink(whole);
      if (!mayDrop()) return;
      fileName = `${baseName(blob)}-edited`; // so it isn't mixed up with the original
      start(bmp);
      if (bmp !== whole) say(`Photo opened at ${bmp.width} × ${bmp.height} pixels. Its own ${size} is too big to edit here.`);
      return bmp === whole ? 'whole' : 'smaller';
    } catch {
      say('That file could not be read as an image.');
    }
    return null;
  }
  /** A photo from the Enhance photos page: the original, with the same change on top of it. */
  async function openEnhanced(file, strength) {
    const opened = await openPhoto(file);
    if (!opened) return;
    setFix({ recipe: measure(photo), strength });
    if (opened === 'whole') say('Your photo is open, enhanced. The original is under it: use the slider, or Remove to take it off.');
  }
  async function openProject(blob) {
    let p;
    try {
      p = await unpack(blob);
      if (!p.photo || !p.background || !p.removed || !Array.isArray(p.layers) || !Array.isArray(p.cuts)) throw new Error('something is missing');
    } catch (err) {
      console.warn(err);
      say('That project file is damaged and could not be opened.');
      return;
    }
    if (!mayDrop()) return;
    fileName = baseName(blob);
    clear(p.photo);
    reopened = true;
    counted = new Set();
    onUse('open');
    const background = asSheet(p.background);
    Object.assign(doc, { design: p.design, background, crop: p.crop ?? null, look: renamed(p.look), fix: p.fix ?? null, style: renamed(p.style) });
    if (p.layers.length) tab = 'layers';
    layers = p.layers.map((l) => ({ ...l, own: l.own ?? !(l.src?.bitmap instanceof Sheet), ...(l.look && { look: renamed(l.look) }), ...(l.text && !FONTS[l.text.font] && { text: { ...l.text, font: STYLE.font } }) }));
    for (const l of layers) if (l.text) loadFont(l.text.font).catch(() => {}); // for when it is changed
    ({ cuts, groups } = p);
    nextId = Math.max(nextId, p.nextId);
    summary = { reopened: true };
    worker.postMessage({ type: 'reopen', background: background.flat(), removed: p.removed });
    reframe();
    update();
    say('Project opened. You can carry on where you left off.');
  }

  let counted = new Set(); // how layers were made from this photo, for onUse
  function countLayers(how) {
    if (counted.has(how)) return;
    counted.add(how);
    onUse('layers', how);
  }
  /** Forgets the photo and everything done to it. */
  function forgetAll() {
    photo = doc = null;
    asking = true;
    need = looking = false;
    pending = null;
    savedAt = undefined;
    reopened = false;
    projectFile = null;
    shapeChoices = {};
    cropBox = cropDrag = null;
    if (tool === 'crop') tool = 'move';
    layers = [];
    cuts = [];
    groups = {};
    depth = 0;
    picksRunning = strokesRunning = 0;
    waiting = [];
    afterStroke = [];
    backJobs = {};
    stroke = null;
    onBackground = showOld = false;
    history = [];
    future = [];
    drag = marquee = trace = held = pan = textAt = null;
    selected = new Set();
    summary = null;
  }

  /** An empty stage with this photo on it. */
  function clear(bmp) {
    forgetAll();
    photo = bmp;
    doc = { w: bmp.width, h: bmp.height, background: new Sheet(bmp), crop: null, look: null, fix: null, style: null };
    view.width = doc.w;
    view.height = doc.h;
    $('empty').hidden = true;
    view.hidden = $('zoom').hidden = $('close').hidden = false;
    $('styles').open = true;
    tab = 'design'; // styles are the first thing to try, until there are layers
    setTool(tool);
    zoom.fit();
    root.scrollIntoView(); // all of it, on a page with more on it
    loadCredits();
    toPhoto();
  }

  /** Back to the opening page. */
  function closePhoto() {
    if (!doc || stroke || drag || !mayDrop('Close the photo anyway?')) return;
    worker.postMessage({ type: 'close' }); // stops what it is doing for this photo
    forgetAll();
    view.hidden = $('zoom').hidden = $('close').hidden = true;
    $('empty').hidden = false;
    setTool('move');
    renderOver();
    clearTimeout(hideTimer);
    $('status').classList.add('gone');
    root.querySelector('.tools').scrollLeft = 0;
    if (root.getBoundingClientRect().top < 0) root.scrollIntoView();
    $('open').focus({ preventScroll: true });
  }
  root.addEventListener('pointerdown', (e) => {
    const el = e.target.closest?.('[data-tip]');
    if (!el) return;
    el.classList.add('pressed');
    el.addEventListener('pointerleave', () => el.classList.remove('pressed'), { once: true });
  });
  $('drop').onclick = () => $('open').click();
  $('close').onclick = closePhoto;

  function start(bmp) {
    clear(bmp);
    counted = new Set();
    onUse('open');
    // The photo is one background until someone asks for layers.
    summary = { plain: true };
    worker.postMessage({ type: 'reopen', background: bmp });
    update();
    say('Photo opened. Find all objects, or pick only the ones you want.');
  }
  /** Splits the opened photo into layers. Text and images that were added stay on top. */
  function findObjects() {
    summary = null;
    looking = true;
    tab = 'layers';
    pending = null;
    say('Starting…', true);
    worker.postMessage({ type: 'open', bitmap: photo, filler: $('filler').value });
    list();
  }
  /** Nothing has been cut out or filled in yet, so finding all objects can't clash with it. */
  const pristine = () => depth === 0 && !picksRunning && doc.background.base === photo && !doc.background.tiles.size;
  function findAll() {
    if (!have.all) {
      wantAll = photo;
      startGetting('all');
      return;
    }
    if (!pristine()) {
      if (!confirm('Finding all objects starts again from the original photo. Your changes so far will be lost.')) return;
      clear(photo);
    }
    findObjects();
  }

  // --- making layers, and the download for it -------------------------------------------------------
  let have = null; // what is on this device: { all, pick }. Picking needs only half of the files.
  let getting = null; // 'all' or 'pick' while it is being downloaded
  let asking = true; // the question about layers is open; otherwise it is one button
  let need = false; // a tool was used that needs the download
  let looking = false; // finding all objects now
  let wantAll = null; // the photo to find all objects in after the download
  let pending = null; // the pick to do after the download
  function askPanel() {
    $('filler-row').hidden = Boolean(doc?.design);
    const offer = Boolean(doc && have) && !doc.design && !reopened && !looking && !summary?.total;
    const free = !getting && !need;
    // A download shows in every tab. The offer belongs to the layers, and a new photo has it in Design too.
    const here = shownTab() === 'layers' || (shownTab() === 'design' && asking);
    $('get').hidden = !getting && !need && !(offer && here);
    $('get-ask').hidden = !(free && offer && asking);
    $('get-all').hidden = !(free && offer && !asking);
    $('get-need').hidden = Boolean(getting) || !need;
    $('get-busy').hidden = !getting;
    $('get').classList.toggle('small', free && !asking);
    $('get-size').hidden = Boolean(have?.all);
    $('get-size').textContent = have?.pick
      ? 'Finding all needs one more download of about 63 MB. Your photo stays on this device.'
      : 'This needs a download, once: about 130 MB to find all, or 65 MB to pick. Your photo stays on this device.';
  }
  /** True if things can be cut out. Otherwise it asks about the download, and does `then` after it. */
  function canCut(then = null) {
    if (have?.pick) return true;
    if (getting === 'all') { say('That works as soon as the download is done.'); return false; }
    pending = then;
    if (have && !getting) need = true;
    askPanel();
    say(!have ? 'Getting ready…' : !getting ? 'That needs a download first. See the question next to the photo.' : then ? 'It will be cut out as soon as the download is done.' : 'That works as soon as the download is done.', !have);
    return false;
  }
  function startGetting(which) {
    getting = which;
    need = false;
    progress(0);
    askPanel();
    worker.postMessage({ type: 'get', which });
  }
  function stopGetting() {
    getting = wantAll = pending = null;
    askPanel();
  }
  $('get-yes').onclick = findAll;
  $('get-all').onclick = () => {
    if (have.all) { findAll(); return; }
    asking = true; // it says how big the download is
    askPanel();
  };
  $('get-pick').onclick = () => {
    mode = 'object';
    showMode();
    setTool('pick');
    if (have.pick) say('Click the object you want, or drag a box around it.');
    else {
      startGetting('pick');
      say('You can already click the object you want, or drag a box around it.');
    }
  };
  $('get-some').onclick = () => startGetting('pick');
  $('get-no').onclick = () => { need = false; pending = null; askPanel(); };
  $('get-stop').onclick = () => {
    worker.postMessage({ type: 'stop' });
    stopGetting();
    say('Download stopped. The finished parts are kept.');
  };
  function progress(part) {
    $('get-bar').value = part;
    $('get-text').textContent = `Downloading, ${Math.floor(part * 100)}%. You can keep working.`;
  }
  function nowHave({ have: now, slow, fresh }) {
    have = now;
    $('get-slow').hidden = !slow;
    if (fresh) { getting = null; need = false; }
    const all = wantAll && wantAll === photo;
    const then = pending;
    wantAll = null;
    if (have.pick) pending = null;
    else if (then) need = true;
    askPanel();
    if (then && !have.pick) say('That needs a download first. See the question next to the photo.');
    if (!doc || !have.pick) return;
    if (all && pristine()) findObjects();
    else if (then) then();
    else if (all) say('Ready. Press Find all objects when you want them.');
    else if (fresh) say(tool === 'pick' ? mode !== 'object' ? `Ready. ${HOW[mode]}` : 'Ready. Click the object you want, or drag a box around it.' : 'Ready. You can use Select and Erase now.');
  }

  // Another fill means the holes must be made again, so ask before throwing edits away.
  $('filler').onchange = () => {
    if (!photo || !have?.all || summary?.plain) return; // without automatic layers, it is for the next pick
    if ((history.length || reopened) && !confirm('Run the photo again with this fill? Your edits will be lost.')) return;
    clear(photo);
    findObjects();
  };

  async function addImage(blob) {
    if (!doc || await isProject(blob)) return openPhoto(blob);
    try {
      const bmp = await shrink(await decode(blob), Math.min(MAX_SIDE, Math.max(2048, doc.w, doc.h))); // more than the photo has can't be saved
      const f = frame();
      const scale = Math.min(1, (f.w * 0.6) / bmp.width, (f.h * 0.6) / bmp.height);
      remember();
      addLayer({ label: 'added image', bitmap: bmp, x: f.x + (f.w - bmp.width * scale) / 2, y: f.y + (f.h - bmp.height * scale) / 2, scale }, true);
      selected = new Set([layers.at(-1).id]);
      update();
    } catch {
      say('That file could not be read as an image.');
    }
  }

  /** Puts another photo in the place that a template has for one. */
  async function swapPhoto(l, blob) {
    try {
      const opened = photo;
      const bitmap = await shrink(await decode(blob), Math.min(MAX_SIDE, 3000));
      const now = layers.find((o) => o.id === l.id);
      if (photo !== opened || !now?.slot || drag || stroke) return;
      remember();
      const { x, y, w, h } = now.slot;
      const scale = Math.max(w / bitmap.width, h / bitmap.height);
      const at = { x: x + (w - bitmap.width * scale) / 2, y: y + (h - bitmap.height * scale) * 0.3, scale };
      Object.assign(now, { bitmap, ...at, home: at, src: { bitmap, x: 0, y: 0 }, sample: false, fix: now.fix && { ...now.fix, recipe: measure(bitmap) } });
      selected = new Set([now.id]);
      update();
      say('Drag the photo to choose what shows. Drag its orange corner to make it bigger.');
    } catch {
      say('That file could not be read as an image.');
    }
  }
  /** Dropped or pasted: takes the place of a template's example photo, or goes on top. */
  async function dropIn(blob) {
    const example = layers.find((l) => l.slot && l.sample);
    if (example && !(await isProject(blob))) swapPhoto(example, blob);
    else addImage(blob);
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
    const part = { ...l, ...at(l), id: nextId++, bitmap: piece, home: at(l.home), src: { ...l.src, x: l.src.x + x, y: l.src.y + y }, text: null, auto: false, base: `part of ${l.label}`, label: `part of ${l.label}`, merged: null, patch: null };
    l.bitmap = rest;
    l.text = null;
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
    return layers.filter((l) => ids.includes(l.id) && l.patch).reduce((sheet, l) => sheet.put(l.patch, true), doc.background);
  }

  /** `changed`: the part of the background that is different now, as { bitmap, x, y }. */
  function addLayer(l, top, changed) {
    const same = layers.filter((o) => o.base === l.label).length;
    const layer = { id: nextId++, scale: 1, visible: true, group: null, auto: !top, ...l, base: l.label, label: same ? `${l.label} ${same + 1}` : l.label };
    layer.home = { x: layer.x, y: layer.y, scale: layer.scale };
    layer.src = top ? { bitmap: layer.bitmap, x: 0, y: 0 } : { bitmap: sceneWith(l.absorbed), x: layer.x, y: layer.y };
    layer.own = top;
    if (top) {
      layers.push(layer);
      return;
    }
    layer.fix = doc.fix;
    const background = doc.background.put(changed);
    // The engine finds things from front to back, so each new one goes under the rest.
    layer.order = cuts.length;
    const cut = { id: layer.id, order: layer.order, area: box({ ...layer.patch, scale: 1 }), shape: layer.patch };
    // What went into this layer has no hole of its own any more.
    const without = (all) => (layer.merged ? all.map((c) => (layer.merged.includes(c.id) ? { ...c, gone: true } : c)) : all);
    const insert = (state) => {
      if (l.absorbed?.length) state.layers = joinIn(state.layers, l.absorbed);
      state.cuts = without(state.cuts);
      state.layers.unshift({ ...layer, fix: state.fix });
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
      for (const { now } of future) insert(now);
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
  for (const b of root.querySelectorAll('.ed-top [data-tip]')) {
    b.onpointerenter = b.onfocus = () => b.classList.toggle('left', b.getBoundingClientRect().left + 240 > innerWidth);
  }

  let ready = false;
  worker.onmessage = ({ data }) => {
    if (data.type === 'ready') ready = true;
    if (data.type === 'have') nowHave(data);
    if (data.type === 'getting' && getting) progress(data.part);
    if (data.type === 'notgot' && getting) { stopGetting(); if (data.text) say(`Nothing was downloaded: ${data.text}`); }
    if (data.type === 'status') say(data.text, true);
    if (data.type === 'found' && !data.count) say('No clear objects found. Use Select and click something.');
    if (data.type === 'layer') {
      addLayer({ label: data.label, bitmap: data.bitmap, x: data.x, y: data.y, patch: data.patch, picked: data.picked, absorbed: data.absorbed, info: data.info }, false, data.background);
      update();
    }
    if (data.type === 'removed') { answers[data.token]?.(data.bitmap); delete answers[data.token]; }
    if (data.type === 'split') splitInto(data);
    if (data.type === 'painted') {
      const finish = () => (backJobs[data.token] ? backgroundDone(data) : painted(data));
      if (stroke) afterStroke.push(finish);
      else finish();
    }
    if (data.type === 'done') {
      summary = data;
      looking = false;
      list();
      const n = layers.filter((l) => l.auto).length;
      if (n) countLayers('all');
      say(`Found ${n} ${n === 1 ? 'object' : 'objects'}. Drag ${n === 1 ? 'it' : 'them'} around, or use Select for anything that was missed.`);
    }
    if (data.type === 'picked' || (data.type === 'error' && ['pick', 'paint', 'heal'].some((t) => data.of.startsWith(t)))) {
      if (backJobs[data.token]) forget(data.token);
      picksRunning = Math.max(0, picksRunning - 1);
      if (!picksRunning) held = null;
      list();
    }
    if (data.type === 'picked' && data.ok) countLayers('pick');
    if (data.type === 'picked' && data.ok && tool === 'pick' && !trace && !marquee) setTool('move');
    if (data.type === 'picked') say(data.ok ? 'Made a layer of it. ' + (data.box ? 'Drag it to move it.' : 'Only got a part? Undo, then drag a box around all of it.') : data.taken ? 'That is already part of a layer. Click the layer in the Layers list first, or select more around it.' : 'Could not find a clear shape there. Try again.');
    if (data.type === 'error') {
      if (data.of === 'open') { looking = false; summary = { plain: true }; update(); } // everything but the layers still works
      say(`Something went wrong: ${data.text}`);
    }
  };
  worker.onerror = (e) => { say(`The layer engine could not start: ${e.message || 'this browser may be too old'}`); };

  // --- pointer --------------------------------------------------------------------------------------
  const probe = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true });
  function layerAt(x, y) {
    for (const l of [...layers].reverse()) {
      if (!l.visible) continue;
      // Between the letters counts too.
      const b = box(l);
      if (l.text && x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1) return l;
      probe.clearRect(0, 0, 1, 1);
      probe.drawImage(l.bitmap, (l.x - x), (l.y - y), l.bitmap.width * l.scale, l.bitmap.height * l.scale);
      if (probe.getImageData(0, 0, 1, 1).data[3] > 60) return l;
    }
    return null;
  }
  const toDoc = (e) => {
    const r = view.getBoundingClientRect();
    const f = frame();
    return { x: f.x + ((e.clientX - r.left) * f.w) / r.width, y: f.y + ((e.clientY - r.top) * f.h) / r.height };
  };

  function marqueeBox() {
    const fit = (v, max) => Math.min(max, Math.max(0, v));
    const { a } = marquee;
    let { b } = marquee;
    if (marquee.even && mode !== 'object') { // a square or a circle
      const side = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y));
      b = { x: a.x + side * (b.x < a.x ? -1 : 1), y: a.y + side * (b.y < a.y ? -1 : 1) };
    }
    if (mode === 'oval') return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) };
    const x = fit(Math.min(a.x, b.x), doc.w);
    const y = fit(Math.min(a.y, b.y), doc.h);
    return { x, y, w: fit(Math.max(a.x, b.x), doc.w) - x, h: fit(Math.max(a.y, b.y), doc.h) - y };
  }
  function pickWith(message) {
    if (!ready) say('Getting ready…', true);
    picksRunning++;
    worker.postMessage({ ...message, filler: $('filler').value });
    list();
  }
  function pickAt(p) {
    if (!canCut(() => pickAt(p))) return;
    if (layerAt(p.x, p.y)) say('That is already part of a layer. To cut it out again with more around it, drag a box around that part.');
    else pickWith({ type: 'pick', x: p.x, y: p.y });
  }
  /** Cuts out exactly what an outline goes around. */
  function pickShape(drawn) {
    const f = frame();
    const points = drawn.map((p) => ({ x: Math.min(f.x + f.w, Math.max(f.x, p.x)), y: Math.min(f.y + f.h, Math.max(f.y, p.y)) }));
    const size = areaOf(points);
    if (points.length < 3 || size * cssScale() ** 2 < 60) { say(`That is too small. ${HOW[mode]}`); return; }
    if (size > doc.w * doc.h * 0.9) { say('That is nearly the whole photo. Draw around a smaller part.'); return; }
    pickIn(boxOf(points), points);
  }
  /** What is in a box, or with `points` in that outline. */
  function pickIn(m, points) {
    if (!canCut(() => pickIn(m, points))) return;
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
    const path = points && pathOf(points);
    let spotsIn = 0;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const [x, y] = [m.x + ((i + 0.5) * m.w) / N, m.y + ((j + 0.5) * m.h) / N];
      if (path && !probe.isPointInPath(path, x, y)) continue;
      spotsIn++;
      const l = layerAt(x, y);
      if (l && !inside.includes(l)) count.set(l, (count.get(l) ?? 0) + 1);
    }
    const [host, hits] = [...count].sort((a, b) => b[1] - a[1])[0] ?? [null, 0];
    held = points ?? null;
    renderOver();
    if (hits > spotsIn / 2) {
      pickWith({ type: 'pickSplit', id: host.id, bitmap: host.bitmap, box: { x: (m.x - host.x) / host.scale, y: (m.y - host.y) / host.scale, w: m.w / host.scale, h: m.h / host.scale }, points: points?.map((p) => ({ x: (p.x - host.x) / host.scale, y: (p.y - host.y) / host.scale })) });
      return;
    }
    // Only what can matter is sent along: what is near the box, or near a layer that may join in.
    const pad = Math.max(m.w, m.h) * 0.15 + 20;
    const spots = [{ x0: m.x - pad, y0: m.y - pad, x1: m.x + m.w + pad, y1: m.y + m.h + pad }, ...inside.map((l) => box({ ...l.patch, scale: 1 }))];
    pickWith({
      type: 'pickBox',
      box: m,
      points,
      layers: shown.filter((l) => l.patch && atHome(l) && spots.some((s) => touch(s, box({ ...l.patch, scale: 1 })) || touch(s, box(l)))).map((l) => ({ id: l.id, bitmap: l.bitmap, x: l.x, y: l.y, patch: l.patch, order: l.order, inside: inside.includes(l) }))
    });
  }

  // --- lines around things ---------------------------------------------------------------------------
  // Lasso: hold and draw. Polygon: click corners. Magnetic: either hold and follow the edge, or click
  // and follow it with the button up. `trace`: { points, magnet, live, down, moved, clicks }, where
  // `down` is where the button went down and `clicks` says that the line goes on after it is let go.
  const CLICKED = 6; // less than this is a click, not a drag
  const farOnScreen = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) * cssScale();
  const startOfTrace = () => trace.magnet?.points[0] ?? trace.points[0];
  const tracePoints = () => trace.magnet?.points ?? trace.points;
  /** The mouse is at the first point, and the line goes around something. */
  function atStart(p, touched) {
    const points = tracePoints();
    if (mode === 'polygon' ? points.length < 3 : boxOf(points).w + boxOf(points).h < 40 / cssScale()) return false;
    return farOnScreen(p, startOfTrace()) < (touched ? 22 : 11);
  }
  function traceDown(p, e) {
    if (performance.now() - traced < 400) return; // the second half of a double click
    if (!trace) {
      trace = { points: [p], live: null, clicks: false };
      if (mode === 'magnet') {
        const k = () => Math.min(1, cssScale() * 1.5);
        const f = frame();
        trace.magnet = createMagnet(() => ({ source: view, x: f.x, y: f.y, k: k() }), p, Math.max(4, Math.round(9 * Math.min(1.5, k() / cssScale()))));
      }
    }
    trace.down = trace.at = p;
    trace.moved = false;
    stage.setPointerCapture(e.pointerId);
    renderOver();
  }
  function traceMove(p, e) {
    trace.at = p;
    if (trace.down && farOnScreen(p, trace.down) >= CLICKED) trace.moved = true;
    if (mode === 'lasso') {
      if (trace.down) trace.points.push(...(e.getCoalescedEvents?.() ?? []).map(toDoc), p);
    } else if (trace.magnet) {
      if (trace.clicks || trace.moved) trace.magnet.move(p, !trace.clicks);
    } else trace.live = p;
    trace.closing = !(trace.down && mode === 'lasso') && atStart(p, e.pointerType === 'touch');
    renderOver();
  }
  function traceUp(p, e) {
    const { down, moved } = trace;
    if (!down) return;
    trace.down = null;
    if (e.type === 'pointercancel') { if (!trace.clicks) trace = null; renderOver(); return; }
    if (mode === 'lasso') { finishTrace(); return; }
    const first = !trace.clicks;
    if (mode === 'magnet' && first && moved) { finishTrace(); return; } // drawn with the button down
    if (!first && atStart(p, e.pointerType === 'touch')) { finishTrace(); return; }
    trace.clicks = true;
    if (first) {
      if (moved) trace.points.push(p);
      say(mode === 'polygon' ? 'Click the next corner. Click the first one to finish, or press Enter.' : 'Follow the edge. If the line goes wrong, press Esc to let go of the nearest node, and again for more. Click the start to finish.');
    } else if (trace.magnet) trace.magnet.pin(p);
    else trace.points.push(p);
    renderOver();
  }
  function finishTrace() {
    const points = trace.magnet ? trace.magnet.close() : trace.points;
    traced = trace.clicks ? performance.now() : 0;
    trace = null;
    renderOver();
    pickShape(points);
  }
  /** Takes back the latest corner, or the node closest to the mouse. All of it if there is only the start. */
  function traceBack() {
    if (trace.magnet ? !trace.magnet.release(trace.at) : trace.points.length < 2) { trace = null; hush(); }
    else if (!trace.magnet) trace.points.pop();
    renderOver();
  }
  function dropTrace() { trace = null; hush(); renderOver(); }
  function renderTrace(px) {
    const points = tracePoints();
    outline(pathOf(trace.live && !trace.magnet ? [...points, trace.live] : points, false), px);
    if (!trace.clicks && !trace.magnet) return;
    for (const p of trace.magnet?.nodes(trace.at) ?? points) {
      // Nodes the line made by itself are smaller. The orange one goes with Esc.
      const r = (p.next ? 5 : p.click === false ? 2.5 : 3.5) * px;
      o.fillStyle = '#000';
      o.fillRect(p.x - r - px, p.y - r - px, (r + px) * 2, (r + px) * 2);
      o.fillStyle = p.next ? '#ff6a00' : '#fff';
      o.fillRect(p.x - r, p.y - r, r * 2, r * 2);
    }
    // The first point is where to finish.
    const { x, y } = startOfTrace();
    o.beginPath();
    o.arc(x, y, (trace.closing ? 9 : 6) * px, 0, 7);
    o.fillStyle = trace.closing ? '#ff6a00' : '#fff';
    o.fill();
    o.lineWidth = 2 * px;
    o.strokeStyle = '#000';
    o.stroke();
  }
  stage.addEventListener('dblclick', () => { if (trace?.clicks) finishTrace(); });

  stage.onpointerdown = (e) => {
    if (!doc || e.target.closest('#zoom')) return;
    if (e.pointerType === 'touch') {
      fingers.set(e.pointerId, e);
      if (fingers.size === 2) return startPinch();
      if (fingers.size > 2 || pinch) return;
    }
    // Space and drag, or the middle button, moves the photo with any tool.
    if (!stroke && !drag && !marquee && !trace?.down && (e.button === 1 || (e.button === 0 && spaceDown))) {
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
    if (tool === 'crop') {
      startCrop(p, e);
      return;
    }
    if (tool === 'text') {
      textAt = p;
      stage.setPointerCapture(e.pointerId);
      return;
    }
    if (tool === 'pick') {
      if (['lasso', 'polygon', 'magnet'].includes(mode)) { traceDown(p, e); return; }
      marquee = { a: p, b: p, even: e.shiftKey };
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
    if (tool === 'crop') { dragCrop(p); return; }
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
      Object.assign(marquee, { b: p, even: e.shiftKey });
      renderOver();
      return;
    }
    if (trace) { traceMove(p, e); return; }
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
    if (cropDrag) { cropDrag = null; return; }
    if (textAt) {
      const p = textAt;
      textAt = null;
      if (e.type !== 'pointercancel') placeText(p);
      return;
    }
    if (trace) { traceUp(toDoc(e), e); return; }
    if (marquee) {
      const m = marqueeBox();
      const { a } = marquee;
      marquee = null;
      render();
      if (e.type === 'pointercancel') return;
      if (mode !== 'object') pickShape(mode === 'oval' ? oval(m) : corners(m));
      else if (Math.max(m.w, m.h) * cssScale() < 6) pickAt(a);
      else if (Math.min(m.w, m.h) * cssScale() < 6) say('That box is too thin. Drag from one corner to the opposite one.');
      else pickIn(m);
      return;
    }
    endDrag();
  };
  /** The mouse pointer for the tool, or for what is under it. */
  function showCursor(over = '') {
    stage.dataset.cursor = pan ? 'grabbing' : spaceDown ? 'grab' : tool === 'pick' ? 'pick' : brushing() ? 'brush' : tool === 'text' ? 'text' : over;
  }

  // Two fingers zoom and move the photo. What the first finger had started is dropped.
  function startPinch() {
    if (stroke) cancelStroke();
    if (cropDrag) cropBox = cropDrag.box;
    marquee = cropDrag = textAt = null;
    if (trace?.down && !trace.clicks) trace = null;
    if (trace) trace.down = null;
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
    // A photo that fits has nothing to move: the page scrolls instead.
    const zooms = e.ctrlKey || e.metaKey || e.altKey;
    if (!zooms && zoom.isFitted() && !document.fullscreenElement) return;
    e.preventDefault();
    if (pinch || pan) return;
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? stage.clientHeight : 1;
    if (zooms) {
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
  listen('keydown', (e) => { tabbed = e.key === 'Tab'; }, true);
  listen('pointerdown', () => { tabbed = false; }, true);
  const toPhoto = () => view.focus({ preventScroll: true });
  view.onfocus = () => view.classList.toggle('ring', tabbed);
  listen('click', (e) => { if (doc && e.detail > 0 && inside(e) && e.target.closest('button')) toPhoto(); });

  // Space is for moving the photo while the mouse is over it. Elsewhere it still presses buttons.
  const holdsSpace = (e) => e.code === 'Space' && doc && mine(e) && stage.matches(':hover') && !typing(e) && !e.target.matches('button:focus-visible, select:focus-visible');
  listen('keydown', (e) => {
    if (!holdsSpace(e)) return;
    e.preventDefault();
    if (spaceDown || stroke || drag || marquee) return;
    spaceDown = true;
    cursor = null;
    showCursor();
    renderOver();
  });
  const spaceUp = () => { spaceDown = false; showCursor(); };
  listen('keyup', (e) => {
    if (e.code !== 'Space' || !spaceDown) return;
    e.preventDefault(); // or a focused button would be pressed
    spaceUp();
  });
  listen('blur', spaceUp);

  const full = $('full');
  full.hidden = !document.fullscreenEnabled;
  full.onclick = () => (document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen()).catch(() => say('The browser did not allow full screen.'));
  document.addEventListener('fullscreenchange', () => {
    const on = Boolean(document.fullscreenElement);
    full.setAttribute('aria-pressed', on);
    full.setAttribute('aria-label', on ? 'Leave full screen' : 'Full screen');
  }, { signal });

  function endDrag() {
    if (drag?.moved) remember(drag.before);
    // Draw resized text again at its new size, so it stays sharp.
    if (drag?.moved && drag.resize) for (const { l } of drag.items) if (l.text) setText(l, { size: l.text.size * l.scale * l.text.k });
    else if (drag?.narrow) selected = new Set(membersOf(drag.narrow).map((l) => l.id));
    drag = null;
    update();
  }

  // --- brush ----------------------------------------------------------------------------------------
  const brushing = () => tool === 'erase' || tool === 'restore';
  const radius = () => Number($('size').value) / 2 / cssScale();
  let planned = 0;
  const renderSoon = () => { planned ||= requestAnimationFrame(() => { planned = 0; render(); }); };

  function renderBrush(px) {
    // Rubbed out of the background, and being filled in.
    const marks = [...waiting];
    if (stroke?.mask && !stroke.under) {
      const m = inPhoto(stroke.area);
      if (m.w > 0 && m.h > 0) {
        const c = blank(m.w, m.h);
        c.drawImage(stroke.mask.canvas, -m.x, -m.y);
        marks.push({ canvas: c.canvas, x: m.x, y: m.y });
      }
    }
    for (const m of marks) {
      const c = blank(m.canvas.width, m.canvas.height);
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
        const f = frame();
        o.rect(f.x, f.y, f.w, f.h);
        o.clip();
        circle();
        o.clip();
        o.globalAlpha = 0.6;
        const fix = l ? l.fix : doc.fix;
        drawSized(o, fix ? enhance(from.bitmap, fix, l ? unit(l) : pixel()) : from.bitmap, at.x - from.x * at.scale, at.y - from.y * at.scale, at.scale);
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
    if (!ls.length && !restore && !canCut()) { list(); return false; }
    if (restore && ls.length > 1) return no('Restore works on one layer at a time. Click one in the Layers list.');
    stroke = { before: snapshot(), restore, last: p, path: [p], r: radius(), area: { x0: p.x, y0: p.y, x1: p.x, y1: p.y }, work: ls.map((l) => openLayer(l, restore)) };
    if (!ls.length) {
      stroke.mask = blank(doc.w, doc.h);
      if (restore) stroke.under = blank(doc.w, doc.h);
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
      // Only around this touch: a big photo is too much to draw for each of them.
      const x = Math.floor(p.x - r) - 1;
      const y = Math.floor(p.y - r) - 1;
      const side = Math.ceil(r * 2) + 3;
      const c = blank(side, side);
      c.drawImage(mask.canvas, -x, -y);
      c.globalCompositeOperation = 'source-in';
      c.drawImage(doc.fix ? enhance(photo, doc.fix, pixel()) : photo, -x, -y);
      under.clearRect(x, y, side, side);
      under.drawImage(c.canvas, x, y);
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
      if (l.text) {
        l.text = null;
        say('That text is a picture now, so its words can’t be changed any more. Undo to go back.');
      }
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

  /** The part of an area that is in the photo, in whole pixels. */
  function inPhoto(area) {
    const x = Math.max(0, Math.floor(area.x0));
    const y = Math.max(0, Math.floor(area.y0));
    return { x, y, w: Math.min(doc.w, Math.ceil(area.x1)) - x, h: Math.min(doc.h, Math.ceil(area.y1)) - y };
  }

  /** The background is the engine's, so that later picks see it as it is now. */
  function brushBackground(mask, area, restore, path, r) {
    const { x, y, w, h } = inPhoto(area);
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
    doc.background = doc.background.put(data.background);
    done(data);
    update();
  }

  // --- crop -----------------------------------------------------------------------------------------
  // Cropping only hides what is outside: `doc.crop` is the box, or null for the whole photo.
  function renderCrop(px) {
    const b = cropBox;
    o.fillStyle = '#000a';
    o.beginPath();
    o.rect(0, 0, doc.w, doc.h);
    o.rect(b.x, b.y, b.w, b.h);
    o.fill('evenodd');
    o.lineWidth = px;
    o.strokeStyle = '#fff8';
    o.beginPath();
    for (const t of [1 / 3, 2 / 3]) {
      o.moveTo(b.x + b.w * t, b.y);
      o.lineTo(b.x + b.w * t, b.y + b.h);
      o.moveTo(b.x, b.y + b.h * t);
      o.lineTo(b.x + b.w, b.y + b.h * t);
    }
    o.stroke();
    o.lineWidth = 2 * px;
    o.strokeStyle = o.fillStyle = '#ff6a00';
    o.strokeRect(b.x, b.y, b.w, b.h);
    for (const h of HANDLES) {
      const { x, y } = handleAt(b, h);
      o.fillRect(x - 6 * px, y - 6 * px, 12 * px, 12 * px);
    }
    const { w, h } = whole(b, doc);
    $('crop-size').textContent = `${w} × ${h} pixels`;
  }
  const ratio = () => {
    const [w, h] = $('ratio').value.split(':').map(Number);
    return h ? w / h : 0;
  };
  function cropGrip(p, reach) {
    const near = reach / cssScale();
    // Corners first: on a small box they overlap the sides.
    const order = [...HANDLES].sort((a, b) => Math.abs(b[0] * b[1]) - Math.abs(a[0] * a[1]));
    const at = order.find((h) => { const q = handleAt(cropBox, h); return Math.abs(q.x - p.x) < near && Math.abs(q.y - p.y) < near; });
    if (at) return at;
    return p.x > cropBox.x && p.y > cropBox.y && p.x < cropBox.x + cropBox.w && p.y < cropBox.y + cropBox.h ? 'inside' : null;
  }
  function startCrop(p, e) {
    const grip = cropGrip(p, e.pointerType === 'touch' ? 24 : 14);
    if (!grip) return;
    const q = grip === 'inside' ? p : handleAt(cropBox, grip);
    cropDrag = { grip, p, off: { x: q.x - p.x, y: q.y - p.y }, box: cropBox };
    stage.setPointerCapture(e.pointerId);
  }
  function dragCrop(p) {
    if (!cropDrag) {
      const grip = cropGrip(p, 14);
      showCursor(!grip ? '' : grip === 'inside' ? 'move' : !grip[0] ? 'ns' : !grip[1] ? 'ew' : grip[0] === grip[1] ? 'nwse' : 'nesw');
      return;
    }
    const { grip, off, box: b } = cropDrag;
    cropBox = grip === 'inside' ? move(b, p.x - cropDrag.p.x, p.y - cropDrag.p.y, doc) : resize(b, grip, { x: p.x + off.x, y: p.y + off.y }, ratio(), doc);
    renderOver();
  }
  /** Leaves the crop tool, with or without using the box. */
  function endCrop(use, next = 'move') {
    const b = whole(cropBox, doc);
    const now = doc.crop ?? { x: 0, y: 0, w: doc.w, h: doc.h };
    cropBox = cropDrag = null;
    if (use && ['x', 'y', 'w', 'h'].some((k) => b[k] !== now[k])) {
      remember();
      doc.crop = b.w === doc.w && b.h === doc.h ? null : b;
      say('Cropped. Nothing is thrown away: open Crop again to change it.');
    }
    tool = 'move';
    reframe();
    setTool(next);
  }
  function cropKey(e) {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (e.key === 'Enter' && !e.target.matches('button')) endCrop(true);
    else if (e.key === 'Escape') endCrop(false);
    else if (step && !e.target.matches('input')) {
      cropBox = move(cropBox, step[0] * (e.shiftKey ? 10 : 1), step[1] * (e.shiftKey ? 10 : 1), doc);
      renderOver();
    } else return e.key === 'Delete' || e.key === 'Backspace';
    e.preventDefault();
    return true;
  }
  $('ratio').onchange = () => {
    if ($('ratio').value === 'all') {
      cropBox = { x: 0, y: 0, w: doc.w, h: doc.h };
      $('ratio').value = 'free';
    } else if (ratio()) cropBox = shaped(cropBox, ratio(), doc);
    renderOver();
  };
  $('crop-ok').onclick = () => endCrop(true);
  $('crop-no').onclick = () => endCrop(false);

  // --- text -----------------------------------------------------------------------------------------
  let style = STYLE; // the last one used, for the next text
  let editing = null; // { key, entry }: typing in one field is one step for undo
  const oneText = () => { const [l, more] = chosen(); return l?.text && !more ? l : null; };
  const nameFor = (string) => string.trim().split('\n')[0].slice(0, 24) || 'text';

  /** Changes a text layer and draws it again. The point it is aligned to stays where it is. */
  function setText(l, change) {
    const old = l.text;
    const text = { ...old, ...change };
    // With a size of its own, a template's text keeps its lines but no longer minds the room it had.
    if (text.room && 'size' in change) Object.assign(text, { string: drawText(old).lines.join('\n'), room: null });
    text.size = Math.min(4000, Math.max(4, text.size));
    const { bitmap, k, ax, ay, size, up, down } = drawText(text);
    Object.assign(text, { size, up, down });
    // The size is in photo pixels, so the scale only makes up for a text that was too big to draw.
    const scale = 1 / k;
    const room = text.room ?? null;
    const side = { left: 0, center: 0.5, right: 1 };
    // In a room, the top, middle or bottom stays where it is, and the text goes to the side it is aligned to.
    const right = room ? (side[text.align] - side[old.align]) * room.w : 0;
    const lower = room ? { top: up - old.up, middle: (up - down - old.up + old.down) / 2, bottom: old.down - down }[room.v] : 0;
    const x = l.x + old.ax * l.scale - ax * scale + right;
    const y = l.y + old.ay * l.scale - ay * scale + lower;
    Object.assign(l, { bitmap, x, y, scale, home: { x, y, scale }, src: { bitmap, x: 0, y: 0 }, text: { ...text, k, ax, ay } });
    if (l.label === nameFor(old.string)) l.label = nameFor(text.string);
  }
  async function placeText(p) {
    const hit = layerAt(p.x, p.y);
    setTool('move');
    if (hit?.text) selected = new Set([hit.id]);
    else {
      const opened = photo;
      await fontsReady;
      if (photo !== opened) return;
      remember();
      const f = frame();
      const l = { id: nextId++, label: 'Your text', own: true, x: p.x, y: p.y, scale: 1, visible: true, group: null, auto: false, patch: null, text: { ...style, string: 'Your text', size: Math.round(Math.min(f.w, f.h) * 0.13), ax: 0, ay: 0, k: 1 } };
      setText(l, {});
      // Clicked is the middle of the line, not its top.
      l.y -= (l.bitmap.height * l.scale) / 2 - l.text.ay * l.scale;
      l.home = { ...l.home, y: l.y };
      layers.push(l);
      selected = new Set([l.id]);
    }
    update();
    editText();
  }
  function editText() {
    $('t-string').focus();
    $('t-string').select();
  }

  // --- templates and the brand kit --------------------------------------------------------------------
  /** Lays out a template and opens it as a new picture. */
  function begin({ template, shape, lead, kit, photo: shown, own }) {
    if (picksRunning || drag || stroke) { say('Wait until the current step is done.'); return false; }
    if (doc?.design ? history.length && !confirm('Your words and photo come along to the new design. Other changes will be lost. Go on?')
      : !mayDrop('They go into the design as one picture, so the layers will be gone. To keep them, save a project first. Go on?')) return false;
    const { background, parts } = layOut(template, { kit, w: shape.w, h: shape.h, lead, photo: shown, own });
    const bitmap = background.transferToImageBitmap();
    clear(bitmap);
    doc.design = template.id;
    tab = 'layers';
    counted = new Set();
    summary = { plain: true };
    worker.postMessage({ type: 'reopen', background: bitmap });
    for (const part of parts) addLayer(part, true);
    fileName = `${template.id}-${shape.id}`;
    onUse('open');
    onUse('template', template.id);
    const slot = layers.find((l) => l.slot);
    if (slot && shown.strength) slot.fix = { recipe: measure(slot.bitmap), strength: shown.strength };
    const example = layers.find((l) => l.slot && l.sample);
    selected = new Set(example ? [example.id] : []);
    update();
    say(example ? 'Press Change photo to use your own. Select a text to change it.' : 'Select a text to change it, and drag anything to move it.');
    return true;
  }
  /** What a template can take from what is open: the photo, and the words someone wrote. */
  function current() {
    if (!doc) return {};
    if (tool === 'crop') setTool('move');
    if (doc.design) {
      const l = layers.find((o) => o.slot);
      // A text that got its own size has line breaks where the template put them.
      const words = (o, string) => (o.text.room ? string : string.replace(/\s+/g, ' ')).trim();
      const own = Object.fromEntries(layers.filter((o) => o.role && o.text).map((o) => [o.role, words(o, o.text.string), words(o, o.first)]).filter(([, now, first]) => now && now !== first));
      return { photo: l && { bitmap: l.bitmap, sample: l.sample, strength: l.fix?.strength }, own };
    }
    const f = frame();
    const c = new OffscreenCanvas(f.w, f.h);
    const cg = c.getContext('2d');
    cg.translate(-f.x, -f.y);
    paint(cg);
    return { photo: { bitmap: c.transferToImageBitmap() } };
  }
  let example = null;
  const posts = createPosts({
    $, isPro, askPro, say, current, begin,
    sample: () => (example ??= fetch(portrait).then((r) => r.blob()).then(decode)),
    read: async (file) => shrink(await decode(file), Math.min(MAX_SIDE, 3000)),
    changed: () => { brandPanel(); refresh(); },
    back: () => { if (doc && !root.querySelector('dialog[open]')) toPhoto(); }
  });
  function brandPanel() {
    const kit = posts.kit();
    $('brand').hidden = !doc || tool === 'crop' || brushing();
    $('brand-none').hidden = Boolean(kit);
    $('brand-add').hidden = !kit?.logo;
    $('brand-open').textContent = kit ? 'Edit brand kit' : 'Set up your brand kit';
    const colours = kit ? [...new Set(Object.values(kit.colours))] : [];
    if ($('brand-list').dataset.now === colours.join()) return;
    $('brand-list').dataset.now = colours.join();
    $('brand-list').replaceChildren(...colours.map((c) => new Option('', c)));
    for (const input of root.querySelectorAll('.panel input[type=color]')) if (!input.closest('dialog')) input.setAttribute('list', 'brand-list');
    for (const [host, input] of [['t-swatches', () => 't-colour'], ['s-swatches', () => `fx-${openFx}-colour`]]) {
      $(host).hidden = !kit;
      $(host).replaceChildren(...colours.map((c) => {
        const b = document.createElement('button');
        b.style.background = c;
        b.setAttribute('aria-label', c);
        b.title = c;
        b.onclick = () => { const el = $(input()); if (!el) return; el.value = c; el.oninput(); el.dispatchEvent(new Event('change')); };
        return b;
      }));
    }
  }
  $('brand-add').onclick = () => {
    const logo = posts.kit()?.logo;
    if (!logo || drag || stroke) return;
    const f = frame();
    const m = Math.min(f.w, f.h) * 0.06;
    const scale = Math.min((f.w * 0.3) / logo.width, (f.h * 0.2) / logo.height);
    remember();
    addLayer({ label: 'logo', bitmap: logo, x: f.x + f.w - m - logo.width * scale, y: f.y + f.h - m - logo.height * scale, scale }, true);
    selected = new Set([layers.at(-1).id]);
    update();
  };
  $('swap').onclick = () => $('file-swap').click();
  $('file-swap').onchange = (e) => {
    const file = e.target.files[0];
    const [l] = chosen();
    e.target.value = '';
    if (file && l?.slot) swapPhoto(l, file);
  };

  const FIELDS = { string: 't-string', font: 't-font', size: 't-size', align: 't-align', colour: 't-colour', outline: 't-outline', outlineColour: 't-outline-colour', shadow: 't-shadow', shadowColour: 't-shadow-colour' };
  function textPanel() {
    const l = oneText();
    $('text-panel').hidden = !l || brushing() || tool === 'crop';
    if (!l) return;
    for (const [k, id] of Object.entries(FIELDS)) {
      const value = String(k === 'size' ? Math.round(l.text.size) : l.text[k]);
      // Not a number that is being typed, and not the same text again: that would move the cursor.
      if (k === 'size' && document.activeElement === $(id)) continue;
      if ($(id).value !== value) $(id).value = value;
    }
  }
  for (const [k, id] of Object.entries(FIELDS)) {
    const el = $(id);
    el.oninput = async () => {
      const l = oneText();
      if (k === 'font' && isProFont(el.value)) {
        const font = el.value;
        if (!isPro()) {
          textPanel(); // back to the font it has
          askPro('editor-fonts');
          return;
        }
        try {
          await loadFont(font);
        } catch {
          textPanel();
          say('That font could not be downloaded. Check your connection and try again.');
          return;
        }
        if (oneText() !== l) return;
        el.value = font;
      }
      if (k === 'font') askPro(null);
      const number = ['size', 'outline', 'shadow'].includes(k);
      if (!l || drag || (number && !(Number(el.value) >= (k === 'size' ? 4 : 0) && el.value !== ''))) return;
      const key = `${l.id} ${k}`;
      if (editing?.key !== key || history.at(-1) !== editing.entry) {
        remember();
        editing = { key, entry: history.at(-1) };
      }
      setText(l, { [k]: number ? Number(el.value) : el.value });
      if (k !== 'string' && k !== 'size') style = Object.fromEntries(Object.keys(STYLE).map((s) => [s, l.text[s]]));
      update();
    };
    el.addEventListener('change', () => { editing = null; });
    el.addEventListener('blur', () => {
      editing = null;
      // A text without words can't be seen or clicked: take it away. Undo brings the words back.
      const empty = layers.filter((l) => l.text && !l.text.string.trim());
      if (!empty.length) return;
      layers = layers.filter((l) => !empty.includes(l));
      selected = new Set(chosen().map((l) => l.id));
      dissolve();
      update();
    });
  }
  // --- looks and effects ----------------------------------------------------------------------------
  /** What the panel changes: the selected layers, or the background, which has no effect around it. */
  const styled = () => (selected.size ? chosen() : onBackground && doc ? [doc] : []);
  let sliding = false; // a slider or colour is being changed: quick drawings will do
  let restyling = null; // { key, entry }: dragging one slider is one step for undo
  function stylePanel() {
    const [first] = styled();
    $('style').hidden = !first || tool === 'crop' || brushing();
    if (!first) return;
    const { look } = first;
    $('s-look').value = LOOKS[look?.id] ? look.id : '';
    $('s-strength-row').hidden = !LOOKS[look?.id];
    $('s-tint-row').hidden = look?.id !== 'duotone';
    if (LOOKS[look?.id]) { $('s-strength').value = look.strength; $('s-tint').value = look.tint; }
    $('fx-list').hidden = $('s-opacity-row').hidden = first === doc;
    if (first === doc) return;
    const on = effectsOf(first);
    $('s-opacity').value = on.find((e) => e.kind === 'layer')?.opacity ?? 100;
    $('s-opacity-now').textContent = `${$('s-opacity').value}%`;
    for (const kind of Object.keys(EFFECTS)) {
      const now = on.find((e) => e.kind === kind);
      $(`fx-${kind}`).checked = Boolean(now);
      const open = Boolean(now) && openFx === kind;
      $(`fx-${kind}-open`).hidden = !now;
      $(`fx-${kind}-open`).setAttribute('aria-expanded', open);
      $(`fx-${kind}-more`).hidden = !open;
      if (open) for (const [key, value] of Object.entries(now)) {
        const input = $(`fx-${kind}-${key}`);
        if (!input) continue;
        input.value = value;
        if (SETTINGS[key]) $(`fx-${kind}-${key}-now`).textContent = `${Math.round(value)}${SETTINGS[key][3]}`;
      }
      if (open) $(`fx-${kind}-more`).append($('s-swatches')); // brand colours for the one that is open
    }
  }
  let openFx = null; // the effect whose settings are showing
  function restyle(el, feature, change) {
    const targets = styled();
    if (!targets.length || drag || stroke) return;
    if (feature && (el.type === 'checkbox' ? el.checked : el.value !== '') && !isPro()) { // taking one off is always allowed
      stylePanel();
      askPro(feature);
      return;
    }
    askPro(null);
    const key = `${el.id} ${targets.map((t) => t.id).join()}`;
    if (restyling?.key !== key || history.at(-1) !== restyling.entry) {
      remember();
      restyling = { key, entry: history.at(-1) };
    }
    for (const t of targets) change(t);
    sliding = el.type === 'range' || el.type === 'color';
    if (sliding) { stylePanel(); renderSoon(); } else update();
  }
  /** Changes one effect of a layer, or takes it off with null. */
  function setEffect(t, kind, change) {
    const now = effectsOf(t);
    const old = now.find((e) => e.kind === kind);
    const others = now.filter((e) => e.kind !== kind);
    const all = change ? [...others, { ...(old ?? (kind === 'layer' ? { kind } : effect(kind))), ...change }] : others;
    t.fx = all.length ? all : null;
  }
  $('fx-list').append(...Object.entries(EFFECTS).map(([kind, e]) => {
    const row = document.createElement('div');
    row.className = 'fx';
    const sliders = Object.entries(SETTINGS).filter(([key]) => key in e).map(([key, [name, min, max]]) => `<label><span>${name}</span><input id="fx-${kind}-${key}" type="range" min="${min}" max="${max}"><output id="fx-${kind}-${key}-now"></output></label>`);
    row.innerHTML = `<div class="fx-head"><label><input id="fx-${kind}" type="checkbox"> ${e.name}</label><button id="fx-${kind}-open" aria-label="Settings for ${e.name}" aria-controls="fx-${kind}-more"><svg viewBox="0 0 10 10" aria-hidden="true"><path d="M2 3.500l3 3 3-3"/></svg></button></div>
      <div id="fx-${kind}-more" class="fx-more" hidden>${sliders.join('')}<label><span>Colour</span><input id="fx-${kind}-colour" type="color"></label></div>`;
    return row;
  }));
  $('t-more').onclick = () => {
    showTab('layers');
    $('style').open = true;
    $('style').scrollIntoView({ block: 'nearest' });
    $('fx-shadow').focus({ preventScroll: true });
  };
  for (const kind of Object.keys(EFFECTS)) {
    $(`fx-${kind}-open`).onclick = () => { openFx = openFx === kind ? null : kind; stylePanel(); };
  }
  const fxControls = Object.keys(EFFECTS).flatMap((kind) => [
    [`fx-${kind}`, 'editor-effects', (t) => { const on = $(`fx-${kind}`).checked; if (on) openFx = kind; setEffect(t, kind, on ? {} : null); }],
    ...Object.keys(effect(kind)).filter((key) => key !== 'kind').map((key) => [`fx-${kind}-${key}`, 'editor-effects', (t, v) => { if (effectsOf(t).some((e) => e.kind === kind)) setEffect(t, kind, { [key]: key === 'colour' ? v : Number(v) }); }])
  ]);
  for (const [id, feature, change] of [
    ['s-look', 'editor-looks', (t, v) => { t.look = v ? { strength: 100, tint: '#ff6a00', ...t.look, id: v } : null; }],
    ['s-strength', 'editor-looks', (t, v) => { if (t.look) t.look = { ...t.look, strength: Number(v) }; }],
    ['s-tint', 'editor-looks', (t, v) => { if (t.look) t.look = { ...t.look, tint: v }; }],
    ['s-opacity', null, (t, v) => setEffect(t, 'layer', Number(v) < 100 ? { opacity: Number(v) } : null)], // free
    ...fxControls
  ]) {
    $(id).oninput = () => restyle($(id), feature, (t) => change(t, $(id).value));
    $(id).addEventListener('change', () => { restyling = null; sliding = false; if (doc && !['select-one', 'checkbox'].includes($(id).type)) update(); });
  }
  // --- enhance --------------------------------------------------------------------------------------
  /**
   * What the button is about: an image that was added and is selected, the photo in a design, an AI
   * picture that covers the photo, or else the photo with everything that was cut out of it.
   */
  function enhanced() {
    const picked = chosen();
    if (picked.length === 1 && picked[0].own && !picked[0].text && picked[0].role !== 'logo') return picked;
    const added = layers.filter((l) => l.own && l.visible);
    if (doc.design && added.length) return added.filter((l) => l.slot).slice(0, 1);
    const ai = added.findLast((l) => l.ai);
    return ai ? [ai] : [doc, ...layers.filter((l) => !l.own)];
  }
  function enhancePanel() {
    $('enhance-tool').disabled = !doc || tool === 'crop' || !enhanced().length;
    $('enhance').hidden = !doc || tool === 'crop' || brushing();
    if ($('enhance').hidden) return;
    const [first] = enhanced();
    $('enhance').hidden = !first;
    if (!first) return;
    $('enhance-go').hidden = Boolean(first.fix);
    $('enhance-on').hidden = !first.fix;
    $('enhance-name').textContent = first === doc || first.slot ? 'Enhance photo' : 'Enhance this image';
    if (first.fix && !sliding) $('enhance-strength').value = first.fix.strength;
  }
  function setFix(fix) {
    remember();
    for (const t of enhanced()) t.fix = fix;
    update();
  }
  $('enhance-go').onclick = () => {
    if (drag || stroke) return;
    const [first] = enhanced();
    const opened = photo;
    // Things that were cut out are no longer in the background: the opened photo has everything.
    const from = first !== doc ? first.bitmap : doc.background.base === photo ? photo : doc.background;
    say('Enhancing…', true);
    // After a moment, so that the message can be seen: a big photo takes about a second.
    setTimeout(() => {
      if (photo !== opened || drag || stroke || enhanced()[0] !== first) { hush(true); return; }
      const recipe = measure(from);
      setFix({ recipe, strength: 100 });
      onUse('enhance');
      say(mild(recipe) ? 'Enhanced. The light was good already, so you won’t see a big change.' : 'Enhanced: light, colour and sharpness. Hold “Show before” to compare.');
      $('enhance-strength').focus({ preventScroll: true });
    }, 40);
  };
  // The same button in the toolbar. What it did is in the panel, so that has to be in view.
  $('enhance-tool').onclick = () => {
    if (drag || stroke || $('enhance-tool').disabled) return;
    if (brushing()) setTool('move');
    if (mid.classList.contains('folded')) fold(false);
    showTab('design');
    const done = enhanced()[0].fix;
    const top = $('enhance').getBoundingClientRect().top - $('side').getBoundingClientRect().top;
    if (top < 50 || top + 130 > $('side').clientHeight) $('side').scrollTop += top - 60; // 130: with the slider and its buttons
    if (!done) { $('enhance-go').click(); return; }
    $('enhance-strength').focus({ preventScroll: true });
    say('Already enhanced. Use the slider for less or more, or Remove to take it off.');
  };
  $('enhance-off').onclick = () => {
    if (drag || stroke) return;
    setFix(null);
    $('enhance-go').focus({ preventScroll: true });
    say('Back to how it was.');
  };
  $('enhance-strength').oninput = () => {
    const targets = enhanced();
    if (drag || stroke || !targets[0]?.fix) return;
    if (!sliding) remember();
    sliding = true;
    const fix = { ...targets[0].fix, strength: Number($('enhance-strength').value) };
    for (const t of targets) t.fix = fix;
    renderSoon();
  };
  $('enhance-strength').onchange = () => { sliding = false; if (doc) update(); };
  const compare = (on) => {
    if (showOld === on || !doc || drag || stroke) return;
    showOld = on;
    $('enhance-before').setAttribute('aria-pressed', on);
    render();
  };
  const press = (e) => e.key === ' ' || e.key === 'Enter';
  $('enhance-before').onpointerdown = (e) => { e.currentTarget.setPointerCapture(e.pointerId); compare(true); };
  $('enhance-before').onkeydown = (e) => { if (press(e)) { e.preventDefault(); e.stopPropagation(); compare(true); } };
  $('enhance-before').onkeyup = (e) => { if (press(e)) compare(false); };
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur']) $('enhance-before').addEventListener(type, () => compare(false));
  $('enhance-before').oncontextmenu = (e) => e.preventDefault(); // a long press on a phone

  // --- styles ---------------------------------------------------------------------------------------
  let stylesOn = 'all'; // the whole picture, or 'some': what is selected
  const styleGoesTo = () => (stylesOn === 'all' ? [doc] : styled());
  /** On the whole picture a style is drawn last, over everything; on a layer it is the layer's look. */
  const styleOf = (t) => (stylesOn === 'all' ? doc.style : STYLES[t?.look?.id] ? t.look : null);
  const setStyle = (t, style) => { if (stylesOn === 'all') doc.style = style; else t.look = style; };
  function stylesPanel() {
    $('styles').hidden = !doc || tool === 'crop' || brushing() || !canStyle();
    if ($('styles').hidden) return;
    const some = styled();
    if (!some.length) stylesOn = 'all';
    for (const b of $('styles-on').children) {
      b.setAttribute('aria-pressed', b.dataset.on === stylesOn);
      if (b.dataset.on === 'some') {
        b.disabled = !some.length;
        b.textContent = selected.size > 1 ? `${selected.size} layers` : selected.size ? chosen()[0].label : onBackground ? 'Background' : 'Selected layer';
      }
    }
    const style = styleOf(styleGoesTo()[0]);
    for (const b of $('styles-list').children) b.setAttribute('aria-pressed', b.dataset.style === (style?.id ?? ''));
    $('styles-strength-row').hidden = !style;
    if (style && !sliding) $('styles-strength').value = style.strength;
    previewSoon();
  }
  for (const b of $('styles-on').children) b.onclick = () => { stylesOn = b.dataset.on; stylesPanel(); };
  $('styles-list').append(...Object.entries({ '': 'None', ...STYLES }).map(([id, name]) => {
    const b = document.createElement('button');
    const c = document.createElement('canvas');
    c.width = c.height = 160;
    b.dataset.style = id;
    b.append(c, name);
    b.onclick = () => {
      if (drag || stroke) return;
      const targets = styleGoesTo();
      if ((styleOf(targets[0])?.id ?? '') === id) return;
      remember();
      for (const t of targets) setStyle(t, id ? { id, strength: 100 } : null);
      if (id) onUse('style', id);
      update();
    };
    return b;
  }));
  $('styles-strength').oninput = () => {
    const targets = styleGoesTo();
    if (drag || stroke || !styleOf(targets[0])) return;
    if (!sliding) remember();
    sliding = true;
    for (const t of targets) if (styleOf(t)) setStyle(t, { ...styleOf(t), strength: Number($('styles-strength').value) });
    renderSoon();
  };
  $('styles-strength').onchange = () => { sliding = false; if (doc) update(); };
  // The small pictures show the photo as it is now. Only made while someone can see them.
  let previewTimer = 0;
  let previewed = null;
  function previewSoon() {
    clearTimeout(previewTimer);
    if ($('styles').open && tab === 'design') previewTimer = setTimeout(preview, 250);
  }
  function preview() {
    if (!doc || drag || stroke || $('styles').hidden) return;
    const f = frame();
    const some = stylesOn === 'some' ? styled().filter((t) => t !== doc) : [];
    const b = some.length ? around(some) : { x0: f.x, y0: f.y, x1: f.x + f.w, y1: f.y + f.h };
    const key = [doc.background, doc.look, doc.fix, b.x0, b.y0, b.x1, b.y1, ...layers.flatMap((l) => [l.bitmap, l.x, l.y, l.scale, l.visible, l.fx, l.fix, some.includes(l) ? 0 : l.look])];
    if (previewed?.length === key.length && key.every((v, i) => v === previewed[i])) return;
    previewed = key;
    // Square, from the middle: twice as big as shown, so lines and dots have room.
    const side = Math.min(b.x1 - b.x0, b.y1 - b.y0);
    const k = 320 / side;
    const small = blank(320, 320);
    small.setTransform(k, 0, 0, k, -((b.x0 + b.x1 - side) / 2) * k, -((b.y0 + b.y1 - side) / 2) * k);
    if (some.length) for (const l of some) showLayer(small, { ...l, look: null, fx: null });
    else paintPlain(small, k);
    for (const { firstChild: c, dataset } of $('styles-list').children) {
      const to = c.getContext('2d');
      to.imageSmoothingQuality = 'high';
      to.clearRect(0, 0, 160, 160);
      to.drawImage(dataset.style ? stylize(small.canvas, { id: dataset.style }, 0.5) : small.canvas, 0, 0, 160, 160);
    }
  }
  $('styles').ontoggle = previewSoon;

  // --- AI credits -----------------------------------------------------------------------------------
  // The gateway counts them. This only shows them, and what it shows can be old if Pro is used elsewhere too.
  let credits = null; // { left, extra, each, renews }: extra are the bought ones
  let creditsAsked = 0;
  let buying = null; // how many bought ones there were when the checkout was opened
  const aboutFill = $('ai').dataset.tip;
  const sum = (c) => c.left + c.extra;
  const noCredits = () => isPro() && credits && !sum(credits);
  const renewal = (c) => (c.renews ? ` You get ${c.each} new ones on ${c.renews}.` : '');
  /** What is left as a part of a ring: this month's in orange, bought ones in blue. The numbers are always beside it. */
  function drawRings(c) {
    const whole = c && (c.each ?? 0) + Math.ceil(c.extra / (ai?.buy?.pack ?? 150)) * (ai?.buy?.pack ?? 150);
    const arc = (n, from, name) => (n ? `<circle class="${name}" cx="18" cy="18" r="14" pathLength="100" stroke-dasharray="${(n / whole) * 100} 100" stroke-dashoffset="${(-from / whole) * 100}"/>` : '');
    for (const ring of root.querySelectorAll('.ring')) {
      ring.hidden = !whole;
      ring.innerHTML = whole ? `<svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="14"/>${arc(c.left, 0, 'month')}${arc(c.extra, c.left, 'extra')}${ring.classList.contains('big') ? `<text x="18" y="18">${sum(c)}</text>` : ''}</svg>` : '';
    }
  }
  function showCredits() {
    const c = isPro() ? credits : null;
    drawRings(c);
    $('credits').lastElementChild.textContent = c ? sum(c) : '';
    $('to-ai').setAttribute('aria-label', c ? `AI, ${sum(c)} credit${sum(c) === 1 ? '' : 's'} left` : 'AI');
    $('ai-free').hidden = isPro();
    $('ai-style-cost').parentElement.hidden = !isPro();
    const has = !c ? '' : [c.left || !c.extra ? `${c.left}${c.each ? ` of ${c.each}` : ''} left this month` : '', c.extra ? `${c.extra} bought${c.left ? '' : ` credit${c.extra === 1 ? '' : 's'}`}` : ''].filter(Boolean).join(', and ');
    const none = c && !sum(c) ? `No AI credits left.${renewal(c)}` : '';
    const worth = !c || none ? '' : sum(c) === 1 ? 'Enough for 1 more AI style or AI fill.' : `Enough for ${sum(c)} more AI styles or AI fills.`;
    $('ai-style-cost').textContent = none || (has ? `${worth} You have ${has}.` : 'Each picture uses 1 AI credit.');
    for (const p of [$('ai-left'), $('ai-style-left')]) { p.textContent = none || (has && `You have ${has}.`); p.hidden = !has; }
    $('credits-none').textContent = c && !none ? `${worth} You have ${has}.` : `You have used all your AI credits.${c ? renewal(c) : ''}`;
    $('credits-pack').hidden = $('credits-more').hidden = !ai?.buy;
    $('credits-buy').hidden = $('credits-about').hidden = !ai?.buy || !c;
    if (!ai) return;
    const about = `${aboutFill} ${none || `Each spot uses 1 AI credit. ${worth}`.trim()}`;
    $('ai').dataset.tip = about;
    $('ai').setAttribute('aria-description', about);
  }
  async function loadCredits() {
    if (!ai?.credits || !isPro() || !doc) return;
    const asked = ++creditsAsked;
    const answer = await ai.credits();
    if (asked !== creditsAsked || signal.aborted || !answer) return; // something was used in the meantime, or nobody knows
    credits = answer;
    showCredits();
    if (buying !== null && credits.extra > buying) {
      say(`${credits.extra - buying} AI credits added. You have ${sum(credits)} now.`);
      buying = null;
      $('credits-box').close();
    }
  }
  /** After a use: remembers what is left, and says it. */
  function spent(now) {
    if (!now) return '';
    creditsAsked++;
    credits = { ...credits, ...now };
    showCredits();
    return ` ${sum(now)} AI credit${sum(now) === 1 ? '' : 's'} left${now.extra ? '' : ' this month'}.`;
  }
  /** Before a use: false when there are no credits, and then it says so and where to get them. */
  async function hasCredits() {
    if (noCredits()) await loadCredits(); // perhaps there are new ones
    if (!noCredits()) return true;
    if (doc && !$('credits-box').open) $('credits-box').showModal();
    return false;
  }
  if (ai?.buy) {
    $('credits-about').textContent = $('credits-worth').textContent = ai.buy.about;
    for (const b of [$('credits-buy'), $('credits-more')]) {
      b.textContent = ai.buy.label;
      b.onclick = () => { buying = credits?.extra ?? 0; ai.buy.open(); };
    }
    // Back from the checkout: the credits can take a moment.
    listen('focus', async () => {
      for (const wait of [0, 3000, 6000, 12000]) {
        await new Promise((done) => { setTimeout(done, wait); });
        if (buying === null || signal.aborted) return;
        await loadCredits();
      }
    });
  }
  $('credits-no').onclick = () => $('credits-box').close();
  $('credits-box').onclick = (e) => { if (e.target === $('credits-box')) $('credits-box').close(); }; // outside it
  $('credits-box').onclose = () => toPhoto();

  // --- AI styles ------------------------------------------------------------------------------------
  // Sends the picture, so it asks before the first time. What comes back is a layer over everything but
  // the texts on top: the photo stays under it.
  const AI_STYLE_OK = 'editor-ai-style-ok';
  let aiStyleAgreed = false;
  try { aiStyleAgreed = Boolean(localStorage.getItem(AI_STYLE_OK)); } catch { /* storage is off: it asks once a visit */ }
  let aiStyleId = 'game';
  function aiStylesPanel() {
    for (const b of $('ai-styles-list').children) b.setAttribute('aria-pressed', b.dataset.ai === aiStyleId);
    $('ai-style-go').textContent = `Redraw as ${AI_STYLES[aiStyleId]}`;
    $('ai-style-go').disabled = picksRunning > 0;
  }
  $('ai-styles-list').append(...Object.entries(AI_EXAMPLES).map(([id, src]) => {
    const b = document.createElement('button');
    const img = new Image();
    img.loading = 'lazy';
    img.alt = '';
    img.src = src;
    b.dataset.ai = id;
    b.append(img, AI_STYLES[id]);
    b.onclick = () => { aiStyleId = id; aiStylesPanel(); };
    return b;
  }));
  $('ai-style-go').onclick = async () => {
    if (picksRunning || drag || stroke) return;
    if (!isPro()) { askPro('editor-ai-styles'); return; }
    askPro(null);
    if (!(await hasCredits())) return;
    if (aiStyleAgreed) redraw();
    else $('ai-style-box').showModal();
  };
  $('ai-style-yes').onclick = () => {
    aiStyleAgreed = true;
    try { localStorage.setItem(AI_STYLE_OK, '1'); } catch { /* it asks again next time */ }
    $('ai-style-box').close();
    redraw();
  };
  $('ai-style-no').onclick = () => $('ai-style-box').close();
  $('ai-style-box').onclick = (e) => { if (e.target === $('ai-style-box')) $('ai-style-box').close(); }; // outside it
  $('ai-style-box').onclose = () => toPhoto();

  async function redraw() {
    if (!doc || picksRunning) return;
    const opened = photo;
    const id = aiStyleId;
    // The picture without the texts on top (they stay sharp), earlier AI pictures and a style over it all.
    const scene = (c, k) => {
      const all = layers;
      const under = all.slice(0, all.findLastIndex((l) => !l.text) + 1).filter((l) => !l.ai);
      try { layers = under; paintPlain(c, k); } finally { layers = all; }
    };
    picksRunning++;
    list();
    say(`Redrawing as ${AI_STYLES[id]}…`, true);
    try {
      const { credits: now, ...picture } = await aiStyle({ f: { ...frame() }, scene }, id, ai, Math.floor(Math.random() * 1e9));
      const count = spent(now);
      if (photo !== opened) return;
      if (drag) endDrag();
      picksRunning--;
      remember();
      for (const l of layers) if (l.ai) l.visible = false;
      doc.style = null;
      addLayer({ ...picture, label: `${AI_STYLES[id]} (AI)`, ai: true }, true);
      const layer = layers.pop();
      layers.splice(layers.findLastIndex((l) => !l.text) + 1, 0, layer);
      onUse('aiStyle', id);
      update();
      say(`Done: “${layer.label}” is a new layer over your photo.${count}`);
    } catch (err) {
      loadCredits();
      if (photo !== opened) return;
      picksRunning--;
      list();
      sayFailed(err, 'AI styles');
    }
  }

  /** Marks what needs Pro, for people who don't have it. */
  function refresh() {
    const mark = (name, pro = true) => (pro && !isPro() ? `${name} (Pro)` : name);
    const fill = (id, options) => { const { value } = $(id); $(id).replaceChildren(...options); $(id).value = value; };
    root.classList.toggle('is-pro', isPro());
    fill('t-font', Object.entries(FONTS).map(([id, f]) => new Option(mark(f.name, isProFont(id)), id)));
    fill('s-look', [new Option('None', ''), ...Object.entries(LOOKS).map(([id, name]) => new Option(mark(name), id))]);
    if (doc) list();
    if (!isPro()) credits = null;
    showCredits();
    if (!credits) loadCredits();
    bigger.refresh();
    posts.refresh();
  }


  stage.addEventListener('dblclick', (e) => {
    if (!doc || tool !== 'move' || e.target.closest('#zoom')) return;
    const p = toDoc(e);
    const l = layerAt(p.x, p.y);
    if (!l?.text) return;
    selected = new Set([l.id]);
    update();
    editText();
  });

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

  /** The part of a box that is in a w × h picture, in whole pixels. */
  const within = (b, w, h) => {
    const x = Math.max(0, Math.floor(b.x));
    const y = Math.max(0, Math.floor(b.y));
    return { x, y, w: Math.min(w, Math.ceil(b.x + b.w)) - x, h: Math.min(h, Math.ceil(b.y + b.h)) - y };
  };

  /** Draws several layers into one. Pieces still in their place are joined with the photo's own pixels. */
  function flatten(ls) {
    const inPlace = ls.every((l) => l.patch && untouched(layers.indexOf(l), null));
    const b = inPlace ? around(ls.map((l) => ({ ...l.patch, scale: 1 }))) : around(ls, wideBox);
    const x = Math.floor(b.x0);
    const y = Math.floor(b.y0);
    const w = Math.ceil(b.x1) - x;
    const h = Math.ceil(b.y1) - y;
    const blank = () => {
      const c = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: inPlace });
      c.imageSmoothingQuality = 'high';
      c.translate(-x, -y);
      return c;
    };
    const out = blank();
    // Enhanced alike: the new layer can be too. Otherwise it is drawn into the picture for good.
    const alike = ls.every((l) => !dressed(l) && sameFix(l.fix, ls[0].fix));
    for (const l of ls) if (l.visible) showLayer(out, alike ? { ...l, fix: null } : l);
    const layer = { x, y, scale: 1, patch: null, look: null, fx: null, fix: alike ? ls[0].fix : null, own: ls.some((l) => l.own || (!alike && l.fix)) };
    if (inPlace) {
      // Cutting pieces apart leaves a thin seam between them. Where two pieces meet, and only there,
      // put the original pixels back.
      const original = blank();
      for (const l of ls) original.drawImage(l.patch.bitmap, l.patch.x, l.patch.y);
      const r = Math.min(10, Math.max(3, Math.round(Math.max(w, h) * 0.012)));
      const near = new Uint8Array(w * h);
      const all = new Uint8Array(w * h);
      for (const l of ls) {
        // Only around this layer: the others can be far away.
        const own = box(l);
        const s = within({ x: own.x0 - x - r - 1, y: own.y0 - y - r - 1, w: own.x1 - own.x0 + r * 2 + 2, h: own.y1 - own.y0 + r * 2 + 2 }, w, h);
        const one = context(s.w, s.h);
        one.translate(-x - s.x, -y - s.y);
        drawLayer(one, l);
        const px = one.getImageData(0, 0, s.w, s.h).data;
        const m = new Uint8Array(s.w * s.h);
        for (let i = 0; i < m.length; i++) m[i] = px[i * 4 + 3] > 127 ? 1 : 0;
        const wide = dilate(m, s.w, s.h, r);
        for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) {
          const to = (j + s.y) * w + i + s.x;
          near[to] += wide[j * s.w + i];
          all[to] |= m[j * s.w + i];
        }
      }
      const meet = bounds(threshold(near, 1), w, h);
      if (meet) {
        const s = within({ x: meet.x - r * 3, y: meet.y - r * 3, w: meet.w + r * 6, h: meet.h + r * 6 }, w, h);
        const here = new Uint8Array(s.w * s.h);
        for (let j = 0; j < s.h; j++) here.set(all.subarray((j + s.y) * w + s.x, (j + s.y) * w + s.x + s.w), j * s.w);
        const closed = threshold(boxMean(Float32Array.from(dilate(here, s.w, s.h, r)), s.w, s.h, r), 0.9999);
        const to = out.getImageData(s.x, s.y, s.w, s.h);
        const from = original.getImageData(s.x, s.y, s.w, s.h).data;
        for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) {
          const n = j * s.w + i;
          if (near[(j + s.y) * w + i + s.x] < 2 || !closed[n] || from[n * 4 + 3] < 255) continue;
          for (let k = 0; k < 4; k++) to.data[n * 4 + k] = from[n * 4 + k];
        }
        out.putImageData(to, s.x, s.y);
      }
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
  function sayFailed(err, what) {
    const known = /^(AI|Your|You|That|The AI)\b/.test(err.message); // the browser's own messages mean nothing to people
    if (!known) console.error(err);
    say(`${known ? err.message : `${what} did not work.`} Nothing was changed.`);
  }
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
  const blank = (w, h) => new OffscreenCanvas(w, h).getContext('2d'); // for drawing only
  const stencil = (c, shape) => { if (shape) c.drawImage(shape.bitmap, shape.x, shape.y); };
  let paintJobs = {};

  // Only this and AI styles send anything of a photo anywhere, so both ask before the first time.
  const FILL_OK = 'editor-ai-ok';
  let fillAgreed = false;
  try { fillAgreed = Boolean(localStorage.getItem(FILL_OK)); } catch { /* storage is off: it asks once a visit */ }
  async function askFill() {
    if (!openHoles().length || picksRunning) return;
    if (!isPro()) {
      askPro('editor-ai-fill');
      fillNote = true;
      return;
    }
    if (!(await hasCredits())) return;
    if (fillAgreed) fillHoles();
    else $('ai-box').showModal();
  }
  $('ai').onclick = $('ai-fill-go').onclick = askFill;
  $('ai-yes').onclick = () => {
    fillAgreed = true;
    try { localStorage.setItem(FILL_OK, '1'); } catch { /* it asks again next time */ }
    $('ai-box').close();
    fillHoles();
  };
  $('ai-no').onclick = () => $('ai-box').close();
  $('ai-box').onclick = (e) => { if (e.target === $('ai-box')) $('ai-box').close(); }; // outside it
  $('ai-box').onclose = toPhoto;

  async function fillHoles() {
    let holes = openHoles();
    if (!holes.length || picksRunning) return;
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
        const scene = (c) => {
          draw(c, doc.background);
          layers.forEach((l, i) => {
            if (!l.patch || !atHome(l)) return;
            if (untouched(i, null)) stencil(c, l.patch);
            else drawLayer(c, l);
          });
        };
        const hole = (c) => {
          for (const { shape } of inPhoto) stencil(c, shape);
          c.globalCompositeOperation = 'destination-out';
          for (const l of layers) if (l.patch && atHome(l)) drawLayer(c, l);
          c.globalCompositeOperation = 'source-over';
        };
        // What stands in its place keeps its pixels, also where the fill takes the shadow next to it.
        const keep = (c) => { for (const l of layers) if (l.patch && atHome(l)) drawLayer(c, l); };
        jobs.push(aiFill({ w: doc.w, h: doc.h, scene, hole, keep }, ai, seed).then((r) => r && { ...r, holes: inPhoto }));
      }
      for (const id of new Set(holes.map((c) => c.host).filter((h) => h !== undefined))) {
        const host = layers.find((l) => l.id === id);
        const { width: w, height: h } = host.bitmap;
        const { bitmap, patch, home } = host;
        const scene = (c) => {
          if (patch) c.drawImage(photo, -home.x, -home.y);
          else { c.fillStyle = '#888'; c.fillRect(0, 0, w, h); }
          c.drawImage(bitmap, 0, 0);
        };
        const own = holes.filter((c) => c.host === id);
        const hole = (c) => { for (const { shape } of own) stencil(c, shape); };
        jobs.push(aiFill({ w, h, scene, hole }, ai, seed).then((r) => r && { ...r, holes: own, host: id }));
      }
      // Each spot is a fill of its own: one that fails doesn't take the others with it.
      const answers = await Promise.allSettled(jobs);
      const count = spent(answers.map((r) => r.value?.credits).filter(Boolean).sort((a, b) => sum(a) - sum(b))[0]);
      if (answers.some((r) => r.status === 'rejected')) loadCredits();
      if (photo !== opened) return;
      const results = answers.map((r) => r.value).filter(Boolean);
      const failed = answers.find((r) => r.status === 'rejected')?.reason;
      if (!results.length) {
        if (failed) throw failed;
        picksRunning--;
        list();
        say('There is nothing to fill: something else covers the hole.');
        return;
      }
      onUse('fill');
      results.failed = failed;
      results.count = count;
      const token = nextId++;
      const back = results.find((r) => r.host === undefined);
      paintJobs[token] = results;
      if (back) worker.postMessage({ type: 'paint', bitmap: await createImageBitmap(back.canvas), x: back.x, y: back.y, token });
      else painted({ token });
    } catch (err) {
      if (photo !== opened) return;
      picksRunning--;
      list();
      sayFailed(err, 'AI fill');
    }
  }

  /**
   * AI fill takes an object's shadow away too. The object remembers the ground around it as it was, so
   * the shadow is there again when it is put back in its place.
   */
  function withGround(patch, { reach, x, y }, { shape }) {
    const room = Math.max(shape.bitmap.width, shape.bitmap.height) * 0.2 + 24;
    const x0 = Math.min(patch.x, Math.max(x, Math.floor(shape.x - room)));
    const y0 = Math.min(patch.y, Math.max(y, Math.floor(shape.y - room)));
    const x1 = Math.max(patch.x + patch.bitmap.width, Math.min(x + reach.width, Math.ceil(shape.x + shape.bitmap.width + room)));
    const y1 = Math.max(patch.y + patch.bitmap.height, Math.min(y + reach.height, Math.ceil(shape.y + shape.bitmap.height + room)));
    const c = blank(x1 - x0, y1 - y0);
    c.translate(-x0, -y0);
    draw(c, doc.background);
    c.globalCompositeOperation = 'destination-in';
    c.drawImage(reach, x, y);
    c.globalCompositeOperation = 'source-over';
    c.drawImage(patch.bitmap, patch.x, patch.y);
    return { bitmap: c.canvas.transferToImageBitmap(), x: x0, y: y0 };
  }
  function painted({ background, token }) {
    const results = paintJobs[token];
    delete paintJobs[token];
    if (!results) return;
    if (drag) endDrag();
    picksRunning--;
    remember();
    const back = results.find((r) => r.reach);
    if (back) for (const c of back.holes) for (const l of layers) if (l.patch && holds(l, c.id)) l.patch = withGround(l.patch, back, c);
    if (background) {
      depth++;
      doc.background = doc.background.put(background);
    }
    for (const r of results) {
      const only = ({ shape }) => {
        const m = blank(shape.bitmap.width, shape.bitmap.height);
        m.drawImage(r.canvas, r.x - shape.x, r.y - shape.y);
        m.globalCompositeOperation = 'destination-in';
        m.drawImage(shape.bitmap, 0, 0);
        return { bitmap: m.canvas, x: shape.x, y: shape.y };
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
    const { count } = results;
    say(results.failed ? `Filled in part. ${results.failed.message}${count}` : `Filled. Click AI fill again for another version, or Undo to go back.${count}`);
  }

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
      const m = { ...main, patch: null, merged: null, text: null, ...flatten(ls), id: nextId++, auto: false, visible: true, group: null, worn: ls.some((l) => l.worn), label: whole ? groups[whole] : main.label };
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
    if (!selected.size || drag || stroke || tool === 'crop') return;
    remember();
    actions[name]();
    dissolve();
    update();
    if (name === 'delete') say('Deleted. Undo brings it back.');
    else hush();
  }
  /** Every layer at once: not while one is still being made. */
  const allReady = () => layers.length > 0 && Boolean(summary) && !picksRunning && !drag && !stroke && tool !== 'crop';
  function mergeAll() {
    if (!allReady()) return;
    // The flat picture becomes the background, also for the engine, so things can be picked from it again.
    const flat = blank(doc.w, doc.h);
    paint(flat);
    const token = nextId++;
    picksRunning++;
    strokesRunning++;
    backJobs[token] = { done: () => {
      layers = [];
      cuts = [];
      groups = {};
      doc.look = doc.fix = doc.style = null;
      selected = new Set();
      say('Everything is one picture now. Undo to get the layers back.');
    } };
    const bitmap = flat.canvas.transferToImageBitmap();
    worker.postMessage({ type: 'paint', bitmap, x: 0, y: 0, token, flat: true }, [bitmap]);
    list();
  }
  function deleteAll() {
    if (!allReady()) return;
    remember();
    layers = [];
    selected = new Set();
    update();
    say('All layers are removed. Undo to get them back.');
  }
  $('merge-all').onclick = mergeAll;
  $('delete-all').onclick = deleteAll;
  $('actions').onclick = (e) => { if (e.target.dataset.do) act(e.target.dataset.do); };

  function undo() {
    if (trace) { if (!trace.down) traceBack(); return; }
    if (tool === 'crop') return endCrop(false);
    if (!history.length || drag || stroke || picksRunning) return;
    const step = history.pop();
    future.push({ now: snapshot(), step });
    bringBack(step);
  }
  $('undo').onclick = undo;
  function redo() {
    if (tool === 'crop' || trace || !future.length || drag || stroke || picksRunning) return;
    const { now, step } = future.pop();
    history.push(step);
    bringBack(now);
  }
  $('redo').onclick = redo;
  /** Makes everything as it was in a snapshot. */
  function bringBack(s) {
    for (; depth > s.depth; depth--) worker.postMessage({ type: 'unpick' });
    for (; depth < s.depth; depth++) worker.postMessage({ type: 'repick' });
    // Copies: the snapshot can be needed again.
    layers = s.layers.map((l) => ({ ...l }));
    groups = { ...s.groups };
    cuts = s.cuts;
    hush(); // it was about what has just changed
    doc.background = s.background;
    doc.look = s.look;
    doc.fix = s.fix;
    doc.style = s.style;
    selected = new Set(chosen().map((l) => l.id));
    const moved = doc.crop !== s.crop;
    doc.crop = s.crop;
    if (moved) reframe();
    update();
  }
  $('reset').onclick = () => { remember(); for (const l of layers) { Object.assign(l, l.home); l.visible = true; } update(); };
  function setTool(name) {
    if (stroke) return;
    if (!doc && (name === 'crop' || name === 'text')) { say('Open a photo first.'); return; }
    if (tool === 'crop' && name !== 'crop') return endCrop(true, name);
    const cropping = name === 'crop' && tool !== 'crop';
    if (cropping) {
      cropBox = { ...frame() };
      $('ratio').value = 'free';
    }
    trace = null;
    if (tool !== name) {
      hush();
      if (name === 'pick' && doc) say(HOW[mode]);
    }
    if (name === 'pick') tab = 'layers'; // where what you pick ends up
    tool = name;
    if (name !== 'move') asking = false; // busy with something else: make room
    if (cropping) reframe();
    for (const t of ['move', 'pick', 'erase', 'restore', 'crop', 'text']) $(t).setAttribute('aria-pressed', t === name);
    showCursor();
    cursor = null;
    update();
  }
  $('erase').onclick = () => setTool('erase');
  $('restore').onclick = () => setTool('restore');
  $('crop').onclick = () => setTool('crop');
  $('text').onclick = () => setTool('text');
  $('size').oninput = () => { $('size-now').textContent = $('size').value; render(); };
  $('move').onclick = () => setTool('move');
  $('pick').onclick = () => { setTool('pick'); openModes(); };

  // --- the ways to select ---------------------------------------------------------------------------
  // They open under the Select button: when the mouse rests on it, with a click or a tap, or with the
  // down arrow.
  const modeButtons = [...$('modes').children];
  let modesTimer = 0;
  function openModes() {
    clearTimeout(modesTimer);
    if (!$('modes').hidden) return;
    $('modes').hidden = false;
    $('pick').setAttribute('aria-expanded', true);
    const top = $('modes').parentElement.getBoundingClientRect();
    const b = $('pick').getBoundingClientRect();
    $('modes').style.left = `${Math.max(8, Math.min(b.left - top.left, top.width - $('modes').offsetWidth - 8))}px`;
    $('modes').style.top = `${b.bottom - top.top + 6}px`;
  }
  function closeModes() {
    clearTimeout(modesTimer);
    $('modes').hidden = true;
    $('pick').setAttribute('aria-expanded', false);
  }
  function setMode(name) {
    mode = name;
    traced = 0;
    trace = marquee = null;
    showMode();
    if (tool === 'pick') { if (doc) say(HOW[mode]); renderOver(); } else setTool('pick');
  }
  function showMode() {
    for (const b of modeButtons) {
      b.setAttribute('aria-checked', b.dataset.mode === mode);
      if (b.dataset.mode === mode) $('pick-icon').replaceChildren(b.querySelector('svg').cloneNode(true));
    }
  }
  for (const b of modeButtons) b.onclick = (e) => {
    setMode(b.dataset.mode);
    closeModes();
    if (!e.detail) $('pick').focus(); // chosen with the keyboard
  };
  for (const el of [$('pick'), $('modes')]) {
    el.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse' && !e.buttons) { clearTimeout(modesTimer); modesTimer = setTimeout(openModes, 180); } });
    el.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') { clearTimeout(modesTimer); modesTimer = setTimeout(closeModes, 260); } });
  }
  listen('pointerdown', (e) => { if (!$('modes').hidden && !e.target.closest?.('#modes, #pick')) closeModes(); }, true);
  const modeKeys = (e) => {
    if (e.key === 'Escape' && !$('modes').hidden) {
      closeModes();
      $('pick').focus();
    } else if (e.key === 'Tab') { closeModes(); return; } else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) {
      const at = modeButtons.indexOf(document.activeElement);
      const n = modeButtons.length;
      openModes();
      modeButtons[at < 0 ? modeButtons.findIndex((b) => b.dataset.mode === mode) : { ArrowDown: (at + 1) % n, ArrowUp: (at + n - 1) % n, Home: 0, End: n - 1 }[e.key]].focus();
    } else return;
    e.preventDefault();
    e.stopPropagation();
  };
  $('pick').onkeydown = $('modes').onkeydown = modeKeys;

  // --- the tabs of the panel ------------------------------------------------------------------------
  /** The brushes and the crop work on layers and the photo, so while they are on it shows the layers. */
  const shownTab = () => (tool === 'crop' || brushing() ? 'layers' : tab);
  function showTabs() {
    for (const b of $('tabs').children) {
      const on = b.dataset.tab === shownTab();
      b.setAttribute('aria-selected', on);
      b.tabIndex = on ? 0 : -1;
      $(`tab-${b.dataset.tab}`).hidden = !on;
    }
  }
  function showTab(name) {
    if (name !== shownTab()) $('side').scrollTop = 0;
    tab = name;
    if (shownTab() !== name) setTool('move');
    list();
    if (name === 'design') previewSoon();
  }
  for (const b of $('tabs').children) b.onclick = () => showTab(b.dataset.tab);
  $('tabs').onkeydown = (e) => {
    const all = [...$('tabs').children].filter((b) => !b.hidden);
    const at = all.indexOf(document.activeElement);
    const next = { ArrowRight: all[(at + 1) % all.length], ArrowLeft: all.at(at - 1), Home: all[0], End: all.at(-1) }[e.key];
    if (!next || at < 0) return;
    e.preventDefault();
    e.stopPropagation(); // not for the layer
    next.click();
    next.focus();
  };

  /** Without the panel, the settings of a tool float over the photo. */
  const mid = $('side').parentElement;
  function fold(on) {
    mid.classList.toggle('folded', on);
    const text = on ? 'Show the panel. Shortcut: L' : 'Hide this panel to see more of the photo. Shortcut: L';
    $('fold').setAttribute('aria-expanded', !on);
    $('fold').setAttribute('aria-description', text);
    $('fold').dataset.tip = text;
  }
  $('fold').onclick = () => fold(!mid.classList.contains('folded'));

  // --- saving ---------------------------------------------------------------------------------------
  const TYPES = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' };
  const inMB = (n) => (n < 1e6 ? `${Math.max(1, Math.round(n / 1000))} kB` : `${(n / 1e6).toFixed(1)} MB`);
  let picture = null; // the latest one made for the save window: { blob, end }
  let making = 0;

  function download(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }

  /** Makes the picture as chosen in the save window, so its size can be shown before saving. */
  async function makePicture() {
    const mine = ++making;
    picture = null;
    $('pic-save').disabled = true;
    const end = $('pic-type').value;
    $('pic-quality-row').hidden = end === 'png';
    $('pic-quality-now').textContent = $('pic-quality').value;
    const f = frame();
    $('pic-info').textContent = `${f.w} × ${f.h} pixels`;
    const c = new OffscreenCanvas(f.w, f.h);
    const cg = c.getContext('2d');
    if (end === 'jpg') { // has no see-through parts
      cg.fillStyle = '#fff';
      cg.fillRect(0, 0, f.w, f.h);
    }
    cg.translate(-f.x, -f.y);
    paint(cg);
    const blob = await c.convertToBlob({ type: TYPES[end], quality: Number($('pic-quality').value) / 100 });
    if (mine !== making) return;
    if (blob.type !== TYPES[end]) {
      $('pic-info').textContent = 'This browser can’t make WebP. Choose JPG or PNG.';
      return;
    }
    picture = { blob, end };
    $('pic-info').textContent = `${f.w} × ${f.h} pixels, ${inMB(blob.size)}`;
    $('pic-save').disabled = false;
  }
  let later = 0;
  $('pic-type').onchange = makePicture;
  $('pic-quality').oninput = () => {
    $('pic-quality-now').textContent = $('pic-quality').value;
    $('pic-save').disabled = true;
    clearTimeout(later);
    later = setTimeout(makePicture, 150);
  };
  $('save').onclick = () => {
    if (tool === 'crop') setTool('move');
    $('project-save').disabled = !summary || picksRunning > 0;
    $('save-name').value = fileName;
    $('save-box').showModal();
    makePicture();
  };
  $('save-name').onfocus = () => $('save-name').select();
  $('save-name').onchange = () => {
    const name = cleanName($('save-name').value);
    $('save-name').value = name;
    if (name === fileName) return;
    fileName = name;
    projectFile = null; // another name is another file
  };
  $('save-name').onkeydown = (e) => {
    if (e.key !== 'Enter' || e.isComposing) return;
    e.preventDefault();
    $('save-name').onchange();
    $('pic-save').click();
  };
  $('save-close').onclick = () => $('save-box').close();
  $('save-box').onclick = (e) => { if (e.target === $('save-box')) $('save-box').close(); }; // outside it
  $('save-box').onclose = toPhoto;
  $('pic-save').onclick = () => {
    if (!picture) return;
    download(picture.blob, `${fileName}.${picture.end}`);
    savedAt = history.at(-1);
    onUse('save', picture.end);
    $('save-box').close();
    say('Picture saved. To change the layers another day, save a project too.');
  };

  // --- bigger and sharper -----------------------------------------------------------------------------
  const bigger = createBigger({
    $,
    little: LITTLE,
    isPro,
    askPro,
    back: toPhoto,
    step: () => history.at(-1) ?? photo,
    draw: () => {
      const f = frame();
      const c = new OffscreenCanvas(f.w, f.h);
      const cg = c.getContext('2d');
      cg.translate(-f.x, -f.y);
      paint(cg);
      return c;
    },
    saved: (blob, end, size) => {
      download(blob, `${fileName}-${size === 1 ? 'sharper' : `${size}x`}.${end}`);
      savedAt = history.at(-1);
      onUse('save', end);
      onUse('bigger', `${size}x`);
      say('Picture saved.');
    }
  });
  $('bigger-open').onclick = () => {
    $('save-name').onchange();
    $('save-box').close();
    bigger.open();
  };

  // --- every post shape -------------------------------------------------------------------------------
  let design = null; // the picture the shapes are made from, while the window is open
  function openShapes() {
    $('save-name').onchange();
    $('save-box').close();
    askPro(null);
    const f = frame();
    design = new OffscreenCanvas(f.w, f.h);
    const dg = design.getContext('2d');
    dg.translate(-f.x, -f.y);
    paint(dg);
    // Texts matter most, then what someone put, moved or picked here, then what was found.
    const things = layers.filter((l) => l.visible).map((l) => {
      const b = wideBox(l);
      const mine = l.text ? 10 : !l.auto || !atHome(l) ? 3 : 1;
      return { x0: b.x0 - f.x, y0: b.y0 - f.y, x1: b.x1 - f.x, y1: b.y1 - f.y, text: Boolean(l.text), weight: mine * Math.sqrt((b.x1 - b.x0) * (b.y1 - b.y0)) };
    });
    $('shapes').replaceChildren(...SHAPES.map((shape) => shapeCard(shape, f, { on: true, ...suggest(f, shape, things), ...shapeChoices[shape.id] })));
    countShapes();
    $('shapes-box').showModal();
  }
  const chosenShapes = () => SHAPES.map((shape) => ({ shape, card: root.querySelector(`#shapes [data-shape=${shape.id}]`) })).filter(({ card }) => card?.choice.on);
  function countShapes() {
    const n = chosenShapes().length;
    $('shapes-save').textContent = n === 1 ? 'Save 1 picture' : `Save ${n} pictures as a ZIP`;
    $('shapes-save').disabled = !n;
  }
  function shapeCard(shape, size, choice) {
    const make = (tag, props) => Object.assign(document.createElement(tag), props);
    const li = make('li', { choice });
    li.dataset.shape = shape.id;
    const on = make('input', { type: 'checkbox', checked: choice.on });
    const label = make('label', {});
    label.append(on, make('span', { textContent: shape.name, className: 'strong' }), make('span', { textContent: `${shape.w} × ${shape.h}`, className: 'quiet' }));
    const slides = canSlide(size, shape);
    const s = Math.min(320 / shape.w, 380 / shape.h);
    const canvas = make('canvas', { width: Math.round(shape.w * s), height: Math.round(shape.h * s) });
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', `${shape.name} preview`);
    const look = make('div', { className: 'look' });
    look.append(canvas);
    const how = make('select', { disabled: !slides });
    how.setAttribute('aria-label', `${shape.name}: how to fit`);
    how.append(new Option('Fill the shape', 'fill'), new Option('Show all of it', 'fit'));
    const at = make('input', { type: 'range', min: 0, max: 100 });
    at.setAttribute('aria-label', `${shape.name}: position`);
    const show = () => {
      li.classList.toggle('off', !choice.on);
      how.value = choice.fit ? 'fit' : 'fill';
      at.value = Math.round(choice.at * 100);
      at.style.visibility = slides && !choice.fit ? '' : 'hidden';
      canvas.classList.toggle('slides', slides && !choice.fit);
      drawShape(canvas.getContext('2d'), design, shape, choice);
    };
    const choose = (change) => {
      Object.assign(choice, change);
      shapeChoices[shape.id] = { ...shapeChoices[shape.id], ...change };
      show();
      countShapes();
    };
    on.onchange = () => choose({ on: on.checked });
    how.onchange = () => choose({ fit: how.value === 'fit' });
    at.oninput = () => choose({ at: Number(at.value) / 100 });
    let from = null;
    canvas.onpointerdown = (e) => {
      if (!slides || choice.fit) return;
      from = { x: e.clientX, y: e.clientY, at: choice.at };
      canvas.setPointerCapture(e.pointerId);
    };
    canvas.onpointermove = (e) => {
      if (!from) return;
      const cut = cutFor(size, shape, 0);
      const k = cut.w / canvas.clientWidth; // picture pixels for one on the screen
      const room = size.w - cut.w > 1 ? size.w - cut.w : size.h - cut.h;
      const moved = size.w - cut.w > 1 ? e.clientX - from.x : e.clientY - from.y;
      choose({ at: Math.min(1, Math.max(0, from.at - (moved * k) / room)) });
    };
    canvas.onpointerup = canvas.onpointercancel = () => { from = null; };
    li.append(label, look, how, at);
    show();
    return li;
  }
  async function saveShapes() {
    if (!isPro()) { askPro('editor-shapes'); return; }
    const end = $('shapes-type').value;
    const picked = chosenShapes();
    const from = design; // also if the window is closed halfway
    const at = history.at(-1);
    const opened = photo;
    $('shapes-save').disabled = true;
    $('shapes-save').textContent = 'Making the pictures…';
    try {
      const files = [];
      for (const { shape, card } of picked) {
        const c = new OffscreenCanvas(shape.w, shape.h);
        drawShape(c.getContext('2d'), from, shape, card.choice);
        files.push({ name: `${fileName}-${shape.id}-${shape.w}x${shape.h}.${end}`, blob: await c.convertToBlob({ type: TYPES[end], quality: 0.92 }) });
      }
      if (files.length === 1) download(files[0].blob, files[0].name);
      else {
        const { createZipArchive } = await import('../utils/imageCompressor');
        download(await createZipArchive(files), `${fileName}-posts.zip`);
      }
      if (photo === opened) savedAt = at;
      onUse('save', files.length === 1 ? end : 'zip');
      $('shapes-box').close();
      say(files.length === 1 ? 'Picture saved.' : `${files.length} pictures saved in one ZIP.`);
    } catch (err) {
      console.error(err);
      $('shapes-box').close();
      say('The pictures could not be made. Try again, or choose fewer shapes.');
    }
  }
  $('shapes-open').onclick = openShapes;
  $('shapes-save').onclick = saveShapes;
  $('shapes-close').onclick = () => $('shapes-box').close();
  $('shapes-box').onclick = (e) => { if (e.target === $('shapes-box')) $('shapes-box').close(); }; // outside it
  $('shapes-box').onclose = () => {
    if ($('shapes-box').open) return; // the event comes a little later: it is open again
    design = null;
    askPro(null);
    if (!document.activeElement?.matches('input, textarea, select')) toPhoto();
  };

  const answers = {};
  let saving = false;
  async function saveProject() {
    if (tool === 'crop') setTool('move');
    if (saving) return;
    if (!summary || picksRunning || stroke) { say('Wait until the current step is done, then save.'); return; }
    saving = true;
    try {
      // Ask where first: browsers only allow it right after a click. Later saves go to the same file.
      const opened = photo;
      let file = projectFile;
      if (!file && window.showSaveFilePicker) {
        file = await window.showSaveFilePicker({ suggestedName: `${fileName}.rynell`, types: [{ description: 'Rynell Studio project', accept: { 'application/octet-stream': ['.rynell'] } }] });
      }
      say('Saving the project…', true);
      const at = history.at(-1);
      const { layers: ls, cuts: cs, groups: gs, background, crop, look, fix, style } = snapshot();
      const token = nextId++;
      const removed = await new Promise((done) => {
        answers[token] = done;
        worker.postMessage({ type: 'removed', token });
      });
      const blob = await pack({ photo: opened, background, removed, crop, look, fix, style, design: doc.design, groups: gs, cuts: cs, layers: ls, nextId });
      if (file) {
        const to = await file.createWritable();
        await to.write(blob);
        await to.close();
      } else download(blob, `${fileName}.rynell`);
      if (photo === opened) {
        projectFile = file;
        savedAt = at;
      }
      onUse('save', 'project');
      say(`Project saved, ${inMB(blob.size)}. Use Open to carry on with it later.`);
    } catch (err) {
      if (err.name === 'AbortError') say('Not saved.');
      else say(`The project could not be saved: ${err.message}`);
    } finally {
      saving = false;
    }
  }
  $('project-save').onclick = () => {
    $('save-box').close();
    saveProject();
  };
  listen('beforeunload', (e) => { if (unsaved()) e.preventDefault(); });

  for (const [button, input, load] of [['open', 'file', openPhoto], ['add', 'file-add', addImage]]) {
    $(button).onclick = () => $(input).click();
    $(input).onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) load(f); };
  }
  listen('dragover', (e) => { e.preventDefault(); $('stage').classList.add('over'); });
  listen('dragleave', () => $('stage').classList.remove('over'));
  listen('drop', (e) => {
    e.preventDefault();
    $('stage').classList.remove('over');
    if (root.querySelector('dialog[open]')) return;
    const f = e.dataTransfer.files[0];
    if (f) (doc ? dropIn : openPhoto)(f);
  });
  listen('paste', (e) => {
    if (!mine(e)) return;
    const f = [...e.clipboardData.files].find((x) => x.type.startsWith('image/'));
    if (f) (doc ? dropIn : openPhoto)(f);
  });
  listen('keydown', (e) => {
    if (root.querySelector('dialog[open]') || !mine(e)) return;
    if (stroke) {
      e.preventDefault();
      if (e.key === 'Escape') cancelStroke();
      return;
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      if (doc && !drag && !marquee) saveProject();
      return;
    }
    if (e.target.matches('textarea, input[type=number]')) {
      // Undo and the rest belong to the field. Escape goes back to the photo.
      if (e.key === 'Escape') toPhoto();
      return;
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
    if (e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
    if (!e.altKey && doc && !typing(e)) {
      const look = { '+': () => zoom.step(1), '=': () => zoom.step(1), '-': () => zoom.step(-1), 0: zoom.fit, 1: () => zoom.to(1) }[e.key];
      if (look && !((e.metaKey || e.ctrlKey) && e.key === '1')) {
        e.preventDefault();
        look();
        return;
      }
    }
    if (e.metaKey || e.ctrlKey) {
      const key = e.key.toLowerCase();
      if (key === 'e' && e.shiftKey && layers.length) { e.preventDefault(); mergeAll(); return; }
      if (key === 'a' && layers.length && !typing(e)) { e.preventDefault(); selected = new Set(layers.map((l) => l.id)); update(); return; }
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
    if (e.key === 'Escape' && !$('modes').hidden) { closeModes(); return; }
    if (trace && !typing(e)) {
      const step = { Escape: trace.magnet ? traceBack : dropTrace, Enter: finishTrace, Backspace: traceBack, Delete: traceBack }[e.key];
      if (step && !(e.key === 'Enter' && e.target.matches('button, a'))) {
        e.preventDefault();
        if (!trace.down || e.key === 'Escape' || (trace.magnet && e.key !== 'Enter')) step();
        return;
      }
    }
    if (e.altKey || typing(e)) return;
    if (tool === 'crop' && cropKey(e)) return;
    if (e.shiftKey && e.key.toLowerCase() === 'w' && doc) {
      e.preventDefault();
      if (tool === 'pick') setMode(MODES[(MODES.indexOf(mode) + 1) % MODES.length]);
      else setTool('pick');
      return;
    }
    const next = { v: 'move', w: 'pick', e: 'erase', r: 'restore', c: 'crop', t: 'text' }[e.key.toLowerCase()];
    if (next) {
      e.preventDefault(); // or the letter ends up in the text field
      setTool(next);
    }
    if (e.key.toLowerCase() === 'h' && !e.repeat) $('enhance-tool').click();
    if (e.key.toLowerCase() === 'l' && doc && !e.repeat) $('fold').click();
    if (e.key.toLowerCase() === 'f' && !full.hidden && !e.repeat) full.click();
    if (brushing() && (e.key === '[' || e.key === ']')) {
      const now = Number($('size').value);
      $('size').value = e.key === ']' ? Math.max(now + 2, now * 1.2) : Math.min(now - 2, now / 1.2);
      $('size').oninput();
    }
    if (e.key === 'Enter' && document.activeElement === view && oneText()) {
      e.preventDefault();
      editText();
      return;
    }
    if (!selected.size) return;
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); act('delete'); }
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (step && document.activeElement === view) {
      e.preventDefault();
      remember();
      const n = (e.shiftKey ? 10 : 1) * Math.max(1, Math.round(Math.max(doc.w, doc.h) / 2048)); // a step you can see, also in a big photo
      for (const l of chosen()) {
        l.x += step[0] * n;
        l.y += step[1] * n;
      }
      update();
    }
  });

  for (const [src, alt] of SAMPLES) {
    const b = document.createElement('button');
    const img = new Image();
    img.src = src;
    img.alt = `Try it with ${alt}`;
    b.append(img);
    b.onclick = async () => openPhoto(await (await fetch(img.src)).blob());
    $('samples').append(b);
  }

  refresh();

  // For the test script.
  window.editor = { state: () => ({ future: future.length, zoom: { ...zoom.at }, photo, doc, layers, groups, cuts, trace: trace?.magnet && { nodes: trace.magnet.nodes(trace.at), length: trace.magnet.points.length }, holes: openHoles().map((c) => c.id), selected: [...selected], summary, history, ready }), paint, update, setSelected: (ids) => { selected = new Set(ids); update(); } };

  // The poster behind the opening page: redrawn when the window or the text (font, samples) changes size.
  const poster = new ResizeObserver(() => {
    if (!$('empty').hidden) drawPoster($('poster'), { w: $('welcome').offsetWidth, h: $('welcome').offsetHeight });
  });
  poster.observe($('poster'));
  poster.observe($('welcome'));

  $('ai').hidden = $('to-ai').hidden = !ai;
  if (ai) $('promise').textContent = 'Turn the things in it into layers you can drag. Your photo stays on this device, unless you use AI fill or AI styles.';

  const stop = () => {
    gone.abort();
    bigger.stop();
    worker.terminate();
    poster.disconnect();
    clearTimeout(hideTimer);
    clearTimeout(previewTimer);
    delete window.editor;
    root.replaceChildren();
  };
  return { stop, refresh, openEnhanced };
}
