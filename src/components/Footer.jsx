import logoSvg from '../assets/brand/rynell-studio-primary.svg';
import logoOnLightSvg from '../assets/brand/rynell-studio-primary-on-light.svg';
import { ENABLE_AI_STUDIO } from '../config/features';
import { usePro } from '../pro/ProContext';
import { TIP_URL } from '../config/site';

const Footer = ({ onContactClick }) => {
  const { isPro, openPanel } = usePro();
  return (
    <footer className="global-footer">
      <div className="container footer-container">
        <div className="footer-top">
          <a href="/" className="footer-brand-link" aria-label="Rynell Studio home">
            <img src={logoSvg} alt="" width={225} height={48} className="footer-logo on-dark" />
            <img src={logoOnLightSvg} alt="" width={225} height={48} className="footer-logo on-light" loading="lazy" />
          </a>

          <nav className="footer-nav" aria-label="Footer tools navigation">
            <a href="/#profile-pic">Profile Pic</a>
            {ENABLE_AI_STUDIO && <a href="/#ai-studio">AI Studio</a>}
            <a href="/photo-editor">Photo Editor</a>
            <a href="/#convert">Convert</a>
            <a href="/image-to-vector">Vector</a>
            <a href="/#gif">GIF Maker</a>
            <a href="https://rynell.org" target="_blank" rel="noopener noreferrer" className="footer-ext">
              rynell.org ↗
            </a>
            {onContactClick && (
              <button type="button" onClick={onContactClick} className="footer-contact-btn">
                Let&apos;s talk
              </button>
            )}
          </nav>
        </div>

        <div className="footer-tool-groups" aria-label="All tool pages">
          <div className="footer-group">
            <h3 className="footer-group-title">Profile Pic</h3>
            <ul className="footer-group-list">
              <li><a href="/profile-picture-maker">Profile picture maker</a></li>
              <li><a href="/linkedin-profile-picture-frame">LinkedIn frame</a></li>
              <li><a href="/open-to-work-frame">#OpenToWork frame</a></li>
              <li><a href="/hiring-frame">#Hiring frame</a></li>
              <li><a href="/profile-picture-size">Profile picture sizes</a></li>
              <li><a href="/instagram-profile-picture-frame">Instagram frame</a></li>
              <li><a href="/remove-background-profile-picture">Remove background</a></li>
            </ul>
          </div>
          <div className="footer-group">
            <h3 className="footer-group-title">Photo Editor</h3>
            <ul className="footer-group-list">
              <li><a href="/photo-editor">Edit a photo in layers</a></li>
              <li><a href="/remove-object-from-photo">Remove an object</a></li>
              <li><a href="/enhance-photos">Enhance photos</a></li>
              <li><a href="/product-photos">Product photos</a></li>
            </ul>
          </div>
          <div className="footer-group">
            <h3 className="footer-group-title">Convert</h3>
            <ul className="footer-group-list">
              <li><a href="/convert">Convert anything</a></li>
              <li><a href="/png-to-jpg">PNG to JPG</a></li>
              <li><a href="/jpg-to-png">JPG to PNG</a></li>
              <li><a href="/png-to-webp">PNG to WebP</a></li>
              <li><a href="/webp-to-jpg">WebP to JPG</a></li>
              <li><a href="/webp-to-png">WebP to PNG</a></li>
              <li><a href="/svg-to-png">SVG to PNG</a></li>
              <li><a href="/image-to-favicon">Image to favicon</a></li>
              <li><a href="/compress-image">Compress image</a></li>
              <li><a href="/compress-pdf">Compress PDF</a></li>
              <li><a href="/json-to-csv">JSON to CSV</a></li>
            </ul>
          </div>
          <div className="footer-group">
            <h3 className="footer-group-title">Vector</h3>
            <ul className="footer-group-list">
              <li><a href="/image-to-vector">Image to vector</a></li>
              <li><a href="/png-to-svg">PNG to SVG</a></li>
              <li><a href="/jpg-to-svg">JPG to SVG</a></li>
            </ul>
          </div>
          <div className="footer-group">
            <h3 className="footer-group-title">GIF Maker</h3>
            <ul className="footer-group-list">
              <li><a href="/gif-maker">Make an animated GIF</a></li>
            </ul>
          </div>
          <div className="footer-group">
            <h3 className="footer-group-title">Studio</h3>
            <ul className="footer-group-list">
              <li><a href="/guides">Guides</a></li>
              <li><a href="/about">About</a></li>
              <li><a href="/pro">Pro</a></li>
            </ul>
          </div>
        </div>

        <div className="footer-bottom">
          <p className="footer-privacy">
            {ENABLE_AI_STUDIO
              ? 'Most tools run locally in your browser; files you upload to AI Studio are processed on our servers.'
              : 'The tools run in your browser, and your files stay on your device. The one exception is the Photo Editor’s AI fill and AI styles, which ask first.'}
          </p>
          <nav className="footer-legal" aria-label="Pro and legal">
            <a href="/pro">Pro</a>
            <a href="/terms">Terms</a>
            <a href="/privacy">Privacy</a>
            <a href="/refunds">Refunds</a>
            {TIP_URL && (
              <a href={TIP_URL} target="_blank" rel="noopener noreferrer">
                Tip jar ↗
              </a>
            )}
          </nav>
          <p className="footer-copy" suppressHydrationWarning>
            © {new Date().getFullYear()} Rynell Studio.{' '}
            <button type="button" className="footer-restore-pro" onClick={() => openPanel(isPro ? 'overview' : 'key')}>
              {isPro ? 'Pro active' : 'Restore Pro'}
            </button>
          </p>
        </div>
      </div>

      <style>{`
        .footer-restore-pro {
          margin-left: 0.35rem;
          padding: 0;
          border: 0;
          background: none;
          color: inherit;
          font: inherit;
          text-decoration: underline;
          cursor: pointer;
        }
        .footer-restore-pro:hover { color: var(--primary-orange); }
        .footer-legal { display: flex; flex-wrap: wrap; gap: 0.3rem 1.1rem; font-size: var(--text-meta); }
        .footer-legal a { color: var(--text-secondary); text-decoration: none; }
        .footer-legal a:hover { color: var(--primary-orange); }
        .global-footer {
          background-color: var(--bg-secondary);
          color: var(--text-primary);
          padding: 3rem 0 2.2rem;
          border-top: 3px solid var(--primary-orange);
        }
        .footer-top {
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-wrap: wrap;
          gap: 1.5rem;
          padding-bottom: 1.8rem;
          border-bottom: 1px solid var(--border-color);
        }
        .footer-brand-link {
          display: inline-flex;
          align-items: center;
          gap: 0.65rem;
          text-decoration: none;
          color: var(--text-primary);
        }
        .footer-logo { width: auto; height: 48px; margin-left: -4px; }
        .footer-logo.on-light, body.light-theme .footer-logo.on-dark { display: none; }
        body.light-theme .footer-logo.on-light { display: block; }
        .footer-nav {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 1.25rem;
        }
        .footer-nav a,
        .footer-contact-btn {
          color: var(--text-secondary);
          text-decoration: none;
          font-family: var(--font-body);
          font-size: 0.9rem;
          font-weight: 600;
          background: none;
          border: none;
          padding: 0;
          cursor: pointer;
          transition: color 0.15s ease;
        }
        .footer-nav a:hover,
        .footer-contact-btn:hover {
          color: var(--primary-orange);
        }
        .footer-ext {
          color: var(--primary-orange) !important;
        }
        .footer-tool-groups {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 1.5rem 2rem;
          padding: 1.6rem 0;
          border-bottom: 1px solid var(--border-color);
        }
        .footer-group-title {
          margin: 0 0 0.6rem;
          font-family: var(--font-heading);
          font-size: 1.05rem;
          letter-spacing: 1.5px;
          color: var(--primary-orange);
        }
        .footer-group-list {
          list-style: none;
          margin: 0;
          padding: 0;
          display: flex;
          flex-wrap: wrap;
          gap: 0.15rem 1rem;
        }
        .footer-group-list a {
          display: inline-block;
          padding-block: 0.1rem;
          color: var(--text-secondary);
          text-decoration: none;
          font-family: var(--font-body);
          font-size: var(--text-meta);
        }
        .footer-group-list a:hover {
          color: var(--primary-orange);
          text-decoration: underline;
        }
        @media (max-width: 760px) {
          .footer-tool-groups {
            grid-template-columns: 1fr;
          }
        }
        .footer-bottom {
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-wrap: wrap;
          gap: 0.8rem 1.5rem;
          padding-top: 1.4rem;
        }
        .footer-privacy {
          margin: 0;
          color: var(--text-secondary);
          font-family: var(--font-body);
          font-size: var(--text-meta);
          line-height: 1.5;
        }
        .footer-copy {
          margin: 0;
          color: var(--text-secondary);
          font-family: var(--font-body);
          font-size: var(--text-meta);
          white-space: nowrap;
        }
      `}</style>
    </footer>
  );
};

export default Footer;
