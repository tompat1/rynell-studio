import PageShell from './PageShell';
import Faq from './Faq';
import ProKeyForm from '../pro/ProKeyForm';
import { GetProButton } from '../pro/ProDialog';
import { usePro } from '../pro/ProContext';
import { PRO_FAQ, PRO_FEATURES, PRO_FREE_PROMISE } from '../pro/proFeatures';
import { proPriceLabel } from '../config/site';

const ProPage = ({ route }) => {
  const { isPro, openPanel } = usePro();
  return (
    <PageShell
      route={route}
      lead="A one-time unlock for extra Profile Pic features. No subscription, no account, and your photos still never leave your device."
    >
      <section className="pro-page-offer" aria-labelledby="pro-includes">
        <h2 id="pro-includes">What Pro adds to Profile Pic</h2>
        <ul className="pro-feature-list">
          {PRO_FEATURES.map((f) => (
            <li key={f.id}>
              <strong>{f.title}</strong>
              <span>{f.text}</span>
            </li>
          ))}
        </ul>
        <p className="pro-page-price">
          <span>One-time price</span>
          <strong>{proPriceLabel()}</strong>
        </p>
        <p className="pro-free-note">{PRO_FREE_PROMISE}</p>
        {isPro ? (
          <div className="pro-page-active">
            <p className="pro-status">Pro is active in this browser. Thank you!</p>
            <div className="pro-actions">
              <a className="pro-btn primary" href="/profile-picture-maker">Open Profile Pic</a>
              <button type="button" className="pro-btn ghost" onClick={() => openPanel('overview')}>Manage Pro</button>
            </div>
          </div>
        ) : (
          <div className="pro-actions">
            <GetProButton source="pro-page" />
            <a className="pro-btn ghost" href="/profile-picture-maker">Try the free tool</a>
          </div>
        )}
      </section>

      {!isPro && (
        <section className="pro-key-section pro-page-key" aria-labelledby="pro-have-key">
          <h2 id="pro-have-key">I have a key</h2>
          <ProKeyForm />
        </section>
      )}

      <Faq items={PRO_FAQ} />

      <p className="page-small">
        Payments are handled by Lemon Squeezy, our merchant of record. See the <a href="/terms">terms</a>,{' '}
        <a href="/privacy">privacy</a> and <a href="/refunds">refunds</a> pages.
      </p>
    </PageShell>
  );
};

export default ProPage;
