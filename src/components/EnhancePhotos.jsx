import { useCallback, useEffect, useRef, useState } from 'react';
import '../products/products.css';
import '../enhance/enhance.css';
import dark from '../assets/enhance/van-dark.webp';
import dull from '../assets/enhance/portrait-dull.webp';
import yellow from '../assets/enhance/cap-yellow.webp';
import ProBadge from '../pro/ProBadge';
import ProHint, { useProHint } from '../pro/ProHint';
import { usePro } from '../pro/ProContext';
import { MAX_PHOTOS, uniqueNames } from '../products/products';
import { trackExport, trackToolStart } from '../utils/analytics';
import { triggerBlobDownload } from '../utils/downloadHelper';
import { sendToEditor } from '../utils/handPhoto';
import { steadyWorker } from '../utils/steady';

const FEATURE = 'editor-enhance';
const SAMPLES = [[dark, 'van', 'a van, too dark'], [dull, 'portrait', 'a portrait, dull'], [yellow, 'cap', 'a cap, too yellow']];
const VIEWS = [{ id: 'half', name: 'Half and half' }, { id: 'after', name: 'After' }, { id: 'before', name: 'Before' }];
const TYPES = [{ id: 'same', name: 'As it was' }, { id: 'jpg', name: 'JPG' }, { id: 'png', name: 'PNG' }, { id: 'webp', name: 'WebP' }];
const many = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
const typeOf = (file) => ({ 'image/png': 'png', 'image/webp': 'webp' }[file.type] ?? 'jpg');

/**
 * One photo, drawn small. How strong it is, is how much of the full change is drawn over the photo.
 * Half and half: the line between before and after can be dragged, or moved with the arrow keys.
 */
