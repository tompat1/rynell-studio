import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import '../products/products.css';
import cap from '../assets/merch/cap_merch_tangerine_02.webp';
import phoneCase from '../assets/merch/caseiphone_merch_blackout_10.webp';
import hoodie from '../assets/merch/hoodie_merch_tangerine_03.webp';
import ProBadge from '../pro/ProBadge';
import ProHint, { useProHint } from '../pro/ProHint';
import { usePro } from '../pro/ProContext';
import { BACKGROUNDS, MAX_PHOTOS, SHADOWS, SIZES, START, compose, placeFor, rulesFor, uniqueNames } from '../products/products';
import { trackExport, trackToolStart } from '../utils/analytics';
import { triggerBlobDownload } from '../utils/downloadHelper';
import { steadyWorker } from '../utils/steady';

const FEATURE = 'editor-products';
const SAMPLES = [[cap, 'cap', 'a cap'], [phoneCase, 'phone-case', 'a phone case'], [hoodie, 'hoodie', 'a hoodie']];
const many = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** One finished photo, drawn small. */
const Preview = ({ image, size, settings, name }) => {
  const ref = useRef(null);
  useEffect(() => {
    const scale = 420 / Math.max(size.w, size.h);
    const c = ref.current;
    c.width = Math.round(size.w * scale);
    c.height = Math.round(size.h * scale);
    compose(c.getContext('2d'), image, size, settings);
  }, [image, size, settings]);
  const see = rulesFor(size, settings).background === 'none';
  return <canvas ref={ref} className={see ? 'pp-see' : ''} role="img" aria-label={`${name}, finished`} style={{ aspectRatio: `${size.w} / ${size.h}` }} />;
};

