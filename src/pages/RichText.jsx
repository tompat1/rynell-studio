import { parseInline } from '../site/richText';

/** Inline copy with [links](/path), **bold** and `code` (see site/richText.js). */
export const Inline = ({ text }) =>
  parseInline(text).map((t, i) => {
    if (t.type === 'link') {
      const external = /^https?:/.test(t.href);
      return external
        ? <a key={i} href={t.href} target="_blank" rel="noopener noreferrer">{t.text}</a>
        : <a key={i} href={t.href}>{t.text}</a>;
    }
    if (t.type === 'bold') return <strong key={i}>{t.text}</strong>;
    if (t.type === 'code') return <code key={i}>{t.text}</code>;
    return t.text;
  });

/**
 * Body blocks for a section: a string is a paragraph; { list: [] } a bullet list;
 * { steps: [] } a numbered list; { code: '' } a code block.
 */
export const Blocks = ({ blocks }) =>
  blocks.map((b, i) => {
    if (typeof b === 'string') return <p key={i}><Inline text={b} /></p>;
    if (b.list) return <ul key={i} className="page-list">{b.list.map((item) => <li key={item}><Inline text={item} /></li>)}</ul>;
    if (b.steps) return <ol key={i} className="page-steps">{b.steps.map((item) => <li key={item}><Inline text={item} /></li>)}</ol>;
    if (b.code) return <pre key={i} className="page-code"><code>{b.code}</code></pre>;
    return null;
  });

/** An H2 section with an id made from its heading. */
export const Section = ({ heading, blocks }) => {
  const id = `s-${heading.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;
  return (
    <section aria-labelledby={id}>
      <h2 id={id}>{heading}</h2>
      <Blocks blocks={blocks} />
    </section>
  );
};