const Preview = ({ item, view, strength }) => {
  const ref = useRef(null);
  const box = useRef(null);
  const [line, setLine] = useState(50); // percent from the left
  const { before, after, name } = item;
  const half = view === 'half';
  useEffect(() => {
    const c = ref.current;
    c.width = before.width;
    c.height = before.height;
    const g = c.getContext('2d');
    g.drawImage(before, 0, 0);
    if (view === 'before') return;
    const from = half ? Math.round((c.width * line) / 100) : 0;
    g.save();
    g.beginPath();
    g.rect(from, 0, c.width, c.height);
    g.clip();
    g.globalAlpha = strength / 100;
    g.drawImage(after, 0, 0);
    g.restore();
  }, [before, after, view, half, line, strength]);
  const to = (e) => {
    const r = box.current.getBoundingClientRect();
    setLine(Math.min(100, Math.max(0, ((e.clientX - r.left) / r.width) * 100)));
  };
  const drag = half ? {
    onPointerDown: (e) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); to(e); },
    onPointerMove: (e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) to(e); }
  } : {};
  const onKeyDown = (e) => {
    const next = { ArrowLeft: line - 5, ArrowDown: line - 5, ArrowRight: line + 5, ArrowUp: line + 5, Home: 0, End: 100 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    setLine(Math.min(100, Math.max(0, next)));
  };
  return (
    <div ref={box} className={`en-view ${half ? 'half' : ''}`} {...drag}>
      <canvas ref={ref} role="img" aria-label={`${name}, ${{ half: 'before on the left, after on the right', after: 'after', before: 'before' }[view]}`} />
      {half && (
        <span className="en-line" style={{ left: `${line}%` }} role="slider" tabIndex={0} aria-label={`Line between before and after, ${name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(line)} onKeyDown={onKeyDown}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l-6 6 6 6M15 6l6 6-6 6" /></svg>
        </span>
      )}
    </div>
  );
};

const Pills = ({ legend, name, options, value, onChange }) => (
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
  </fieldset>
);

const EnhancePhotos = () => {
  const { isPro } = usePro();
  const { hint, showHint } = useProHint('enhance');
  const [items, setItems] = useState([]);
  const [strength, setStrength] = useState(100);
  const [type, setType] = useState('same');
  const [view, setView] = useState('half');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(null); // { done, all }
  const [over, setOver] = useState(false);
  const worker = useRef(null);
  const picker = useRef(null);
  const nextId = useRef(1);
  const answers = useRef(new Map()); // token: what to do when the picture is ready
  const stopped = useRef(false);

  const change = useCallback((id, what) => setItems((all) => all.map((i) => (i.id === id ? { ...i, ...what } : i))), []);

  useEffect(() => {
    const w = steadyWorker(() => new Worker(new URL('../enhance/enhance.worker.js', import.meta.url), { type: 'module' }));
    const waiting = answers.current;
    worker.current = w;
    w.onmessage = ({ data }) => {
      const { id, token } = data;
      if (data.type === 'working') change(id, { state: 'working' });
      if (data.type === 'seen') change(id, { state: 'done', before: data.before, after: data.after, size: data.size });
      if (data.type === 'failed' && !token) change(id, { state: 'failed', text: data.text });
      if (token) { waiting.get(token)?.(data); waiting.delete(token); }
    };
    w.onerror = () => setNote('Enhance Photos could not start. Reload the page. If that doesn’t help, this browser may be too old.');
    return () => { w.terminate(); for (const done of waiting.values()) done({ type: 'failed' }); waiting.clear(); };
  }, [change]);

  const add = (list) => {
    const files = [...list].filter((f) => (f.type.startsWith('image/') && f.type !== 'image/svg+xml') || /\.(jpe?g|png|webp|avif|heic|heif)$/i.test(f.name));
    if (!files.length) { setNote('Those files aren’t photos. Use JPG, PNG or WebP.'); return; }
    const room = Math.max(0, MAX_PHOTOS - items.length);
    setNote(files.length > room ? `${MAX_PHOTOS} photos at a time is the most. ${many(files.length - room, 'photo')} left out.` : '');
    if (!room) return;
    trackToolStart('enhance');
    const fresh = files.slice(0, room).map((file) => ({ id: nextId.current++, name: file.name, file, state: 'new' }));
    for (const { id, file } of fresh) worker.current.postMessage({ type: 'look', id, file });
    setItems((all) => [...all, ...fresh]);
  };
  const addSample = async ([src, name]) => {
    const blob = await (await fetch(src)).blob();
    add([new File([blob], `${name}.webp`, { type: 'image/webp' })]);
  };
  const forget = (list) => { for (const { id } of list) worker.current.postMessage({ type: 'drop', id }); };
  const remove = (id) => {
    forget(items.filter((i) => i.id === id));
    setItems((all) => all.filter((i) => i.id !== id));
  };
  const clear = () => { forget(items); setItems([]); setNote(''); showHint(null, { clicked: false }); };

  const ready = items.filter((i) => i.state === 'done');
  const busy = items.filter((i) => ['new', 'working'].includes(i.state)).length;
  const needsPro = !isPro && ready.length > 1; // free: one photo at a time

  const make = ({ id, file }) => new Promise((done) => {
    const token = `${id}-${Math.random()}`;
    answers.current.set(token, done);
    worker.current.postMessage({ type: 'save', id, strength, format: type === 'same' ? typeOf(file) : type, token });
  });
  const save = async (which) => {
    stopped.current = false;
    setNote('');
    setSaving({ done: 0, all: which.length });
    const names = uniqueNames(which.map((i) => i.name));
    const files = [];
    let failed = 0;
    let other = ''; // the type this browser made instead of WebP
    for (const [n, item] of which.entries()) {
      if (stopped.current) break;
      const { blob, end } = await make(item);
      if (end && end !== 'webp' && (type === 'webp' || (type === 'same' && typeOf(item.file) === 'webp'))) other = end.toUpperCase();
      if (blob) files.push({ name: `${names[n]}-enhanced.${end}`, blob, end });
      else failed++;
      setSaving({ done: n + 1, all: which.length });
    }
    try {
      if (stopped.current) { setNote('Stopped. Nothing was saved.'); return; }
      if (!files.length) { setNote('The photos could not be saved. Try again, or use smaller ones.'); return; }
      if (files.length === 1) triggerBlobDownload(files[0].blob, files[0].name);
      else {
        const { createZipArchive } = await import('../utils/imageCompressor');
        triggerBlobDownload(await createZipArchive(files), 'enhanced-photos.zip');
      }
      trackExport('enhance', files.length === 1 ? files[0].end : 'zip');
      setNote(`Saved ${many(files.length, 'photo')}${files.length > 1 ? ' in one ZIP' : ''}.${failed ? ` ${many(failed, 'photo')} could not be saved.` : ''}${other ? ` This browser can’t make WebP, so you got ${other}.` : ''}`);
    } catch {
      setNote('The ZIP could not be made. Try fewer photos at a time.');
    } finally {
      setSaving(null);
    }
  };
  const edit = async ({ file }) => {
    setNote('');
    try {
      await sendToEditor(file, strength);
    } catch (err) {
      setNote(err.message === 'blocked' ? 'Your browser blocked the new tab. Allow pop-ups for this site and try again.' : 'The photo could not be handed to the Photo Editor. Save it here, and open it there.');
    }
  };
  const saveAll = () => { if (needsPro) showHint(FEATURE); else save(ready); };

  const drop = {
    onDragOver: (e) => { e.preventDefault(); setOver(true); },
    onDragLeave: (e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(false); },
    onDrop: (e) => { e.preventDefault(); setOver(false); if (!saving) add(e.dataTransfer.files); }
  };
  const input = <input ref={picker} type="file" accept="image/*" multiple hidden aria-label="Choose photos" onChange={(e) => { add(e.target.files); e.target.value = ''; }} />;

  if (!items.length) {
    return (
      <section id="enhance-photos" className={`pp en container ${over ? 'over' : ''}`} aria-label="Enhance photos" {...drop}>
        {input}
        <div className="pp-start">
          <button type="button" className="pp-drop" onClick={() => picker.current.click()}>Choose your photos</button>
          <p>or drop them here, up to {MAX_PHOTOS} at once. They stay on this device.</p>
          <div className="pp-samples">
            <span>No photo at hand? Try one of ours, spoiled on purpose:</span>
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
    <section id="enhance-photos" className={`pp en container ${over ? 'over' : ''}`} aria-label="Enhance photos" {...drop}>
      {input}
      <div className="pp-work">
        <div className="pp-panel">
          <label className="pp-set pp-range">
            <span>Strength <b>{strength}%</b></span>
            <input type="range" min="0" max="100" value={strength} disabled={Boolean(saving)} onChange={(e) => setStrength(Number(e.target.value))} />
          </label>
          <Pills legend="Show" name="en-view" options={VIEWS} value={view} onChange={setView} />
          <Pills legend="File type" name="en-type" options={TYPES} value={type} onChange={setType} />
          <p className="pp-small">Every photo gets what it needs. The strength is for all of them.</p>
        </div>

        <div className="pp-main">
          <div className="pp-bar">
            <p className="pp-count" aria-live="polite">
              {saving ? `Saving: ${saving.done} of ${saving.all}` : busy ? `Enhancing: ${items.length - busy} of ${items.length} done` : `${many(ready.length, 'photo')} ready`}
            </p>
            <span className="pp-gap" />
            <button type="button" className="pp-btn" onClick={() => picker.current.click()} disabled={Boolean(saving)}>Add photos</button>
            <button type="button" className="pp-btn" onClick={clear} disabled={Boolean(saving)}>Start over</button>
            {saving
              ? <button type="button" className="pp-btn" onClick={() => { stopped.current = true; }}>Stop</button>
              : (
                <button type="button" className="pp-btn main" disabled={!ready.length || busy > 0} onClick={saveAll}>
                  {ready.length <= 1 ? 'Save the photo' : `Save ${ready.length} photos as a ZIP`} {needsPro && <ProBadge className="tiny" />}
                </button>
              )}
          </div>
          {needsPro && hint !== FEATURE && <p className="pp-small">Free saves one photo at a time, with the button under it. All of them in one ZIP is Pro.</p>}
          <ProHint feature={FEATURE} hint={hint} />
          {note && <p className="pp-note" role="status">{note}</p>}
          <ul className={`pp-grid en-grid ${items.length === 1 ? 'single' : ''}`}>
            {items.map((item) => (
              <li key={item.id} className={`pp-card is-${item.state}`}>
                <div className="pp-pic en-pic">
                  {item.before && <Preview item={item} view={view} strength={strength} />}
                  {item.state === 'failed' && <p>{item.text}</p>}
                  {['new', 'working'].includes(item.state) && <p className="pp-wait">{item.state === 'working' ? 'Enhancing…' : 'Waiting…'}</p>}
                </div>
                <div className="pp-info">
                  <span className="pp-name" title={item.name}>{item.name}</span>
                  {item.size && item.size.w < item.size.width && <small>Too big for this device: saved at {item.size.w} × {item.size.h}.</small>}
                  <div className="pp-row">
                    {items.length > 1 && item.state === 'done' && <button type="button" onClick={() => save([item])} disabled={Boolean(saving)} aria-label={`Save ${item.name}`}>Save</button>}
                    {item.state === 'done' && <button type="button" onClick={() => edit(item)} disabled={Boolean(saving)} aria-label={`Open ${item.name} in the Photo Editor, in a new tab`}>Open in editor</button>}
                    <button type="button" onClick={() => remove(item.id)} disabled={Boolean(saving)} aria-label={`Remove ${item.name}`}>Remove</button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
};

export default EnhancePhotos;
