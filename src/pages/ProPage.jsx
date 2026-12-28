import './pro-page.css';
import PageShell from './PageShell';
import Faq from './Faq';
import ProKeyForm from '../pro/ProKeyForm';
import { GetProButton } from '../pro/ProDialog';
import { usePro } from '../pro/ProContext';
import { PRO_FAQ, PRO_FEATURES, PRO_FEATURE_GROUPS, PRO_FREE_PROMISE, PRO_TOOLS } from '../pro/proFeatures';
import { proPriceLabel } from '../config/site';
import original from '../assets/styles/original.webp';
import game from '../assets/styles/game.webp';
import manga from '../assets/styles/manga.webp';
import anime from '../assets/styles/anime.webp';
import cyber from '../assets/styles/cyber.webp';
import eighties from '../assets/styles/eighties.webp';
import sixties from '../assets/styles/sixties.webp';
import soul from '../assets/styles/soul.webp';
import comic from '../assets/styles/comic.webp';

// One photo in every AI style, straight from the AI.
const STYLE_SHOTS = [
  [game, 'Game cover'], [manga, 'Manga'], [anime, 'Anime'], [cyber, 'Cyberpunk'],
  [eighties, 'Retro 80s'], [sixties, '60s hippie'], [soul, '70s soul'], [comic, 'Pop comic']
];

const slug = (tool) => tool.toLowerCase().replace(/[^a-z]+/g, '-');

// Halftone dots that grow along a slope. Colour, angle and place come from pro-page.css.
const Dots = ({ className = '' }) => <span className={`pro-dots ${className}`} />;

const StyleWall = () => (
  <div className="pro-styles">
    <figure className="pro-styles-original">
      <img src={original} width={640} height={640} alt="A portrait of a man with glasses, drinking from a mug" loading="lazy" decoding="async" />
      <figcaption>The photo, and its AI styles</figcaption>
    </figure>
    {STYLE_SHOTS.map(([src, name]) => (
      <figure key={name}>
        <img src={src} width={400} height={400} alt={`The same portrait redrawn by AI: ${name}`} loading="lazy" decoding="async" />
        <figcaption>{name}</figcaption>
      </figure>
    ))}
  </div>
);

// Everything on this page comes from proFeatures.js, so a new extra shows up here by itself.
const toolInfo = (tool) => PRO_TOOLS.find((t) => t.tool === tool) || { tool, href: '/', free: '' };

const OfferActions = ({ bottom = false }) => {
  const { isPro, openPanel } = usePro();
  if (isPro) {
    return (
      <div className="pro-page-active">
        <p className="pro-status">Pro is active in this browser. Thank you!</p>
        <div className="pro-actions">
          <a className="pro-btn primary" href="/profile-picture-maker">Open Profile Pic</a>
          <button type="button" className="pro-btn ghost" onClick={() => openPanel('overview')}>Manage Pro</button>
        </div>
      </div>
    );
  }
  return (
    <div className="pro-actions">
      <GetProButton />
      {bottom
        ? <a className="pro-btn ghost" href="/profile-picture-maker">Try the tools free</a>
        : <a className="pro-btn ghost" href="#pro-includes">See all {PRO_FEATURES.length} extras</a>}
    </div>
  );
};

