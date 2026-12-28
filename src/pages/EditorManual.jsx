import { Inline } from './RichText';
import { Dots, Examples } from './Slabs';
import { EDITOR_MANUAL } from './manualSlabs';

const Slab = ({ id, title, intro, link, children }) => (
  <article className="pro-tool" aria-labelledby={`manual-${id}`}>
    <div className="pro-tool-bg" aria-hidden="true"><Dots /><Dots className="second" /></div>
    <header className="pro-tool-head">
      <h2 id={`manual-${id}`}>{title}</h2>
      {link && <a className="pro-tool-open" href={link.href}>{link.text}</a>}
    </header>
    <p className="manual-intro"><Inline text={intro} /></p>
    {children}
  </article>
);

const Items = ({ items }) => (
  <ul className="pro-feature-list pro-tool-features">
    {items.map(([name, text]) => (
      <li key={name}>
        <h3>{name}</h3>
        <span><Inline text={text} /></span>
      </li>
    ))}
  </ul>
);

// The quick manual under the Photo Editor. `faq` also feeds the FAQPage JSON-LD, so all of it is shown.
const EditorManual = ({ faq }) => (
  <div className="manual">
    <Slab id="faq" title="Quick answers" intro="New here? Start with these.">
      <Items items={faq.map(({ q, a }) => [q, a])} />
    </Slab>
    {EDITOR_MANUAL.map(({ shots, items, layout, ...slab }) => (
      <Slab key={slab.id} {...slab}>
        <Examples shots={shots} className={layout} />
        <Items items={items} />
      </Slab>
    ))}
  </div>
);

export default EditorManual;
