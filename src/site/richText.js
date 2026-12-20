// A tiny inline markup for page copy: [text](/path), **bold** and `code`.
// The same strings feed the visible page (RichText.jsx) and plain-text places such as the
// FAQPage JSON-LD and meta tags, via plainText().

const TOKEN = /\[([^\]]+)\]\(([^)\s]+)\)|\*\*([^*]+)\*\*|`([^`]+)`/g;

/** [{ type: 'text' | 'link' | 'bold' | 'code', text, href? }] */
export function parseInline(input = '') {
  const out = [];
  let last = 0;
  for (const m of String(input).matchAll(TOKEN)) {
    if (m.index > last) out.push({ type: 'text', text: input.slice(last, m.index) });
    if (m[1] !== undefined) out.push({ type: 'link', text: m[1], href: m[2] });
    else if (m[3] !== undefined) out.push({ type: 'bold', text: m[3] });
    else out.push({ type: 'code', text: m[4] });
    last = m.index + m[0].length;
  }
  if (last < String(input).length) out.push({ type: 'text', text: String(input).slice(last) });
  return out;
}

/** The text a reader sees, without the markup. */
export const plainText = (input = '') => parseInline(input).map((t) => t.text).join('');

/** Every internal link target in a string, for the link checks. */
export const linkTargets = (input = '') => parseInline(input).filter((t) => t.type === 'link').map((t) => t.href);
