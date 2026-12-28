import PageShell from './PageShell';
import { proPriceLabel, TIP_URL } from '../config/site';
import coffeeSmall from '../assets/thomas-coffee-480.webp';
import coffeeLarge from '../assets/thomas-coffee-800.webp';

const AboutPage = ({ route, onContactClick }) => (
  <PageShell
    route={route}
    lead={<>Rynell Studio is a small, loud set of creative tools made by <strong>Thomas Rynell</strong>, a Swedish digital designer based in Poland.</>}
  >
    <figure className="about-portrait">
      <img
        src={coffeeSmall}
        srcSet={`${coffeeSmall} 480w, ${coffeeLarge} 800w`}
        sizes="(max-width: 680px) 300px, 320px"
        width={800}
        height={1203}
        alt="Thomas Rynell drinking a latte from a black Rynell Studio mug"
        loading="lazy"
        decoding="async"
      />
      <figcaption>
        Fuelled by coffee.
        {TIP_URL && <> <a href={TIP_URL} target="_blank" rel="noopener noreferrer">Buy the next one ☕</a></>}
      </figcaption>
    </figure>

    <p>
      It started as a brand experiment and kept growing into the tools on this site: profile picture frames, a photo
      editor, converters, a vector tracer and a GIF maker.
    </p>

    <section aria-labelledby="rules-heading">
      <h2 id="rules-heading">Three rules shape every tool</h2>
      <p><strong>Your files stay yours.</strong> The tools run in your browser, so photos, PDFs and data are processed on your device. Close the tab and it’s gone. The one exception is AI fill and AI styles in the Photo Editor, two Pro extras that send a photo or part of it to an AI model, and ask first.</p>
      <p><strong>Free means free.</strong> No account, no watermark, no daily limit on the free tools, and no reduced-quality export.</p>
      <p><strong>Designed, not generated.</strong> The tools are meant to look and feel good to use, not like one more grey online converter.</p>
    </section>

    <section aria-labelledby="free-heading">
      <h2 id="free-heading">How it stays free</h2>
      <p>
        <a href="/pro">Rynell Studio Pro</a> is a one-time {proPriceLabel()} unlock that adds extras to the tools, such as batch
        conversion, premium frames and video export. It pays for keeping the free tools free.
        {TIP_URL && <> There’s also a <a href={TIP_URL} target="_blank" rel="noopener noreferrer">tip jar</a> if you just want to say thanks.</>}
      </p>
    </section>

    <section aria-labelledby="contact-heading">
      <h2 id="contact-heading">Get in touch</h2>
      <p>
        Ideas, bugs or a tool you wish existed?{' '}
        {onContactClick
          ? <><button type="button" className="page-inline-btn" onClick={onContactClick}>Send a message</button>.</>
          : 'Use “Let’s talk” in the footer.'}
        {' '}See more of Thomas’s work at <a href="https://rynell.org" target="_blank" rel="noopener noreferrer">rynell.org</a>.
      </p>
    </section>
  </PageShell>
);

export default AboutPage;
