import { proPriceLabel } from '../config/site';
import { usePro } from '../pro/ProContext';
import { PRO_FEATURES } from '../pro/proFeatures';

// Home page: what Pro costs and adds. Static copy, pre-rendered; gone once Pro is unlocked.
const HomeProStrip = () => {
  const { isPro } = usePro();
  if (isPro) return null;
  return (
    <section className="home-pro" aria-labelledby="home-pro-heading">
      <div className="container">
        <div className="home-pro-card">
          <div>
            <h2 id="home-pro-heading" className="home-pro-title comic-text">GO PRO. {proPriceLabel()}, ONCE.</h2>
            <p>
              {PRO_FEATURES.length} extras across Profile Pic, Photo Editor, GIF Maker, Convert and Vector: premium frames, layer effects, batch export,
              video to GIF, colour layers and more. No subscription, no account. 14-day refund.
            </p>
          </div>
          <a className="pro-btn primary" href="/pro">See what’s in Pro →</a>
        </div>
      </div>

      <style>{`
        .home-pro { padding: 3.5rem 0; background: var(--bg-primary); color: var(--text-primary); }
        .home-pro-card {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 1.5rem 2.5rem;
          padding: 1.8rem 2.2rem;
          border: 3px solid var(--primary-orange);
          background: var(--bg-card);
          box-shadow: 8px 8px 0 var(--secondary-blue, #0078FF);
        }
        .home-pro-title {
          margin: 0 0 0.6rem;
          font-family: var(--font-heading);
          font-size: clamp(2.1rem, 4vw, 3.2rem);
          letter-spacing: 2px;
          line-height: 0.95;
          transform: skewX(-8deg);
        }
        .home-pro-card p { margin: 0; max-width: 62ch; color: var(--text-secondary); font: 1rem/1.55 var(--font-body); }
        .home-pro-card .pro-btn { flex: none; }
        @media (max-width: 760px) {
          .home-pro { padding: 2.5rem 0; }
          .home-pro-card { flex-direction: column; align-items: flex-start; padding: 1.5rem; box-shadow: 6px 6px 0 var(--secondary-blue, #0078FF); }
        }
      `}</style>
    </section>
  );
};

export default HomeProStrip;
