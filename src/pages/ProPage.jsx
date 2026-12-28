import PageShell from './PageShell';
import Faq from './Faq';
import ProKeyForm from '../pro/ProKeyForm';
import { GetProButton } from '../pro/ProDialog';
import { usePro } from '../pro/ProContext';
import { PRO_FAQ, PRO_FEATURES, PRO_FEATURE_GROUPS, PRO_FREE_PROMISE, PRO_TOOLS } from '../pro/proFeatures';
import { proPriceLabel } from '../config/site';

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
      lead={`${PRO_FEATURES.length} extra features across Profile Pic, Photo Editor, Convert, Vector and GIF Maker, unlocked with one payment. No subscription, no account.`}
    >
      <section className="pro-page-hero-offer" aria-label="Price">
        <p className="pro-page-price">
          <strong>{price}</strong>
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
            <span>Pro runs in your browser too, so your files stay on your device. The one exception is AI fill in the Photo Editor, which asks first. Unlocking Pro sends your license key and a device label, to check the key.</span>
          </li>
          <li>
            <strong>Free stays free</strong>
            <span>{PRO_FREE_PROMISE}</span>
          </li>
        </ul>
      </section>

      <section className="pro-page-tools" aria-labelledby="pro-includes">
        <h2 id="pro-includes">What Pro adds, tool by tool</h2>
        {PRO_FEATURE_GROUPS.map((group) => {
          const info = toolInfo(group.tool);
          const headingId = `pro-tool-${group.tool.toLowerCase().replace(/[^a-z]+/g, '-')}`;
          return (
            <article key={group.tool} className="pro-tool" aria-labelledby={headingId}>
              <header className="pro-tool-head">
                <h3 id={headingId}>{group.tool}</h3>
                <span className="pro-tool-count">{group.features.length} extra{group.features.length > 1 ? 's' : ''}</span>
                <a className="pro-tool-open" href={info.href}>Open {group.tool} →</a>
              </header>
              {info.free && (
                <p className="pro-tool-free"><b>Free:</b> {info.free}</p>
              )}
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

      <Faq items={PRO_FAQ} />

      <p className="page-small">
        Payments are handled by Polar, our merchant of record. See the <a href="/terms">terms</a>,{' '}
        <a href="/privacy">privacy</a> and <a href="/refunds">refunds</a> pages.
      </p>
    </PageShell>
  );
};

export default ProPage;
