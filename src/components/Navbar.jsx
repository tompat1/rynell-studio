import { useState, useEffect } from 'react';
import boltSvg from '../assets/lightning_bolt_sticker_vector.svg';
import { useAuth } from '../contexts/AuthContext';
import { usePro } from '../pro/ProContext';
import { proPriceLabel } from '../config/site';
import { ENABLE_COMMERCE, ENABLE_AI_STUDIO } from '../config/features';
import aboutImg from '../assets/studio_portrait.jpg';
import { NavToolThumb } from './NavThumbs';

// Fixed navigation for studio.rynell.org (never mutates after load)
const FIXED_NAV_ITEMS = [
  // drawn: the item has its own picture in NavThumbs.jsx; the others show `image`.
  { id: 'profile-pic', name: 'Profile Pic', link: '/#profile-pic', image: aboutImg, drawn: true },
  ...(ENABLE_AI_STUDIO ? [{ id: 'ai-studio', name: 'AI Studio', link: '/#ai-studio', image: boltSvg }] : []),
  { id: 'photo-editor', name: 'Photo Editor', link: '/photo-editor', image: boltSvg, drawn: true },
  { id: 'convert', name: 'Convert', link: '/#convert', image: boltSvg, drawn: true },
  { id: 'vector', name: 'Vector', link: '/image-to-vector', image: boltSvg, drawn: true },
  { id: 'gif', name: 'GIF Maker', link: '/#gif', image: boltSvg, drawn: true },
  { id: 'made-by', name: 'About', link: '/about', image: aboutImg }
];

