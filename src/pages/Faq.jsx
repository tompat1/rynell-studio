import { Inline } from './RichText';

// A visible FAQ. The same list feeds the FAQPage JSON-LD, so the two can never drift apart.
// `fold` shows only the questions until one is opened, for pages that are long already.
const Faq = ({ items, heading = 'Questions', fold = false }) => (
  <section className="page-faq" aria-labelledby="faq-heading">
    <h2 id="faq-heading">{heading}</h2>
    {items.map((item) => (fold ? (
      <details key={item.q} className="page-faq-item page-faq-fold">
        <summary><h3><Inline text={item.q} /></h3></summary>
        <p><Inline text={item.a} /></p>
      </details>
    ) : (
      <div key={item.q} className="page-faq-item">
        <h3><Inline text={item.q} /></h3>
        <p><Inline text={item.a} /></p>
      </div>
    )))}
  </section>
);

export default Faq;