/** The original photo, to draw a box around the product when the wrong thing was cut out. */
const BoxDialog = ({ item, onCut, onClose }) => {
  const dialog = useRef(null);
  const frame = useRef(null);
  const from = useRef(null);
  const [box, setBox] = useState(item.box);
  useEffect(() => { if (!dialog.current.open) dialog.current.showModal(); }, []);
  const at = (e) => {
    const r = frame.current.getBoundingClientRect();
    const fit = (v) => Math.min(1, Math.max(0, v));
    return { x: fit((e.clientX - r.left) / r.width), y: fit((e.clientY - r.top) / r.height) };
  };
  const move = (e) => {
    if (!from.current) return;
    const [a, b] = [from.current, at(e)];
    setBox({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });
  };
  const good = box && box.w > 0.03 && box.h > 0.03;
  return (
    <dialog ref={dialog} className="pp-dialog" aria-labelledby="pp-box-title" onClose={onClose} onClick={(e) => { if (e.target === dialog.current) dialog.current.close(); }}>
      <div className="pp-dialog-in">
        <h3 id="pp-box-title">Drag a box around the product</h3>
        <p>Everything outside the box is left out. Leave a little room around the product.</p>
        <div
          ref={frame}
          className="pp-box-photo"
          onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); from.current = at(e); setBox(null); }}
          onPointerMove={move}
          onPointerUp={() => { from.current = null; }}
          onPointerCancel={() => { from.current = null; }}
        >
          <img src={item.url} alt={`${item.name}, the original photo`} draggable={false} />
          {box && <span className="pp-box" style={{ left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.w * 100}%`, height: `${box.h * 100}%` }} />}
        </div>
        <div className="pp-row">
          <button type="button" className="pp-btn main" disabled={!good} onClick={() => { onCut(box); dialog.current.close(); }}>Cut out this part</button>
          {item.box && <button type="button" className="pp-btn" onClick={() => { onCut(null); dialog.current.close(); }}>Use the whole photo</button>}
          <button type="button" className="pp-btn" onClick={() => dialog.current.close()}>Cancel</button>
        </div>
      </div>
    </dialog>
  );
};

const Choice = ({ legend, name, options, value, onChange, children }) => (
  <fieldset className="pp-set">
    <legend>{legend}</legend>
    <div className="pp-pills">
      {options.map((o) => (
        <label key={o.id} className={value === o.id ? 'on' : ''}>
          <input type="radio" name={name} checked={value === o.id} onChange={() => onChange(o.id)} />
          {o.name}
        </label>
      ))}
    </div>
    {children}
  </fieldset>
);

const ProductPhotos = () => {
  const { isPro } = usePro();
  const { hint, showHint } = useProHint('products');
  const [items, setItems] = useState([]);
  const [settings, setSettings] = useState(START);
  const [have, setHave] = useState(null); // is the model on this device? null: not known yet
  const [getting, setGetting] = useState(null); // 0 to 1 while downloading
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(null); // { done, all }
  const [boxFor, setBoxFor] = useState(null);
  const [over, setOver] = useState(false);
  const worker = useRef(null);
  const picker = useRef(null);
  const nextId = useRef(1);
  const answers = useRef(new Map()); // token: what to do when the pictures are ready
  const stopped = useRef(false);
  const sent = useRef(new Set()); // photos the worker has been asked to cut: id:turn

  const change = useCallback((id, turn, what) => setItems((all) => all.map((i) => (i.id === id && (turn === undefined || i.turn === turn) ? { ...i, ...what } : i))), []);

  useEffect(() => {
    const w = steadyWorker(() => new Worker(new URL('../products/products.worker.js', import.meta.url), { type: 'module' }));
    const waitingFor = answers.current;
    worker.current = w;
    sent.current.clear();
    w.onmessage = ({ data }) => {
      const { id, turn } = data;
      if (data.type === 'have') { setHave(data.have); setGetting(null); }
      if (data.type === 'getting') setGetting(data.part);
      if (data.type === 'notgot') { setGetting(null); if (data.text) setNote(`Nothing was downloaded: ${data.text}`); }
      if (data.type === 'working') change(id, turn, { state: 'working' });
      if (data.type === 'cut') change(id, turn, { state: 'done', image: data.image, real: data.real, edge: data.edge });
      if (data.type === 'nothing') change(id, turn, { state: 'nothing', image: null });
      if (data.type === 'failed' && !data.token) change(id, turn, { state: 'failed', image: null, text: data.text });
      if (data.token) { waitingFor.get(data.token)?.(data); waitingFor.delete(data.token); }
    };
    w.onerror = () => setNote('Product Photos could not start. Reload the page. If that doesn’t help, this browser may be too old.');
    return () => { w.terminate(); for (const done of waitingFor.values()) done({ type: 'failed' }); waitingFor.clear(); };
  }, [change]);

  // Photos wait until the model is here.
  useEffect(() => {
    if (!have) return;
    for (const { id, file, box, turn, state } of items) {
      const job = `${id}:${turn}`;
      if (state !== 'new' || sent.current.has(job)) continue;
      sent.current.add(job);
      worker.current.postMessage({ type: 'cut', id, file, box, turn });
    }
  }, [have, items]);

  const add = (list) => {
    const files = [...list].filter((f) => f.type.startsWith('image/') || /\.(jpe?g|png|webp|avif|heic|heif)$/i.test(f.name));
    if (!files.length) { setNote('Those files aren’t pictures. Use JPG, PNG or WebP.'); return; }
    const room = Math.max(0, MAX_PHOTOS - items.length);
    setNote(files.length > room ? `${MAX_PHOTOS} photos at a time is the most. ${many(files.length - room, 'photo')} left out.` : '');
    if (!room) return;
    trackToolStart('products');
    setItems((all) => [...all, ...files.slice(0, room).map((file) => ({ id: nextId.current++, turn: 1, name: file.name, file, url: URL.createObjectURL(file), box: null, state: 'new', image: null }))]);
  };
  const addSample = async ([src, name]) => {
    const blob = await (await fetch(src)).blob();
    add([new File([blob], `${name}.webp`, { type: 'image/webp' })]);
  };
  const forget = (list) => {
    for (const { id, url } of list) { worker.current.postMessage({ type: 'drop', id }); URL.revokeObjectURL(url); }
  };
  const remove = (id) => {
    forget(items.filter((i) => i.id === id));
    setItems((all) => all.filter((i) => i.id !== id));
  };
  const clear = () => { forget(items); setItems([]); setNote(''); showHint(null, { clicked: false }); };
  const cutAgain = (item, box) => setItems((all) => all.map((i) => (i.id === item.id ? { ...i, box, turn: i.turn + 1, state: 'new' } : i)));
  const set = (what) => setSettings((s) => ({ ...s, ...what }));

  const sizes = useMemo(() => SIZES.filter((s) => settings.sizes.includes(s.id)), [settings.sizes]);
  const [shown, setShown] = useState('square');
  const size = sizes.find((s) => s.id === shown) ?? sizes[0];
  const ready = items.filter((i) => i.state === 'done');
  const busy = items.filter((i) => ['new', 'working'].includes(i.state)).length;
  const pictures = ready.length * sizes.length;
  // Free: one photo, in one size. More photos or sizes at once is Pro.
  const needsPro = !isPro && (items.length > 1 || sizes.length > 1);

  const make = (item) => new Promise((done) => {
    const token = `${item.id}-${Math.random()}`;
    answers.current.set(token, done);
    worker.current.postMessage({ type: 'save', id: item.id, sizes, settings, token });
  });
  const save = async (which) => {
    if (needsPro) { showHint(FEATURE); return; }
    stopped.current = false;
    setSaving({ done: 0, all: which.length });
    const names = uniqueNames(which.map((i) => i.name));
    const files = [];
    let failed = 0;
    for (const [n, item] of which.entries()) {
      if (stopped.current) break;
      const answer = await make(item);
      if (answer.type !== 'saved') failed++;
      for (const f of answer.files ?? []) files.push({ name: sizes.length > 1 && which.length > 1 ? `${f.size}/${names[n]}.${f.end}` : `${names[n]}-${f.size}.${f.end}`, blob: f.blob, end: f.end });
      setSaving({ done: n + 1, all: which.length });
    }
    try {
      if (stopped.current) { setNote('Stopped. Nothing was saved.'); return; }
      if (!files.length) { setNote('The pictures could not be made. Try again, or use smaller photos.'); return; }
      if (files.length === 1) triggerBlobDownload(files[0].blob, files[0].name);
      else {
        const { createZipArchive } = await import('../utils/imageCompressor');
        triggerBlobDownload(await createZipArchive(files), 'product-photos.zip');
      }
      trackExport('products', files.length === 1 ? files[0].end : 'zip');
      setNote(`Saved ${many(files.length, 'picture')}${files.length > 1 ? ' in one ZIP' : ''}.${failed ? ` ${many(failed, 'photo')} could not be made.` : ''}`);
    } catch {
      setNote('The ZIP could not be made. Try fewer photos at a time.');
    } finally {
      setSaving(null);
    }
  };

  const drop = {
    onDragOver: (e) => { e.preventDefault(); setOver(true); },
    onDragLeave: (e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(false); },
    onDrop: (e) => { e.preventDefault(); setOver(false); add(e.dataTransfer.files); }
  };
  const input = <input ref={picker} type="file" accept="image/*" multiple hidden aria-label="Choose product photos" onChange={(e) => { add(e.target.files); e.target.value = ''; }} />;

  if (!items.length) {
    return (
      <section id="product-photos" className={`pp container ${over ? 'over' : ''}`} aria-label="Product photos" {...drop}>
        {input}
        <div className="pp-start">
          <button type="button" className="pp-drop" onClick={() => picker.current.click()}>Choose your product photos</button>
          <p>or drop them here, up to {MAX_PHOTOS} at once. They stay on this device.</p>
          <div className="pp-samples">
            <span>No photo at hand? Try one of ours:</span>
            {SAMPLES.map((s) => (
              <button key={s[1]} type="button" onClick={() => addSample(s)}><img src={s[0]} alt={`Try it with ${s[2]}`} width="96" height="96" /></button>
            ))}
          </div>
        </div>
        {note && <p className="pp-note" role="status">{note}</p>}
      </section>
    );
  }

  return (
    <section id="product-photos" className={`pp container ${over ? 'over' : ''}`} aria-label="Product photos" {...drop}>
      {input}
      {have === false && (
        <div className="pp-get">
          <div>
            <h2>One download first</h2>
            <p>The part that finds your products runs on this device, so your photos are never uploaded. It’s about 95 MB, once. After that your browser keeps it.</p>
          </div>
          {getting === null
            ? <button type="button" className="pp-btn main" onClick={() => { setNote(''); setGetting(0); worker.current.postMessage({ type: 'get' }); }}>Download and start</button>
            : (
              <div className="pp-row">
                <progress max="1" value={getting} aria-label="Download" />
                <span>{Math.round(getting * 100)}%</span>
                <button type="button" className="pp-btn" onClick={() => worker.current.postMessage({ type: 'stop' })}>Stop</button>
              </div>
            )}
        </div>
      )}
      <div className="pp-work">
        <div className="pp-panel">
          <Choice legend="Background" name="pp-background" options={BACKGROUNDS} value={settings.background} onChange={(background) => set({ background })}>
            {settings.background === 'colour' && (
              <label className="pp-colour"><input type="color" value={settings.colour} onChange={(e) => set({ colour: e.target.value })} /> {settings.colour}</label>
            )}
          </Choice>
          <Choice legend="Shadow" name="pp-shadow" options={SHADOWS} value={settings.shadow} onChange={(shadow) => set({ shadow })} />
          <label className="pp-set pp-range">
            <span>Product size <b>{settings.fill}%</b></span>
            <input type="range" min="50" max="100" value={settings.fill} onChange={(e) => set({ fill: Number(e.target.value) })} />
          </label>
          <fieldset className="pp-set">
            <legend>Sizes {!isPro && <ProBadge className="tiny" />}</legend>
            {SIZES.map((s) => (
              <label key={s.id} className="pp-size">
                <input
                  type="checkbox"
                  checked={settings.sizes.includes(s.id)}
                  onChange={(e) => {
                    const next = e.target.checked ? [...settings.sizes, s.id] : settings.sizes.filter((x) => x !== s.id);
                    if (!next.length) return;
                    set({ sizes: next });
                    setShown(e.target.checked ? s.id : next[0]);
                  }}
                />
                <span><b>{s.name}</b><small>{s.note}</small></span>
              </label>
            ))}
          </fieldset>
          <Choice legend="File type" name="pp-type" options={[{ id: 'jpg', name: 'JPG' }, { id: 'png', name: 'PNG' }, { id: 'webp', name: 'WebP' }]} value={settings.type} onChange={(type) => set({ type })}>
            {settings.background === 'none' && settings.type === 'jpg' && <p className="pp-small">JPG can’t be see-through, so you get PNG.</p>}
          </Choice>
        </div>

        <div className="pp-main">
          <div className="pp-bar">
            <p className="pp-count" aria-live="polite">
              {saving ? `Making the pictures: ${saving.done} of ${saving.all}` : busy && have ? `Cutting out: ${items.length - busy} of ${items.length} done` : `${many(ready.length, 'photo')} ready`}
            </p>
            {sizes.length > 1 && (
              <div className="pp-pills small" role="group" aria-label="Size shown">
                {sizes.map((s) => <button key={s.id} type="button" className={s === size ? 'on' : ''} aria-pressed={s === size} onClick={() => setShown(s.id)}>{s.name}</button>)}
              </div>
            )}
            <span className="pp-gap" />
            <button type="button" className="pp-btn" onClick={() => picker.current.click()} disabled={Boolean(saving)}>Add photos</button>
            <button type="button" className="pp-btn" onClick={clear} disabled={Boolean(saving)}>Start over</button>
            {saving
              ? <button type="button" className="pp-btn" onClick={() => { stopped.current = true; }}>Stop</button>
              : (
                <button type="button" className="pp-btn main" disabled={!ready.length || busy > 0} onClick={() => save(ready)}>
                  {pictures <= 1 ? 'Save the picture' : `Save ${pictures} pictures as a ZIP`} {needsPro && <ProBadge className="tiny" />}
                </button>
              )}
          </div>
          {needsPro && hint !== FEATURE && <p className="pp-small">Free saves one photo in one size at a time. You can try everything here first; saving several together is Pro.</p>}
          <ProHint feature={FEATURE} hint={hint} />
          {note && <p className="pp-note" role="status">{note}</p>}
          <ul className="pp-grid">
            {items.map((item) => {
              const soft = item.image && placeFor(item.image, size, rulesFor(size, settings));
              const blown = soft && Math.max(soft.w, soft.h) > item.real * 1.8;
              return (
                <li key={item.id} className={`pp-card is-${item.state}`}>
                  <div className="pp-pic" style={{ aspectRatio: `${size.w} / ${size.h}` }}>
                    {item.image && <Preview image={item.image} size={size} settings={settings} name={item.name} />}
                    {!item.image && ['nothing', 'failed'].includes(item.state) && <p>{item.state === 'nothing' ? 'No product found. Drag a box around it.' : item.text}</p>}
                    {['new', 'working'].includes(item.state) && <p className="pp-wait">{item.state === 'working' ? 'Cutting out…' : have ? 'Waiting…' : 'Waiting for the download'}</p>}
                  </div>
                  <div className="pp-info">
                    <span className="pp-name" title={item.name}>{item.name}</span>
                    {item.state === 'done' && item.edge && <small>Cut off by the edge of the photo.</small>}
                    {item.state === 'done' && blown && <small>Small in the photo, so it may look soft.</small>}
                    <div className="pp-row">
                      <button type="button" onClick={() => setBoxFor(item.id)} disabled={!have || Boolean(saving) || ['new', 'working'].includes(item.state)} aria-label={`Fix the cut-out of ${item.name}`}>Fix cut-out</button>
                      <button type="button" onClick={() => remove(item.id)} disabled={Boolean(saving)} aria-label={`Remove ${item.name}`}>Remove</button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
      {boxFor && items.some((i) => i.id === boxFor) && (
        <BoxDialog key={boxFor} item={items.find((i) => i.id === boxFor)} onClose={() => setBoxFor(null)} onCut={(box) => cutAgain(items.find((i) => i.id === boxFor), box)} />
      )}
    </section>
  );
};

export default ProductPhotos;
