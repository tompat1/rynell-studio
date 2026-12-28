import stickerSvg from '../assets/brand/rynell-studio-sticker.svg';
import { TIP_URL } from '../config/site';

const MadeByStrip = ({ onContactClick }) => {
  return (
    <section id="made-by" className="made-by-section bg-halftone">
      <div className="container made-by-container">
        <div className="section-label">ABOUT</div>
        <div className="made-by-card">
          <div className="made-by-mark" aria-hidden="true">
            <img src={stickerSvg} alt="" width={44} height={44} />
          </div>
          <div className="made-by-copy">
            <h2 className="made-by-title comic-text">MADE BY THOMAS RYNELL</h2>
            <p className="made-by-intro">
              Swedish digital designer based in Poland. These tools started as a brand experiment and kept growing. See more work at{' '}
              <a href="https://rynell.org" target="_blank" rel="noopener noreferrer" className="made-by-inline-link">
                rynell.org
              </a>
              .
            </p>
            <p className="made-by-more">
              <a href="/about" className="made-by-inline-link">More about the studio →</a>
            </p>
          </div>
          <div className="made-by-actions">
            <a
              href="https://rynell.org"
              target="_blank"
              rel="noopener noreferrer"
              className="made-by-btn primary"
            >
              See my work ↗
            </a>
            <button
              type="button"
              onClick={onContactClick}
              className="made-by-btn secondary"
            >
              Let&apos;s talk
            </button>
            {TIP_URL && (
              <a href={TIP_URL} target="_blank" rel="noopener noreferrer" className="made-by-tip">
                Buy me a coffee ↗
              </a>
            )}
          </div>
        </div>
      </div>

      <style>{`
        .made-by-more { margin: 0.7rem 0 0; font: 1rem/1.4 var(--font-body); }
        .made-by-tip { align-self: center; color: var(--text-secondary); font: 600 0.9rem/1.3 var(--font-body); text-decoration: underline; }
        .made-by-tip:hover { color: var(--primary-orange); }
        .made-by-section {
          position: relative;
          padding: 5.5rem 0;
          background: var(--bg-primary);
          color: var(--text-primary);
          scroll-margin-top: 80px;
          border-top: 2px solid var(--border-color);
        }
        .made-by-container {
          position: relative;
          z-index: 1;
        }
        .made-by-card {
          margin-top: 1.5rem;
          display: grid;
          grid-template-columns: auto minmax(0, 1fr) auto;
          align-items: center;
          gap: 2rem;
          padding: 2.2rem 2.4rem;
          border: 3px solid var(--text-primary);
          background: var(--bg-card);
          box-shadow: 10px 10px 0 var(--primary-orange);
        }
        .made-by-mark {
          width: 72px;
          height: 72px;
          display: grid;
          place-items: center;
          border: 2px solid var(--primary-orange);
          background: var(--dark-blue);
          box-shadow: 4px 4px 0 var(--secondary-blue);
          flex-shrink: 0;
        }
        .made-by-mark img {
          width: 44px;
          height: 44px;
          object-fit: contain;
        }
        .made-by-title {
          margin: 0 0 0.55rem;
          font-family: var(--font-heading);
          font-size: clamp(2.1rem, 4vw, 3.2rem);
          letter-spacing: 2px;
          line-height: 0.95;
          transform: skewX(-8deg);
        }
        .made-by-intro {
          margin: 0;
          max-width: 600px;
          color: var(--text-secondary);
          font-family: var(--font-body);
          font-size: 1rem;
          line-height: 1.55;
        }
        .made-by-inline-link {
          color: var(--primary-orange);
          font-weight: 600;
          text-decoration: underline;
          text-underline-offset: 3px;
        }
        .made-by-actions {
          display: flex;
          align-items: center;
          gap: 0.85rem;
          flex-wrap: wrap;
        }
        .made-by-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-height: 46px;
          padding: 0.7rem 1.35rem;
          font-family: var(--font-body);
          font-size: var(--text-action);
          font-weight: 700;
          text-decoration: none;
          cursor: pointer;
          transition: transform 0.15s ease, box-shadow 0.15s ease;
          white-space: nowrap;
        }
        .made-by-btn.primary {
          border: 2px solid #000;
          background: var(--primary-orange);
          color: #000;
          box-shadow: 4px 4px 0 var(--secondary-blue);
        }
        .made-by-btn.primary:hover {
          transform: translate(-2px, -2px);
          box-shadow: 6px 6px 0 var(--secondary-blue);
        }
        .made-by-btn.secondary {
          border: 2px solid var(--text-primary);
          background: transparent;
          color: var(--text-primary);
          box-shadow: 4px 4px 0 #000;
        }
        .made-by-btn.secondary:hover {
          transform: translate(-2px, -2px);
          border-color: var(--primary-orange);
          color: var(--primary-orange);
        }
        @media (max-width: 900px) {
          .made-by-card {
            grid-template-columns: 1fr;
            gap: 1.4rem;
            padding: 1.75rem;
          }
        }
      `}</style>
    </section>
  );
};

export default MadeByStrip;