const Navbar = ({ cartCount, onCartClick, onSearchClick, onAccountClick, onContactClick, theme, setTheme }) => {
  const [isScrolled, setIsScrolled] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const { user, isRegistered } = useAuth();
  const { isPro, openPanel } = usePro();
  const proLabel = isPro ? 'Pro active' : `Pro · ${proPriceLabel()}`;
  const navItems = FIXED_NAV_ITEMS;

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 50);
    };

    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  return (
    <>
      <nav className={`global-navbar ${isScrolled ? 'scrolled' : ''}`}>
        <div className="navbar-container">
          
          {/* Logo */}
          <a
            href="/"
            className="navbar-logo-wrapper"
            aria-label="Rynell Studio home"
            onClick={(event) => {
              if (window.location.pathname !== '/') return;
              event.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          >
            <img src={boltSvg} alt="" width={38} height={47} className="nav-bolt-icon" />
            <div className="navbar-logo">
              RYNELL STUDIO
            </div>
          </a>

          {/* Desktop Links */}
          <div className="navbar-links-desktop">
            {navItems.map((item) => (
              <div key={item.id || item.name} className="nav-link-wrapper">
                <a href={item.link || `#${item.name.toLowerCase()}`} className="nav-link">
                  {item.name}
                </a>
              </div>
            ))}
          </div>

          {/* Right Side: Icons, CTA & Mobile Toggle */}
          <div className="navbar-actions">
            
            <div className="nav-icons">
              <button 
                className="icon-btn theme-toggle-btn" 
                aria-label="Toggle Theme"
                onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              >
                {theme === 'dark' ? (
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="5"></circle>
                    <line x1="12" y1="1" x2="12" y2="3"></line>
                    <line x1="12" y1="21" x2="12" y2="23"></line>
                    <line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line>
                    <line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line>
                    <line x1="1" y1="12" x2="3" y2="12"></line>
                    <line x1="21" y1="12" x2="23" y2="12"></line>
                    <line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line>
                    <line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line>
                  </svg>
                ) : (
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>
                  </svg>
                )}
              </button>

              <button className="icon-btn" aria-label="Search" onClick={onSearchClick}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="11" cy="11" r="8"></circle>
                  <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
                </svg>
              </button>
              
              {ENABLE_COMMERCE && (
                <button 
                  className={`icon-btn account-icon-btn ${isRegistered ? 'active-user' : ''}`} 
                  aria-label="Account" 
                  onClick={onAccountClick}
                  title={isRegistered ? `Signed in as ${user?.name || user?.email}` : "Sign In or Register"}
                >
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
                    <circle cx="12" cy="7" r="4"></circle>
                  </svg>
                  {isRegistered && <span className="nav-account-dot" />}
                </button>
              )}

              {ENABLE_COMMERCE && (
                <button className="icon-btn cart-icon-btn" aria-label="Cart" onClick={onCartClick}>
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="9" cy="21" r="1"></circle>
                    <circle cx="20" cy="21" r="1"></circle>
                    <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path>
                  </svg>
                  {cartCount > 0 && (
                    <span className="cart-badge">{cartCount}</span>
                  )}
                </button>
              )}
            </div>

            {/* Not Pro yet: the /pro page sells it. Pro active: the panel, to manage the key. */}
            {isPro
              ? <button type="button" onClick={() => openPanel()} className="cta-button" aria-haspopup="dialog">{proLabel}</button>
              : <a href="/pro" className="cta-button">{proLabel}</a>}
            <button 
              className="mobile-menu-toggle" 
              aria-label="Open menu"
              aria-expanded={isMobileMenuOpen}
              onClick={() => setIsMobileMenuOpen(true)}
            >
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="3" y1="12" x2="21" y2="12"></line>
                <line x1="3" y1="6" x2="21" y2="6"></line>
                <line x1="3" y1="18" x2="21" y2="18"></line>
              </svg>
            </button>
          </div>
        </div>
      </nav>

      {/* Mobile Menu Overlay */}
      <div className={`mobile-menu-overlay ${isMobileMenuOpen ? 'open' : ''}`} inert={!isMobileMenuOpen}>
        <div className="mobile-menu-header">
          <div className="navbar-logo-wrapper">
            <img src={boltSvg} alt="" width={38} height={47} className="nav-bolt-icon" />
            <div className="navbar-logo">RYNELL STUDIO</div>
          </div>
          <div className="mobile-menu-header-actions">
            {isPro
              ? <button type="button" onClick={() => { setIsMobileMenuOpen(false); openPanel(); }} className="mobile-cta-button" aria-haspopup="dialog">{proLabel}</button>
              : <a href="/pro" onClick={() => setIsMobileMenuOpen(false)} className="mobile-cta-button">{proLabel}</a>}
          <button 
            className="mobile-menu-close" 
            aria-label="Close menu"
            onClick={() => setIsMobileMenuOpen(false)}
          >
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18"></line>
              <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
          </button>
          </div>
        </div>
        
        <div className="mobile-menu-links">
          {navItems.map((item) => (
            <div key={item.id || item.name} className="mobile-nav-item-wrapper">
              <a 
                href={item.link || `#${item.name.toLowerCase()}`} 
                className="mobile-nav-link-wrapper"
                // Native anchor jump: scroll-margin-top handles the navbar offset, and the
                // hashchange mounts the home tools so the target lands in the right place.
                onClick={() => setIsMobileMenuOpen(false)}
              >
                <div className={`mobile-nav-image-placeholder ${item.drawn ? 'is-drawn' : ''}`}>
                  {item.drawn ? <NavToolThumb id={item.id} /> : <img src={item.image} alt="" width={681} height={1024} loading="lazy" decoding="async" />}
                </div>
                <span className="mobile-nav-link-text">{item.name}</span>
              </a>
            </div>
          ))}

        </div>

        {/* Minified Mobile Footer */}
        <div className="mobile-menu-footer">
          <div className="mobile-footer-social">
            <a href="https://rynell.org" target="_blank" rel="noopener noreferrer">RYNELL.ORG</a>
            <button
              type="button"
              onClick={() => {
                setIsMobileMenuOpen(false);
                onContactClick();
              }}
              style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
            >
              LET&apos;S TALK
            </button>
          </div>
          <p className="mobile-footer-copy">© {new Date().getFullYear()} RYNELL STUDIO. ALL RIGHTS RESERVED.</p>
        </div>
      </div>

      <style>{`
        .global-navbar {
          position: fixed;
          top: 0;
          left: 0;
          width: 100%;
          z-index: 1000;
          transition: all 0.4s ease;
          padding: 1.5rem 0;
          background-color: #0A1E3F;
          background-image: radial-gradient(rgba(255, 255, 255, 0.1) 1px, transparent 1px);
          background-size: 8px 8px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.05);
        }

        .global-navbar.scrolled {
          padding: 1rem 0;
          background-color: rgba(5, 16, 36, 0.95);
          backdrop-filter: blur(12px);
          -webkit-backdrop-filter: blur(12px);
          box-shadow: 0 4px 30px rgba(0, 0, 0, 0.5);
        }

        .navbar-container {
          display: flex;
          align-items: center;
          justify-content: space-between;
          max-width: 1600px;
          margin: 0 auto;
          padding: 0 5%;
        }

        .navbar-logo-wrapper {
          color: inherit;
          text-decoration: none;
          display: flex;
          align-items: center;
          gap: 12px;
          cursor: pointer;
        }

        .nav-bolt-icon {
          width: 38px;
          height: auto;
          filter: drop-shadow(2px 2px 0 var(--border-color));
        }

        .navbar-logo {
          font-family: var(--font-heading);
          font-size: 2.2rem;
          color: #FFF;
          letter-spacing: 2px;
          line-height: 1;
          transform: skewX(-10deg);
          text-shadow: 2px 2px 0 var(--border-color);
        }

        .navbar-links-desktop {
          display: flex;
          gap: 2.2rem;
          align-items: center;
        }

        /* Menu items in the logo's comic lettering: condensed, slanted, with a hard shadow. */
        .nav-link {
          display: inline-block;
          font-family: var(--font-heading);
          font-size: 1.5rem;
          line-height: 1;
          color: #FFF;
          text-decoration: none;
          letter-spacing: 1.5px;
          font-weight: 400;
          transform: skewX(-10deg);
          text-shadow: 2px 2px 0 var(--black);
          transition: color 0.2s ease, transform 0.2s ease, text-shadow 0.2s ease;
          position: relative;
        }

        .nav-link:hover,
        .nav-link:focus-visible {
          color: var(--primary-orange);
          transform: skewX(-10deg) translate(-1px, -2px);
          text-shadow: 3px 3px 0 var(--black);
        }

        .nav-link:focus-visible {
          outline: 2px solid var(--primary-orange);
          outline-offset: 6px;
        }

        .nav-link::after {
          content: '';
          position: absolute;
          bottom: -7px;
          left: 0;
          width: 0%;
          height: 3px;
          background-color: var(--primary-orange);
          box-shadow: 2px 2px 0 var(--black);
          transition: width 0.2s ease;
        }

        .nav-link:hover::after,
        .nav-link:focus-visible::after {
          width: 100%;
        }

        @media (prefers-reduced-motion: reduce) {
          .nav-link, .nav-link::after { transition: none; }
        }

        .navbar-links-desktop.live-edit-active {
          gap: 1.2rem;
          padding: 4px 10px;
          border: 1px dashed rgba(255, 106, 0, 0.5);
          background: rgba(255, 106, 0, 0.08);
          border-radius: 4px;
        }

        .nav-link-wrapper {
          position: relative;
          display: inline-flex;
          align-items: center;
        }

        .nav-inline-remove-btn {
          position: absolute;
          top: -8px;
          right: -10px;
          width: 16px;
          height: 16px;
          border-radius: 50%;
          background: #ef4444;
          color: #ffffff;
          border: 1px solid #000;
          font-size: 11px;
          font-weight: 900;
          line-height: 1;
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          box-shadow: 1px 1px 0 rgba(0, 0, 0, 0.6);
          transition: transform 0.15s ease, background 0.15s ease;
          z-index: 10;
        }

        .nav-inline-remove-btn:hover {
          transform: scale(1.25);
          background: #b91c1c;
        }

        .nav-inline-add-btn {
          font-family: var(--font-heading);
          font-size: 0.72rem;
          letter-spacing: 1px;
          font-weight: 700;
          background: var(--primary-orange);
          border: 1px solid #000;
          color: #000;
          padding: 3px 8px;
          cursor: pointer;
          box-shadow: 2px 2px 0 #000;
          transition: all 0.2s ease;
          white-space: nowrap;
        }

        .nav-inline-add-btn:hover {
          background: #fff;
          color: #000;
          transform: translateY(-1px);
        }

        .navbar-actions {
          display: flex;
          align-items: center;
          gap: 2rem;
        }

        .nav-icons {
          display: flex;
          align-items: center;
          gap: 1.5rem;
        }

        .account-icon-btn {
          position: relative;
        }

        .nav-account-dot {
          position: absolute;
          top: 6px;
          right: 6px;
          width: 7px;
          height: 7px;
          border-radius: 50%;
          background: #00FF66;
        }

        .nav-account-dot.admin {
          background: #ff3366;
        }

        .nav-admin-crown {
          font-size: 1.25rem;
          line-height: 1;
          filter: drop-shadow(0 0 6px rgba(255, 51, 102, 0.6));
        }

        .icon-btn {
          background: transparent;
          border: none;
          color: rgba(255, 255, 255, 0.8);
          cursor: pointer;
          transition: color 0.3s ease, transform 0.3s ease;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 0;
          position: relative;
        }

        /* 44px touch target around the 22px icon; the 24px gap between icons keeps them apart. */
        .icon-btn::before {
          content: '';
          position: absolute;
          inset: -11px;
        }

        .icon-btn svg {
          transition: transform 0.2s cubic-bezier(0.16, 1, 0.3, 1);
        }

        .icon-btn:hover {
          color: #0078FF;
        }

        .icon-btn:hover svg {
          transform: translateY(-2px);
        }

        .cart-icon-btn {
          position: relative;
        }

        .cart-badge {
          position: absolute;
          top: -8px;
          right: -10px;
          background: var(--primary-orange);
          color: #FFF;
          font-family: var(--font-body);
          font-size: 0.65rem;
          font-weight: bold;
          min-width: 18px;
          height: 18px;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 0 4px;
        }

        .cta-button {
          background-color: var(--primary-orange);
          color: #FFF;
          font-family: var(--font-heading);
          font-size: 1.5rem;
          font-weight: 400;
          line-height: 1;
          letter-spacing: 1.5px;
          /* Comic lettering: a 1px black outline under the drop shadow keeps white readable on brand orange. */
          text-shadow: -1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000, 2px 2px 0 #000;
          padding: 0.6rem 1.5rem 0.55rem;
          border: none;
          cursor: pointer;
          transform: skewX(-10deg);
          transition: transform 0.2s ease, background-color 0.2s ease;
          box-shadow: 4px 4px 0 #000;
          text-decoration: none;
          display: inline-block;
          text-align: center;
        }

        .cta-button:hover,
        .cta-button:focus-visible {
          transform: skewX(-10deg) translateY(-2px);
          background-color: #ff5722;
          box-shadow: 5px 5px 0 #000;
        }

        .mobile-menu-toggle {
          display: none;
          background: transparent;
          border: none;
          color: #FFF;
          cursor: pointer;
          padding: 0;
          position: relative;
        }

        .mobile-menu-toggle::before {
          content: '';
          position: absolute;
          inset: -8px;
        }

        /* Mobile Overlay Styles */
        .mobile-menu-overlay {
          position: fixed;
          top: 0;
          left: 0;
          width: 100vw;
          height: 100vh;
          height: 100dvh; /* the visible height on phones, with the browser bars */
          background-color: #051024;
          z-index: 2000;
          display: flex;
          flex-direction: column;
          transform: translateY(-100%);
          transition: transform 0.4s cubic-bezier(0.19, 1, 0.22, 1);
        }

        .mobile-menu-overlay.open {
          transform: translateY(0);
        }

        .mobile-menu-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 1rem;
          padding: 0.75rem 5%;
          border-bottom: 1px solid rgba(255, 255, 255, 0.1);
          flex-shrink: 0;
        }

        .mobile-menu-header-actions {
          display: flex;
          align-items: center;
          gap: 1.25rem;
        }

        .mobile-menu-close {
          background: transparent;
          border: none;
          color: #FFF;
          cursor: pointer;
          padding: 0;
        }

        .mobile-menu-links {
          flex: 1;
          display: flex;
          flex-direction: column;
          align-items: center;
          /* Centred only while everything fits: auto margins (not justify-content: center), so on a
             short screen the list starts at the top and scrolls instead of cutting off Profile Pic. */
          justify-content: flex-start;
          gap: 1.5rem;
          padding: 2rem 5%;
          overflow-y: auto;
          min-height: 0;
        }
        .mobile-menu-links > :first-child { margin-top: auto; }
        .mobile-menu-links > :last-child { margin-bottom: auto; }

        .mobile-nav-link-wrapper {
          display: flex;
          align-items: center;
          gap: 1.5rem;
          width: 100%;
          max-width: 400px;
          text-decoration: none;
          border-bottom: 1px solid rgba(255, 255, 255, 0.1);
          padding-bottom: 1rem;
        }

        .mobile-nav-image-placeholder {
          width: 80px;
          height: 50px;
          background: var(--bg-secondary);
          border: 1px solid var(--border-color);
          overflow: hidden;
          flex-shrink: 0;
          transform: skewX(-5deg);
        }

        .mobile-nav-image-placeholder svg { display: block; width: 100%; height: 100%; }
        .mobile-nav-image-placeholder.is-drawn { border-color: #000; box-shadow: 3px 3px 0 #000; }
        .mobile-nav-link-wrapper:hover .mobile-nav-image-placeholder.is-drawn { box-shadow: 3px 3px 0 var(--primary-orange); }
        .mobile-nav-image-placeholder img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          filter: grayscale(100%);
          transition: filter 0.3s ease;
        }

        .mobile-nav-link-text {
          font-family: var(--font-heading);
          font-size: 2.2rem;
          color: #FFF;
          letter-spacing: 2px;
          transform: skewX(-10deg);
          transition: color 0.3s ease;
        }

        .mobile-nav-link-wrapper:hover .mobile-nav-link-text {
          color: var(--primary-orange);
        }

        .mobile-nav-link-wrapper:hover .mobile-nav-image-placeholder img {
          filter: grayscale(0%);
        }

        .mobile-nav-item-wrapper {
          display: flex;
          align-items: center;
          justify-content: space-between;
          width: 100%;
          gap: 0.75rem;
        }

        .mobile-nav-remove-btn {
          font-family: var(--font-heading);
          font-size: 0.8rem;
          letter-spacing: 1px;
          font-weight: 700;
          background: #ef4444;
          color: #ffffff;
          border: 1px solid #000;
          padding: 6px 12px;
          cursor: pointer;
          box-shadow: 2px 2px 0 #000;
          white-space: nowrap;
          transform: skewX(-5deg);
        }

        .mobile-nav-remove-btn:hover {
          background: #dc2626;
        }

        .mobile-nav-add-btn {
          font-family: var(--font-heading);
          font-size: 1.1rem;
          letter-spacing: 2px;
          font-weight: 700;
          background: var(--primary-orange);
          color: #000;
          border: 2px solid #000;
          padding: 0.85rem 1.5rem;
          margin: 1rem 0;
          cursor: pointer;
          box-shadow: 4px 4px 0 #000;
          transform: skewX(-10deg);
          width: 100%;
          max-width: 400px;
          text-align: center;
        }

        /* Sits in the menu header, next to the close button */
        .mobile-cta-button {
          background-color: #0078FF;
          color: #FFF;
          font-family: var(--font-body);
          font-size: 0.95rem;
          font-weight: 700;
          letter-spacing: 1.5px;
          line-height: 1.2;
          padding: 0.6rem 1.2rem;
          border: none;
          cursor: pointer;
          transform: skewX(-10deg);
          box-shadow: 3px 3px 0 #000;
          text-decoration: none;
          white-space: nowrap;
          display: inline-block;
          text-align: center;
        }

        /* Minified Mobile Footer */
        /* Pop-art strip: brand orange with black halftone dots that fade out to the left. */
        .mobile-menu-footer {
          position: relative;
          isolation: isolate;
          padding: 0.85rem 5%;
          border-top: 3px solid #000;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 0.6rem;
          background: var(--primary-orange);
          flex-shrink: 0;
          overflow: hidden;
        }
        .mobile-menu-footer::before {
          content: '';
          position: absolute;
          inset: 0;
          z-index: -1;
          background-image:
            radial-gradient(circle, rgba(0, 0, 0, 0.3) 32%, transparent 34%),
            radial-gradient(circle, rgba(0, 0, 0, 0.3) 32%, transparent 34%);
          background-size: 9px 9px, 9px 9px;
          background-position: 0 0, 4.5px 4.5px;
          -webkit-mask-image: linear-gradient(105deg, transparent 8%, #000 70%);
          mask-image: linear-gradient(105deg, transparent 8%, #000 70%);
        }

        .mobile-footer-social {
          display: flex;
          flex-wrap: wrap;
          justify-content: center;
          align-items: center;
          align-self: stretch;
          gap: 0.5rem 2rem;
          padding: 0 0.5rem; /* room for the slanted letters */
        }

        /* Comic lettering: white fill, black outline painted under it, hard drop shadow */
        .mobile-footer-social a,
        .mobile-footer-social button {
          color: #FFF;
          font-family: var(--font-heading);
          font-size: 1.4rem;
          font-weight: 400;
          line-height: 1.25;
          letter-spacing: 1.5px;
          text-decoration: none;
          -webkit-text-stroke: 5px #000;
          paint-order: stroke fill;
          text-shadow: 3px 3px 0 #000;
          transform: skewX(-10deg);
          transition: color 0.2s ease, transform 0.2s cubic-bezier(0.22, 1, 0.36, 1), text-shadow 0.2s ease;
        }

        .mobile-footer-social a:hover,
        .mobile-footer-social button:hover,
        .mobile-footer-social a:focus-visible,
        .mobile-footer-social button:focus-visible {
          color: var(--yellow);
          transform: skewX(-10deg) translate(-1px, -2px);
          text-shadow: 4px 5px 0 #000;
        }

        .mobile-footer-social a:focus-visible,
        .mobile-footer-social button:focus-visible {
          outline: 3px solid #000;
          outline-offset: 4px;
        }

        /* Caption box, like a comic panel's narration strip */
        .mobile-footer-copy {
          font-family: var(--font-body);
          font-size: 0.72rem;
          font-weight: 700;
          letter-spacing: .06em;
          line-height: 1.4;
          text-align: center;
          text-wrap: balance;
          color: #FFF; /* white on black: 21:1 */
          background: #000;
          padding: .35rem .75rem;
          margin: 0;
          max-width: 100%;
          transform: rotate(-1.5deg);
          box-shadow: 3px 3px 0 #FFF;
        }

        /* Responsive Breakpoints */
        .navbar-links-desktop {
          flex-wrap: nowrap;
        }
        .nav-link, .cta-button, .navbar-logo {
          white-space: nowrap;
        }
        .navbar-actions {
          flex-shrink: 0;
        }
        @media (max-width: 1340px) {
          .navbar-links-desktop {
            gap: 1.4rem;
          }
          .nav-link {
            font-size: 1.3rem;
            letter-spacing: 1px;
          }
          .cta-button {
            padding: 0.5rem 1.1rem 0.45rem;
            font-size: 1.3rem;
          }
        }

        /* Small laptops and tablets on their side: six items beside the logo and the Pro button. */
        @media (max-width: 1150px) {
          .navbar-links-desktop { gap: 0.95rem; }
          .nav-link { font-size: 1.18rem; letter-spacing: 0.6px; }
          .navbar-actions { gap: 1.2rem; }
          .nav-icons { gap: 1.4rem; }
        }

        @media (max-width: 1023px) {
          .navbar-links-desktop {
            display: none; /* Hide standard links below 1024px */
          }
          .cta-button {
            display: none; /* Hide standard CTA */
          }
          .mobile-menu-toggle {
            display: flex; /* Show hamburger */
          }
          .mobile-nav-image-placeholder img {
            filter: grayscale(0%);
          }
          .mobile-nav-link-text {
            color: var(--primary-orange);
          }
        }

        @media (max-width: 768px) {
          .navbar-logo {
            display: none;
          }
          .global-navbar {
            padding: 1rem 0;
          }
          .global-navbar.scrolled {
            padding: 0.75rem 0;
          }
          .mobile-nav-link-text {
            font-size: 1.8rem;
          }
        }
      `}</style>
    </>
  );
};

export default Navbar;
