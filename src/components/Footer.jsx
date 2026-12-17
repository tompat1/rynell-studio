import { useCms } from '../contexts/CmsContext';

const Footer = () => {
  const { t, openCms, isCmsAdmin } = useCms();

  return (
    <footer className="global-footer">
      <div className="footer-container">
        
        {/* Left Side: Brand & Tagline */}
        <div className="footer-brand">
          <h2 className="footer-logo">{t('footer.logoText', 'RYNELL STUDIO')}</h2>
          <p className="footer-tagline">
            {t('footer.taglinePrefix', 'Bold identity, campaign visuals and AI-powered assets —')}<br />
            built with <span style={{ color: 'var(--primary-orange)', fontWeight: 'bold' }}>{t('footer.taglineEmphasis', 'human taste.')}</span>
          </p>
        </div>

        {/* Center: Quick Links */}
        <div className="footer-links-grid">
          <div className="footer-column">
            <h4>{t('footer.exploreTitle', 'EXPLORE')}</h4>
            <a href="#services">Services</a>
            <a href="#studio-lab">Studio Lab</a>
            <a href="#converter-tools">Converters</a>
            <a href="#image-compressor">Compressor</a>
            <a href="#pdf-compressor">PDF Press</a>
            <a href="#collections">Collections</a>
          </div>
          <div className="footer-column">
            <h4>{t('footer.connectTitle', 'CONNECT')}</h4>
            <a href="#shop">Shop</a>
            <a href="#about">About</a>
            <a href="#ads">Ads</a>
            <a href="#journal">Journal</a>
          </div>
        </div>

        {/* Right Side: Social & Contact */}
        <div className="footer-social">
          <h4>{t('footer.sayHelloTitle', 'SAY HELLO')}</h4>
          <a href={`mailto:${t('footer.contactEmail', 'hello@rynell.org')}`} onClick={(e) => {
            e.preventDefault();
            document.querySelector('.cta-button')?.click();
          }} className="contact-email">{t('footer.contactEmail', 'hello@rynell.org')}</a>
          <div className="social-icons">
            <a href="https://rynell.org" target="_blank" rel="noopener noreferrer" className="contact-email">
              rynell.org ↗
            </a>
          </div>
        </div>

      </div>

      <div className="footer-bottom">
        <p>{t('footer.copyright', `© ${new Date().getFullYear()} Rynell Studio. All rights reserved.`)}</p>
        <div className="footer-legal">
          <a href="#privacy">{t('footer.privacyText', 'Privacy Policy')}</a>
          <a href="#terms">{t('footer.termsText', 'Terms of Service')}</a>
          <button 
            type="button" 
            onClick={() => openCms('nav')}
            style={{
              background: 'none',
              border: 'none',
              color: isCmsAdmin ? '#fbbf24' : 'rgba(255, 255, 255, 0.4)',
              cursor: 'pointer',
              fontFamily: 'var(--font-heading)',
              fontSize: '0.85rem',
              letterSpacing: '1px',
              padding: 0
            }}
          >
            {isCmsAdmin ? '👑 ADMIN CMS' : 'ADMIN LOGIN'}
          </button>
        </div>
      </div>

      <style>{`
        .global-footer {
          background-color: #020813;
          border-top: 4px solid #0078FF;
          padding: 6rem 5% 2rem 5%;
          color: #FFF;
          font-family: var(--font-body);
        }

        .footer-container {
          max-width: 1400px;
          margin: 0 auto;
          display: grid;
          grid-template-columns: 2fr 2fr 1fr;
          gap: 4rem;
          margin-bottom: 4rem;
        }

        .footer-brand {
          display: flex;
          flex-direction: column;
          gap: 1.5rem;
        }

        .footer-logo {
          font-family: var(--font-heading);
          font-size: 4rem;
          margin: 0;
          color: #FFF;
          line-height: 0.8;
          text-shadow: 3px 3px 0 #000;
          transform: skewX(-10deg);
        }

        .footer-tagline {
          color: rgba(255, 255, 255, 0.7);
          font-size: 1.1rem;
          line-height: 1.6;
          max-width: 400px;
        }

        .footer-links-grid {
          display: flex;
          gap: 4rem;
        }

        .footer-column {
          display: flex;
          flex-direction: column;
          gap: 1rem;
        }

        .footer-column h4, .footer-social h4 {
          font-family: var(--font-heading);
          font-size: 1.5rem;
          margin: 0 0 0.5rem 0;
          color: #0078FF;
          letter-spacing: 2px;
        }

        .footer-column a {
          color: rgba(255, 255, 255, 0.7);
          text-decoration: none;
          font-size: 0.95rem;
          transition: color 0.3s ease, transform 0.3s ease;
          display: inline-block;
        }

        .footer-column a:hover {
          color: var(--primary-orange);
          transform: translateX(5px);
        }

        .footer-social {
          display: flex;
          flex-direction: column;
          gap: 1rem;
        }

        .contact-email {
          color: #FFF;
          text-decoration: none;
          font-size: 1rem;
          font-weight: 500;
          transition: color 0.3s ease;
        }

        .contact-email:hover {
          color: var(--primary-orange);
        }

        .social-icons {
          display: flex;
          gap: 1.5rem;
          margin-top: 1rem;
        }

        .social-icon {
          color: rgba(255, 255, 255, 0.7);
          transition: color 0.3s ease, transform 0.3s ease;
        }

        .social-icon:hover {
          color: #0078FF;
          transform: translateY(-3px);
        }

        .footer-bottom {
          max-width: 1400px;
          margin: 0 auto;
          padding-top: 2rem;
          border-top: 1px solid rgba(255, 255, 255, 0.1);
          display: flex;
          justify-content: space-between;
          align-items: center;
          font-size: 0.85rem;
          color: rgba(255, 255, 255, 0.5);
        }

        .footer-legal {
          display: flex;
          gap: 2rem;
        }

        .footer-legal a {
          color: rgba(255, 255, 255, 0.5);
          text-decoration: none;
          transition: color 0.3s ease;
        }

        .footer-legal a:hover {
          color: #FFF;
        }

        /* Responsive */
        @media (max-width: 1024px) {
          .footer-container {
            grid-template-columns: 1fr 1fr;
          }
        }

        @media (max-width: 768px) {
          .global-footer {
            padding: 4rem 2rem 2rem 2rem;
          }
          .footer-container {
            grid-template-columns: 1fr;
            gap: 3rem;
          }
          .footer-links-grid {
            gap: 3rem;
          }
          .footer-bottom {
            flex-direction: column;
            gap: 1rem;
            text-align: center;
          }
        }
      `}</style>
    </footer>
  );
};

export default Footer;
