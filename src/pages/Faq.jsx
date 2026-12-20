import { Inline } from './RichText';

// A visible FAQ. The same list feeds the FAQPage JSON-LD, so the two can never drift apart.
const Faq = ({ items, heading = 'Questions' }) => (
  <section className="page-faq" aria-labelledby="faq-heading">
    <h2 id="faq-heading">{heading}</h2>
    {items.map((item) => (
      <div key={item.q} className="page-faq-item">
        <h3><Inline text={item.q} /></h3>
        <p><Inline text={item.a} /></p>
      </div>
    ))}
  </section>
);

export default Faq;
