import { useState, useEffect } from 'react';
import boltSvg from '../assets/lightning_bolt_sticker_vector.svg';
import { useAudio } from '../contexts/AudioContext';
import { useAuth } from '../contexts/AuthContext';
import { useCms } from '../contexts/CmsContext';

// Images for Mobile Menu
import adImg from '../assets/campaigns/campaign_02.webp';
import aiLabImg from '../assets/services/service_ai.png';
import jsonLabImg from '../assets/journal/brutalist_typography.png';
import collImg from '../assets/collection/collection_02.webp';
import shopImg from '../assets/merch/hoodie_merch_blackout_07.webp';
import aboutImg from '../assets/studio_portrait.jpg';
import journalImg from '../assets/journal/neon_nights.png';

const Navbar = ({ cartCount, onCartClick, onSearchClick, onAccountClick, onContactClick, theme, setTheme }) => {
  const [isScrolled, setIsScrolled] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const { isMuted, toggleMute } = useAudio();
  const { user, isRegistered, isAdmin } = useAuth();
  const { content, openCms, isCmsAdmin, removeNavItem, isLiveEditMode } = useCms();

  const imageMap = {
    'AI LABS': aiLabImg,
    'PROFILE PIC': aboutImg,
    'CONVERTERS': boltSvg,
    'OPTIMIZER': boltSvg,
    'PDF PRESS': boltSvg,
    'GIF MAKER': aiLabImg,
    'JSON LAB': jsonLabImg,
    'COLLECTIONS': collImg,
    'SHOP': shopImg,
    'ADS': adImg,
    'ABOUT': aboutImg,
    'JOURNAL': journalImg
  };

  const navItems = (content?.navItems || [])
    .filter((item) => item.visible !== false)
    .map((item) => ({
      ...item,
      image: imageMap[item.name] || boltSvg
    }));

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
          <div 
            className="navbar-logo-wrapper" 
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          >
            <img src={boltSvg} alt="Bolt" className="nav-bolt-icon" />
            <div className="navbar-logo">
              RYNELL STUDIO
            </div>
          </div>

          {/* Desktop Links */}
          <div className={`navbar-links-desktop ${isLiveEditMode ? 'live-edit-active' : ''}`}>
            {navItems.map((item) => (
              <div key={item.id || item.name} className="nav-link-wrapper">
                <a href={item.link || `#${item.name.toLowerCase()}`} className="nav-link">
                  {item.name}
                </a>
                {isLiveEditMode && (
                  <button
                    type="button"
                    className="nav-inline-remove-btn"
                    title={`Remove "${item.name}" from top menu`}
                    aria-label={`Remove ${item.name}`}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      if (window.confirm(`Remove "${item.name}" from top navigation menu?`)) {
                        removeNavItem(item.id || item.name);
                      }
                    }}
                  >
                    ×
                  </button>
                )}
              </div>
            ))}

            {isLiveEditMode && (
              <button
                type="button"
                className="nav-inline-add-btn"
                title="Add new item to top menu"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  openCms('nav');
                }}
              >
                + ADD ITEM
              </button>
            )}
          </div>

          {/* Right Side: Icons, CTA & Mobile Toggle */}
          <div className="navbar-actions">
            
            <div className="nav-icons">
              <button 
                className="icon-btn mute-toggle-btn" 
                aria-label={isMuted ? "Unmute Voice" : "Mute Voice"}
                onClick={toggleMute}
              >
                {isMuted ? (
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
                    <line x1="23" y1="9" x2="17" y2="15"></line>
                    <line x1="17" y1="9" x2="23" y2="15"></line>
                  </svg>
                ) : (
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
                    <path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"></path>
                  </svg>
                )}
              </button>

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
              
              <button 
                className={`icon-btn account-icon-btn ${isRegistered ? 'active-user' : ''} ${isAdmin ? 'admin-user' : ''}`} 
                aria-label="Account" 
                onClick={onAccountClick}
                title={isAdmin ? "👑 Signed in as ROOT ADMIN (Unlimited Renders)" : (isRegistered ? `Signed in as ${user?.name || user?.email}` : "Sign In or Register")}
              >
                {isAdmin ? (
                  <span className="nav-admin-crown">👑</span>
                ) : (
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
                    <circle cx="12" cy="7" r="4"></circle>
                  </svg>
                )}
                {isRegistered && <span className={`nav-account-dot ${isAdmin ? 'admin' : ''}`} />}
              </button>

              {isCmsAdmin && (
                <button
                  className="icon-btn cms-header-btn"
                  onClick={() => openCms('nav')}
                  aria-label="Admin CMS"
                  title="👑 Open Admin CMS: Edit Top-Nav & Page Copy"
                >
                  <span className="cms-btn-icon">🛠️</span>
                </button>
              )}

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
            </div>

            <button onClick={onContactClick} className="cta-button">LET'S TALK</button>
            <button 
              className="mobile-menu-toggle" 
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
      <div className={`mobile-menu-overlay ${isMobileMenuOpen ? 'open' : ''}`}>
        <div className="mobile-menu-header">
          <div className="navbar-logo-wrapper">
            <img src={boltSvg} alt="Bolt" className="nav-bolt-icon" />
            <div className="navbar-logo">RYNELL STUDIO</div>
          </div>
          <button 
            className="mobile-menu-close" 
            onClick={() => setIsMobileMenuOpen(false)}
          >
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18"></line>
              <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
          </button>
        </div>
        
        <div className="mobile-menu-links">
          {navItems.map((item) => (
            <div key={item.id || item.name} className="mobile-nav-item-wrapper">
              <a 
                href={item.link || `#${item.name.toLowerCase()}`} 
                className="mobile-nav-link-wrapper"
                onClick={(e) => {
                  const target = document.querySelector(item.link || `#${item.name.toLowerCase()}`);
                  if (target) {
                    e.preventDefault();
                    const parsedOffset = parseFloat(getComputedStyle(target).scrollMarginTop);
                    const offset = Number.isFinite(parsedOffset) ? parsedOffset : 80;
                    const top = target.getBoundingClientRect().top + window.scrollY - offset;
                    window.scrollTo({ top, behavior: 'auto' });
                  }
                  setIsMobileMenuOpen(false);
                }}
              >
                <div className="mobile-nav-image-placeholder">
                  <img src={item.image} alt={item.name} />
                </div>
                <span className="mobile-nav-link-text">{item.name}</span>
              </a>
              {isLiveEditMode && (
                <button
                  type="button"
                  className="mobile-nav-remove-btn"
                  title={`Remove "${item.name}"`}
                  aria-label={`Remove ${item.name}`}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (window.confirm(`Remove "${item.name}" from top menu?`)) {
                      removeNavItem(item.id || item.name);
                    }
                  }}
                >
                  ✕ REMOVE
                </button>
              )}
            </div>
          ))}

          {isLiveEditMode && (
            <button 
              type="button"
              className="mobile-nav-add-btn"
              onClick={() => {
                setIsMobileMenuOpen(false);
                openCms('nav');
              }}
            >
              + ADD NEW MENU ITEM
            </button>
          )}

          <button onClick={() => { setIsMobileMenuOpen(false); onContactClick(); }} className="mobile-cta-button" style={{ border: 'none', cursor: 'pointer' }}>LET'S TALK</button>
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
              style={{ background: 'none', border: 'none', color: 'inherit', font: 'inherit', cursor: 'pointer', padding: 0 }}
            >
              CONTACT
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
          gap: 2rem;
          align-items: center;
        }

        .nav-link {
          font-family: var(--font-body);
          font-size: 0.8rem;
          color: rgba(255, 255, 255, 0.8);
          text-decoration: none;
          letter-spacing: 1.5px;
          font-weight: 500;
          transition: color 0.3s ease;
          position: relative;
        }

        .nav-link:hover {
          color: #0078FF;
        }

        .nav-link::after {
          content: '';
          position: absolute;
          bottom: -5px;
          left: 0;
          width: 0%;
          height: 2px;
          background-color: #0078FF;
          transition: width 0.3s ease;
        }

        .nav-link:hover::after {
          width: 100%;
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
          box-shadow: 0 0 6px #00FF66;
        }

        .nav-account-dot.admin {
          background: #ff3366;
          box-shadow: 0 0 8px #ff3366;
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
        }

        .icon-btn:hover {
          color: #0078FF;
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
          font-family: var(--font-body);
          font-size: 0.85rem;
          font-weight: 700;
          letter-spacing: 1.5px;
          padding: 0.8rem 1.8rem;
          border: none;
          cursor: pointer;
          transform: skewX(-10deg);
          transition: transform 0.2s ease, background-color 0.2s ease;
          box-shadow: 4px 4px 0 #000;
          text-decoration: none;
          display: inline-block;
          text-align: center;
        }

        .cta-button:hover {
          transform: skewX(-10deg) translateY(-2px);
          background-color: #ff5722;
        }

        .mobile-menu-toggle {
          display: none;
          background: transparent;
          border: none;
          color: #FFF;
          cursor: pointer;
          padding: 0;
        }

        /* Mobile Overlay Styles */
        .mobile-menu-overlay {
          position: fixed;
          top: 0;
          left: 0;
          width: 100vw;
          height: 100vh;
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
          padding: 1.5rem 5%;
          border-bottom: 1px solid rgba(255, 255, 255, 0.1);
          flex-shrink: 0;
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
          justify-content: center;
          gap: 1.5rem;
          padding: 2rem 5%;
          overflow-y: auto;
        }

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

        .mobile-cta-button {
          margin-top: 1rem;
          background-color: #0078FF;
          color: #FFF;
          font-family: var(--font-body);
          font-size: 1.2rem;
          font-weight: 700;
          letter-spacing: 2px;
          padding: 1rem 3rem;
          border: none;
          cursor: pointer;
          transform: skewX(-10deg);
          box-shadow: 4px 4px 0 #000;
          width: 100%;
          max-width: 400px;
          text-decoration: none;
          display: inline-block;
          text-align: center;
        }
        }

        /* Minified Mobile Footer */
        .mobile-menu-footer {
          padding: 1.5rem 5%;
          border-top: 1px solid rgba(255, 255, 255, 0.1);
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 1rem;
          background: rgba(0,0,0,0.2);
          flex-shrink: 0;
        }

        .mobile-footer-social {
          display: flex;
          gap: 2rem;
        }

        .mobile-footer-social a {
          color: #FFF;
          font-family: var(--font-heading);
          font-size: 1.2rem;
          text-decoration: none;
          transform: skewX(-10deg);
          transition: color 0.3s ease;
          letter-spacing: 1px;
        }

        .mobile-footer-social a:hover {
          color: var(--primary-orange);
        }

        .mobile-footer-copy {
          font-family: var(--font-body);
          font-size: 0.7rem;
          color: rgba(255,255,255,0.4);
          margin: 0;
          letter-spacing: 1px;
          text-align: center;
        }

        /* Responsive Breakpoints */
        @media (max-width: 1200px) {
          .navbar-links-desktop {
            gap: 1.2rem;
          }
          .nav-link {
            font-size: 0.75rem;
            letter-spacing: 1px;
          }
        }

        @media (max-width: 1024px) {
          .navbar-links-desktop {
            display: none; /* Hide standard links */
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
