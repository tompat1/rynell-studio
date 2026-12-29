import { Inline } from './RichText';

// Made with the editor itself, and not touched up afterwards.
const files = import.meta.glob('../assets/remove/*.webp', { eager: true, query: '?url', import: 'default' });

/** Pictures before and after, side by side. `items`: [{ id, title, text, before, after }], the last two are alt texts. */
const BeforeAfter = ({ heading, items }) => (
  <section aria-labelledby="examples-heading">
    <h2 id="examples-heading">{heading}</h2>
    <div className="page-pairs">
      {items.map(({ id, title, text, ...alt }) => (
        <article key={id} className="page-pair">
          <div className="page-pair-shots">
            {['before', 'after'].map((when) => (
              <figure key={when}>
                <img src={files[`../assets/remove/${id}-${when}.webp`]} width="720" height="540" alt={alt[when]} loading="lazy" decoding="async" />
                <figcaption>{when === 'before' ? 'Before' : 'After'}</figcaption>
              </figure>
            ))}
          </div>
          <h3>{title}</h3>
          <p><Inline text={text} /></p>
        </article>
      ))}
    </div>
  </section>
);

export default BeforeAfter;