const ProPage = ({ route }) => {
  const { isPro } = usePro();
  const price = proPriceLabel();
  const toolCount = PRO_FEATURE_GROUPS.length;
  return (
    <PageShell
      route={route}
      className="page-pro"
      lead={`${PRO_FEATURES.length} extra features across Profile Pic, Photo Editor, Convert, Vector and GIF Maker, unlocked with one payment. No subscription, no account.`}
    >
      <div className="pro-hero-art" aria-hidden="true"><Dots /><Dots className="second" /></div>

      <section className="pro-page-hero-offer" aria-label="Price">
        <p className="pro-page-price">
          <strong className="pro-burst">
            <svg viewBox="0 0 200 200" aria-hidden="true"><polygon points="198,100 171.5,111.9 189.8,130.8 163.8,134.5 176.7,159.7 149.1,153.4 151.5,178.8 129.1,166.4 124.2,195.5 106,172.3 92.1,194.9 82.2,170.3 61.2,188.5 60.3,160.7 36,169.5 42.8,144.5 13.1,147 31.4,123.5 5.8,115.7 27.5,100 3.9,84 31.4,76.5 17.4,55.3 42.8,55.5 33.4,27.7 60.3,39.3 61.5,12.3 82.2,29.7 92,4 106,27.7 123.2,8.2 129.1,33.6 154,17.4 149.1,46.6 175.1,41.6 163.8,65.5 191.8,68.5 171.5,88.1" /></svg>
            <b>{price}</b>
          </strong>
          <span>Once, All Tooling Included</span>
        </p>
        <ul className="pro-page-points">
          <li>No subscription</li>
          <li>No account</li>
          <li>14-day refund</li>
        </ul>
        <OfferActions />
      </section>

      <section className="pro-page-why" aria-labelledby="pro-why">
        <h2 id="pro-why">Why it’s worth it</h2>
        <ul className="pro-why-grid">
          <li>
            <strong>{PRO_FEATURES.length} extras in {toolCount} tools</strong>
            <span>One key unlocks every extra on this page, in every tool on the site.</span>
          </li>
          <li>
            <strong>Pay once, keep it</strong>
            <span>{price}, one time. Nothing to renew, nothing to cancel.</span>
          </li>
          <li>
            <strong>Private, like the free tools</strong>
            <span>Pro runs in your browser too, so your files stay on your device. The one exception is AI fill and AI styles in the Photo Editor, which ask first. Unlocking Pro sends your license key and a device label, to check the key.</span>
          </li>
          <li>
            <strong>Free stays free</strong>
            <span>{PRO_FREE_PROMISE}</span>
          </li>
        </ul>
      </section>

      <section className="pro-page-tools" aria-labelledby="pro-includes">
        <h2 id="pro-includes">What Pro adds, tool by tool</h2>
        <ul className="pro-jump">
          {PRO_FEATURE_GROUPS.map((group) => (
            <li key={group.tool}>
              <a className="pro-jump-link" href={`#pro-tool-${slug(group.tool)}`}>{group.tool} <span>{group.features.length}</span></a>
            </li>
          ))}
        </ul>
        {PRO_FEATURE_GROUPS.map((group) => {
          const info = toolInfo(group.tool);
          const headingId = `pro-tool-${slug(group.tool)}`;
          return (
            <article key={group.tool} className="pro-tool" aria-labelledby={headingId}>
              <div className="pro-tool-bg" aria-hidden="true"><Dots /><Dots className="second" /></div>
              <header className="pro-tool-head">
                <h3 id={headingId}>{group.tool}</h3>
                <span className="pro-tool-count">{group.features.length} extra{group.features.length > 1 ? 's' : ''}</span>
                <a className="pro-tool-open" href={info.href}>Open {group.tool} →</a>
              </header>
              {info.free && (
                <p className="pro-tool-free"><b>Free:</b> {info.free}</p>
              )}
              {group.tool === 'Photo Editor' && <StyleWall />}
              <ul className="pro-feature-list pro-tool-features">
                {group.features.map((f) => (
                  <li key={f.id} id={f.id}>
                    <strong>{f.title}</strong>
                    <span>{f.text}</span>
                  </li>
                ))}
              </ul>
            </article>
          );
        })}
      </section>

      <section className="pro-page-closing" aria-labelledby="pro-closing">
        <h2 id="pro-closing">{isPro ? 'You have every extra' : `Every extra for ${price}`}</h2>
        {!isPro && (
          <p>Pay once at checkout, get a license key by email, paste it into “I have a key”. Changed your mind? Ask within 14 days for a full refund.</p>
        )}
        <OfferActions bottom />
      </section>

      {!isPro && (
        <section className="pro-key-section pro-page-key" aria-labelledby="pro-have-key">
          <h2 id="pro-have-key">I have a key</h2>
          <ProKeyForm />
        </section>
      )}

      <Faq items={PRO_FAQ} fold />

      <p className="page-small">
        Payments are handled by Polar, our merchant of record. See the <a href="/terms">terms</a>,{' '}
        <a href="/privacy">privacy</a> and <a href="/refunds">refunds</a> pages.
      </p>
    </PageShell>
  );
};

export default ProPage;
