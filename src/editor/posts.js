// The windows for templates and the brand kit. Anyone can look at the templates with their own photo,
// use the free ones, and try a brand kit for as long as the page is open. The other templates, and
// keeping the kit, are Pro.
import { COLOURS, NO_BRAND, coloursOf, loadBrand, readFont, readLogo, readyFonts, removeBrand, saveBrand } from './brand.js';
import { SHAPES } from './shapes.js';
import { TEMPLATES, sketch } from './templates.js';
import { FONTS, fontsReady, isProFont, loadFont } from './text.js';

/**
 * `current()`: what is open, as { photo: { bitmap, sample }, own } (both can be missing).
 * `sample()`: the example photo, as a bitmap. `read(file)`: a photo file as a bitmap.
 * `begin({ template, shape, lead, kit, photo, own })`: makes it; false if someone changed their mind.
 * `changed()`: the kit is another one now. `back()`: a window was closed.
 */
export function createPosts({ $, isPro, askPro, say, current, sample, read, begin, changed, back }) {
  let kit = NO_BRAND;
  let kept = false; // the kit is on this device
  let looked = false; // for a kept one
  let shape = SHAPES[1];
  let lead = '';
  let from = {}; // see current()
  let small = null; // the photo for the small pictures: { of, bitmap }
  let round = 0;
  const wait = () => new Promise((done) => { setTimeout(done); });
  const make = (tag, props = {}, ...inside) => { const el = Object.assign(document.createElement(tag), props); el.append(...inside); return el; };

  async function smaller(photo) {
    if (small?.of === photo.bitmap) return small;
    const { width, height } = photo.bitmap;
    const s = Math.min(1, 900 / Math.max(width, height));
    small = { of: photo.bitmap, sample: photo.sample, bitmap: await createImageBitmap(photo.bitmap, { resizeWidth: Math.round(width * s), resizeHeight: Math.round(height * s), resizeQuality: 'high' }) };
    return small;
  }
  const thePhoto = async () => from.photo ?? { bitmap: await sample(), sample: true };

  // --- templates --------------------------------------------------------------------------------------
  async function show() {
    const mine = ++round;
    $('templates').dataset.shape = shape.id;
    for (const b of $('templates-shapes').children) b.setAttribute('aria-pressed', b.dataset.shape === shape.id);
    for (const b of $('templates-lead').children) {
      b.setAttribute('aria-pressed', b.dataset.lead === lead);
      if (b.dataset.lead) b.firstChild.style.background = kit.colours[b.dataset.lead];
    }
    $('templates-photo').textContent = from.photo && !from.photo.sample ? 'Change photo' : 'Use your own photo';
    $('brand-from-templates').textContent = kit === NO_BRAND ? 'Add your brand' : 'Edit brand kit';
    await fontsReady;
    const photo = await smaller(await thePhoto());
    const k = 460 / Math.max(shape.w, shape.h);
    for (const { template, canvas } of cards) {
      if (mine !== round || !$('templates-box').open) return;
      const c = new OffscreenCanvas(Math.round(shape.w * k), Math.round(shape.h * k)).getContext('2d');
      sketch(c, template, { kit, lead, photo, own: from.own });
      Object.assign(canvas, { width: c.canvas.width, height: c.canvas.height });
      canvas.getContext('2d').drawImage(c.canvas, 0, 0);
      await wait(); // the window stays quick
    }
  }
  const cards = TEMPLATES.map((template) => {
    const canvas = make('canvas', { width: 368, height: 460 });
    const name = make('span', {}, template.name);
    if (!template.free) name.append(make('span', { className: 'ed-pro', textContent: 'PRO' }));
    const b = make('button', { type: 'button' }, canvas, name);
    b.dataset.template = template.id;
    b.onclick = () => pick(template);
    $('templates').append(make('li', {}, b));
    return { template, canvas };
  });
  let starting = false;
  async function pick(template) {
    if (!template.free && !isPro()) { askPro('editor-templates'); $('templates-hint').scrollIntoView({ block: 'nearest' }); return; }
    if (starting) return;
    starting = true;
    try {
      askPro(null);
      await fontsReady;
      if (await begin({ template, shape, lead, kit, photo: await thePhoto(), own: from.own }) !== false) $('templates-box').close();
    } catch (err) {
      console.error(err);
      say('The template could not be made. Try again.');
      $('templates-box').close();
    } finally {
      starting = false;
    }
  }
  $('templates-shapes').append(...SHAPES.map((s) => {
    const b = make('button', { type: 'button', onclick: () => { shape = s; show(); } }, s.name, make('small', { textContent: `${s.w} × ${s.h}` }));
    b.dataset.shape = s.id;
    return b;
  }));
  $('templates-lead').append(...Object.entries({ '': 'Mixed', ...COLOURS }).map(([id, name]) => {
    const b = make('button', { type: 'button', onclick: () => { lead = id; show(); } });
    if (id) b.append(make('i', { className: 'swatch' }));
    b.append(name);
    b.dataset.lead = id;
    return b;
  }));
  function open() {
    from = current();
    askPro(null);
    $('templates-box').showModal();
    show();
  }
  $('templates-open').onclick = $('to-templates').onclick = open;
  $('templates-photo').onclick = () => $('file-template').click();
  $('file-template').onchange = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      from = { ...from, photo: { bitmap: await read(file) } };
      note('templates-note');
      show();
    } catch {
      note('templates-note', 'That file could not be read as an image.');
    }
  };
  function note(id, text = '') { $(id).textContent = text; $(id).hidden = !text; }

  // --- the brand kit ----------------------------------------------------------------------------------
  let draft = null; // the kit in the window
  const FONT_FIELDS = { heading: 'brand-heading', body: 'brand-body' };
  function fillIn() {
    $('brand-name').value = draft.name;
    $('brand-handle').value = draft.handle;
    for (const id of Object.keys(COLOURS)) $(`brand-${id}`).value = draft.colours[id];
    for (const [k, id] of Object.entries(FONT_FIELDS)) {
      const options = Object.entries(FONTS).filter(([f, { own }]) => !own || draft.fonts.some((o) => o.id === f));
      $(id).replaceChildren(...options.map(([f, { name }]) => new Option(isProFont(f) && !isPro() ? `${name} (Pro)` : name, f)), new Option(isPro() ? 'Add your own font…' : 'Add your own font… (Pro)', 'add'));
      $(id).value = draft[k];
    }
    $('brand-logo-pick').textContent = draft.logo ? 'Change logo' : 'Choose a logo';
    $('brand-logo-gone').hidden = $('brand-logo').hidden = $('brand-from-logo').hidden = !draft.logo;
    if (draft.logo) {
      const { width, height } = draft.logo;
      const s = Math.min(1, 240 / width, 120 / height);
      const c = Object.assign($('brand-logo'), { width: Math.ceil(width * s), height: Math.ceil(height * s) }).getContext('2d');
      c.imageSmoothingQuality = 'high';
      c.drawImage(draft.logo, 0, 0, c.canvas.width, c.canvas.height);
    }
    $('brand-use').hidden = isPro();
    $('brand-gone').hidden = !kept;
    examples();
  }
  let drawing = 0;
  function examples() {
    cancelAnimationFrame(drawing);
    drawing = requestAnimationFrame(async () => {
      await fontsReady;
      const photo = await smaller(await thePhoto());
      if (!draft) return;
      for (const canvas of $('brand-examples').children) {
        const c = new OffscreenCanvas(400, 500).getContext('2d');
        sketch(c, TEMPLATES.find((t) => t.id === canvas.dataset.example), { kit: draft, photo });
        canvas.getContext('2d').drawImage(c.canvas, 0, 0);
      }
    });
  }
  const set = (change) => { draft = { ...draft, ...change }; examples(); };
  $('brand-name').oninput = () => set({ name: $('brand-name').value.trim() });
  $('brand-handle').oninput = () => set({ handle: $('brand-handle').value.trim() });
  for (const id of Object.keys(COLOURS)) $(`brand-${id}`).oninput = () => set({ colours: { ...draft.colours, [id]: $(`brand-${id}`).value } });
  let fontFor = null;
  for (const [k, id] of Object.entries(FONT_FIELDS)) {
    $(id).onchange = async () => {
      const font = $(id).value;
      $(id).value = draft[k];
      note('brand-note');
      if ((font === 'add' || isProFont(font)) && !isPro()) { askPro('editor-brand'); return; }
      if (font === 'add') { fontFor = k; $('file-font').click(); return; }
      try {
        await loadFont(font);
        if (!draft) return;
        set({ [k]: font });
        $(id).value = font;
      } catch {
        note('brand-note', 'That font could not be downloaded. Check your connection and try again.');
      }
    };
  }
  $('file-font').onchange = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file || !draft) return;
    try {
      if (file.size > 5e6) throw new Error('too big');
      const font = await readFont(file);
      if (!draft) return;
      draft = { ...draft, fonts: [...draft.fonts, font], [fontFor]: font.id };
      note('brand-note');
      fillIn();
    } catch {
      note('brand-note', 'That font could not be used. Choose a TTF, OTF, WOFF or WOFF2 file under 5 MB.');
    }
  };
  $('brand-logo-pick').onclick = () => $('file-logo').click();
  $('file-logo').onchange = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file || !draft) return;
    try {
      const logo = await readLogo(file);
      if (!draft) return;
      const untouched = Object.keys(COLOURS).every((id) => draft.colours[id] === NO_BRAND.colours[id]);
      draft = { ...draft, logo, ...(untouched && { colours: { ...draft.colours, ...coloursOf(logo) } }) };
      note('brand-note', untouched ? 'The colours come from your logo. Change any you like.' : '');
      fillIn();
    } catch {
      note('brand-note', 'That logo could not be read. Choose a PNG, SVG, JPG or WebP file.');
    }
  };
  $('brand-logo-gone').onclick = () => { draft = { ...draft, logo: null }; note('brand-note'); fillIn(); $('brand-logo-pick').focus(); };
  $('brand-from-logo').onclick = () => { draft = { ...draft, colours: { ...draft.colours, ...coloursOf(draft.logo) } }; fillIn(); };

  function openBrand() {
    draft = kit;
    if (!$('templates-box').open) from = current();
    askPro(null);
    note('brand-note');
    $('brand-box').showModal();
    fillIn();
  }
  function take(next) {
    kit = next;
    $('brand-box').close();
    if ($('templates-box').open) show();
    changed();
  }
  $('brand-open').onclick = $('brand-from-templates').onclick = openBrand;
  $('brand-use').onclick = () => { take(draft); say('Your brand is ready to use until you close this page.'); };
  $('brand-save').onclick = async () => {
    if (!isPro()) { askPro('editor-brand'); $('brand-hint').scrollIntoView({ block: 'nearest' }); return; }
    const used = [draft.heading, draft.body];
    const next = { ...draft, fonts: draft.fonts.filter((f) => used.includes(f.id)) };
    let text = 'Brand kit saved on this device.';
    try {
      await saveBrand(next);
      kept = true;
    } catch (err) {
      console.warn(err);
      text = 'This browser doesn’t keep it, for example because the window is private. It works until you close this page.';
    }
    take(next);
    say(text);
  };
  $('brand-gone').onclick = async () => {
    if (!confirm('Remove your brand kit from this device?')) return;
    try {
      await removeBrand();
      kept = false;
      take(NO_BRAND);
      say('Brand kit removed.');
    } catch {
      note('brand-note', 'It could not be removed. Try again.');
    }
  };
  $('brand-box').addEventListener('close', () => { draft = null; });

  for (const id of ['templates', 'brand']) {
    const box = $(`${id}-box`);
    $(`${id}-close`).onclick = () => box.close();
    box.addEventListener('click', (e) => { if (e.target === box) box.close(); }); // outside it
    box.addEventListener('close', () => { askPro(null); back(); });
  }

  /** Call when Pro has changed: a kept kit is for Pro. */
  async function refresh() {
    if (draft) fillIn();
    if (!isPro() || looked) return;
    looked = true;
    const found = await loadBrand();
    if (!found) return;
    kept = true;
    if (kit !== NO_BRAND) return; // one was just made
    kit = await readyFonts(found);
    changed();
  }
  return { refresh, kit: () => (kit === NO_BRAND ? null : kit) };
}
