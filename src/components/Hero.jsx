import "react";
import heroImgDark from "../assets/hero_page_rynell_studio_clean.webp";
import heroImgLight from "../assets/hero_page_rynell_studio_clean_light.webp";
import heroImgDarkSmall from "../assets/hero_page_rynell_studio_clean-828.webp";
import heroImgLightSmall from "../assets/hero_page_rynell_studio_clean_light-828.webp";
import boltSvg from "../assets/lightning_bolt_sticker_vector.svg";
import { ENABLE_AI_STUDIO } from "../config/features";

/*
 * Alternative hero headlines for Thomas to choose from:
 * - MAKE IT LOUDER.
 * - TOOLS WITH A BOLT IN THEM.
 */

const Hero = () => {
  return (
    <section id="top" className="hero-section" style={{ position: 'relative' }}>
      <div className="section-label">RYNELL STUDIO</div>
      {/* Big and Bold Background Image */}
      <div className="hero-bg-container">
        <img
          src={heroImgDark}
          srcSet={`${heroImgDarkSmall} 828w, ${heroImgDark} 1672w`}
          sizes="100vw"
          alt="Rynell Studio Background"
          width={1672}
          height={941}
          decoding="async"
          className="hero-bg-img img-dark"
          fetchPriority="high"
          onError={(e) => {
            e.target.style.display = "none";
          }}
        />
        <img
          src={heroImgLight}
          srcSet={`${heroImgLightSmall} 828w, ${heroImgLight} 1672w`}
          sizes="100vw"
          alt="Rynell Studio Background Light"
          width={1672}
          height={941}
          decoding="async"
          className="hero-bg-img img-light"
          loading="lazy"
          onError={(e) => {
            e.target.style.display = "none";
          }}
        />
        {/* Mobile gradient overlay for text readability */}
        <div className="hero-bg-overlay"></div>
      </div>

      {/* Content Container overlaying the background */}
      <div className="hero-content">
        <div className="hero-text-container">
          <div className="hero-eyebrow">
            <img src={boltSvg} alt="" width={26} height={26} className="hero-bolt-icon" />
            <span>Rynell Studio</span>
          </div>
          <h1 className="hero-title">FREE CREATIVE TOOLS. LOUD BY DESIGN.</h1>

          <div className="hero-divider"></div>

          <p className="hero-description">
            {ENABLE_AI_STUDIO
              ? 'Make a profile picture that stands out, generate images, and convert or compress files. Most of it runs right in your browser, with no sign-up.'
              : 'Make a profile picture that stands out, convert or compress files, turn logos into vectors and build animated GIFs. Everything runs right in your browser, with no sign-up.'}
          </p>

          <div className="hero-cta-row">
            <a href="/#profile-pic" className="hero-cta-primary">
              Make a profile pic
            </a>
            <a href="/#convert" className="hero-cta-secondary">
              Convert a file
            </a>
          </div>
        </div>
      </div>

      <style>{`
        .hero-eyebrow {
          display: inline-flex;
          align-items: center;
          gap: 0.6rem;
          margin-bottom: 0.9rem;
          font-family: var(--font-body);
          font-size: 0.95rem;
          font-weight: 700;
          letter-spacing: 0.5px;
          color: var(--primary-orange);
        }

        .hero-cta-row {
          display: flex;
          align-items: center;
          gap: 1rem;
          flex-wrap: wrap;
          margin-top: 1.8rem;
        }

        .hero-cta-primary {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-height: 50px;
          padding: 0.8rem 1.6rem;
          border: 2px solid #000;
          background: var(--primary-orange);
          color: #000;
          font-family: var(--font-body);
          font-size: 0.98rem;
          font-weight: 700;
          text-decoration: none;
          box-shadow: 5px 5px 0 var(--secondary-blue);
          transition: transform 0.15s ease, box-shadow 0.15s ease;
        }

        .hero-cta-primary:hover {
          transform: translate(-2px, -2px);
          box-shadow: 7px 7px 0 var(--secondary-blue);
        }

        .hero-cta-secondary {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-height: 50px;
          padding: 0.8rem 1.6rem;
          border: 2px solid var(--text-primary);
          background: rgba(0, 0, 0, 0.35);
          color: var(--text-primary);
          font-family: var(--font-body);
          font-size: 0.98rem;
          font-weight: 700;
          text-decoration: none;
          box-shadow: 4px 4px 0 #000;
          transition: transform 0.15s ease, border-color 0.15s ease;
        }

        body.light-theme .hero-cta-secondary {
          background: rgba(255, 255, 255, 0.85);
        }

        .hero-cta-secondary:hover {
          transform: translate(-2px, -2px);
          border-color: var(--primary-orange);
          color: var(--primary-orange);
        }

        .hero-section {
          min-height: 100vh;
          background-color: var(--bg-primary);
          position: relative;
          overflow: hidden;
          display: flex;
          align-items: center;
          padding: 0 5%;
        }

        .hero-bg-container {
          position: absolute;
          top: 0;
          left: 0;
          width: 100%;
          height: 100%;
          z-index: 0;
          overflow: hidden;
        }

        .hero-bg-container::after {
          content: '';
          position: absolute;
          top: 0;
          left: 0;
          width: 60%;
          height: 100%;
          background: linear-gradient(
            105deg,
            transparent 30%,
            rgba(255, 255, 255, 0.04) 45%,
            rgba(255, 255, 255, 0.13) 50%,
            rgba(255, 255, 255, 0.04) 55%,
            transparent 70%
          );
          transform: translateX(-200%) skewX(-15deg);
          animation: hero-glint 6s ease-in-out infinite;
          pointer-events: none;
          z-index: 2;
        }

        /* transform, not left: moving "left" re-runs layout every frame (counted as layout shift).
           translateX % is of the glint's own width (60% of the hero): -200% = -120%, 266.67% = 160%. */
        @keyframes hero-glint {
          0%   { transform: translateX(-200%) skewX(-15deg); opacity: 0; }
          5%   { opacity: 1; }
          40%  { transform: translateX(266.67%) skewX(-15deg); opacity: 1; }
          45%  { opacity: 0; }
          100% { transform: translateX(266.67%) skewX(-15deg); opacity: 0; }
        }

        .hero-bg-img {
          width: 100%;
          height: 100%;
          object-fit: contain;
          object-position: right center;
        }

        .hero-bg-img.img-light {
          display: none;
        }

        body.light-theme .hero-bg-img.img-dark {
          display: none;
        }
        body.light-theme .hero-bg-img.img-light {
          display: block;
        }

        .hero-bg-overlay {
          display: none;
          position: absolute;
          top: 0;
          left: 0;
          width: 100%;
          height: 100%;
          background: linear-gradient(90deg, var(--bg-primary) 0%, transparent 100%);
        }

        .hero-content {
          display: flex;
          width: 100%;
          max-width: 1400px;
          margin: 0 auto;
          position: relative;
          z-index: 1;
          align-items: center;
        }

        .hero-text-container {
          max-width: 600px;
        }

        .hero-title {
          font-family: var(--font-heading);
          font-size: 6.5rem;
          color: var(--text-primary);
          text-shadow: 0 0 10px var(--bg-primary), 3px 3px 0 var(--border-color);
          margin-bottom: 0;
          line-height: 0.9;
        }

        .hero-subtitle {
          font-family: var(--font-body);
          font-size: 1.2rem;
          color: var(--primary-orange);
          letter-spacing: 8px;
          text-transform: uppercase;
          margin-top: 1rem;
          margin-bottom: 1.5rem;
          font-weight: 600;
          text-shadow: 1px 1px 0 var(--bg-primary);
        }

        .hero-divider {
          height: 1px;
          background: linear-gradient(90deg, var(--secondary-blue) 0%, transparent 100%);
          width: 80%;
          margin-bottom: 1.5rem;
        }

        .hero-description {
          font-family: var(--font-body);
          font-size: 1.2rem;
          line-height: 1.55;
          max-width: 30rem;
          color: var(--text-primary);
          letter-spacing: normal;
          text-transform: none;
          font-weight: 400;
          text-shadow: 1px 1px 0 var(--bg-primary);
        }

        .hero-bottom-lockup {
          display: flex;
          align-items: center;
          gap: 1rem;
          margin-top: 6rem;
        }

        .hero-bolt-icon {
          width: 20%;
          height: auto;
          filter: drop-shadow(4px 4px rgba(0, 0, 0, 0.1));
          flex-shrink: 0;
        }



        .hero-bottom-text {
          font-family: var(--font-body);
          font-size: 2rem;
          color: var(--text-secondary);
          letter-spacing: 2px;
          text-transform: uppercase;
          text-shadow: 1px 1px 0 var(--bg-primary);
          border-left: 4px solid var(--primary-orange);
          padding-left: 1.5rem;
          line-height: 1.2;
        }

        .hero-bottom-emphasis {
          font-weight: 900;
        }

        /* Responsive Viewports */
        @media (max-width: 1024px) {
          .hero-title {
            font-size: 5rem;
          }
          .hero-bottom-lockup {
            margin-top: 4rem;
          }
        }

        @media (max-width: 768px) {
          .hero-eyebrow {
          display: inline-flex;
          align-items: center;
          gap: 0.6rem;
          margin-bottom: 0.9rem;
          font-family: var(--font-body);
          font-size: 0.95rem;
          font-weight: 700;
          letter-spacing: 0.5px;
          color: var(--primary-orange);
        }

        .hero-cta-row {
          display: flex;
          align-items: center;
          gap: 1rem;
          flex-wrap: wrap;
          margin-top: 1.8rem;
        }

        .hero-cta-primary {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-height: 50px;
          padding: 0.8rem 1.6rem;
          border: 2px solid #000;
          background: var(--primary-orange);
          color: #000;
          font-family: var(--font-body);
          font-size: 0.98rem;
          font-weight: 700;
          text-decoration: none;
          box-shadow: 5px 5px 0 var(--secondary-blue);
          transition: transform 0.15s ease, box-shadow 0.15s ease;
        }

        .hero-cta-primary:hover {
          transform: translate(-2px, -2px);
          box-shadow: 7px 7px 0 var(--secondary-blue);
        }

        .hero-cta-secondary {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-height: 50px;
          padding: 0.8rem 1.6rem;
          border: 2px solid var(--text-primary);
          background: rgba(0, 0, 0, 0.35);
          color: var(--text-primary);
          font-family: var(--font-body);
          font-size: 0.98rem;
          font-weight: 700;
          text-decoration: none;
          box-shadow: 4px 4px 0 #000;
          transition: transform 0.15s ease, border-color 0.15s ease;
        }

        body.light-theme .hero-cta-secondary {
          background: rgba(255, 255, 255, 0.85);
        }

        .hero-cta-secondary:hover {
          transform: translate(-2px, -2px);
          border-color: var(--primary-orange);
          color: var(--primary-orange);
        }

        .hero-section {
            padding: 0 2rem;
          }
          .hero-bg-overlay {
            display: block;
            background: linear-gradient(180deg, transparent 0%, var(--bg-primary) 100%);
          }
          .hero-bg-img {
            object-position: top right;
            transform: scale(0.92);
            transform-origin: top right;
          }
          .hero-title {
            font-size: 4rem;
          }
          .hero-subtitle {
            font-size: 1rem;
            letter-spacing: 4px;
          }
          .hero-divider {
            width: 100%;
          }
          .hero-bottom-lockup {
            margin-top: 3rem;
          }
          .hero-bolt-icon {
            display: none;
          }
          .hero-bottom-text {
            font-size: 1.2rem;
            padding-left: 1rem;
          }
        }

        @media (max-width: 480px) {
          .hero-eyebrow {
          display: inline-flex;
          align-items: center;
          gap: 0.6rem;
          margin-bottom: 0.9rem;
          font-family: var(--font-body);
          font-size: 0.95rem;
          font-weight: 700;
          letter-spacing: 0.5px;
          color: var(--primary-orange);
        }

        .hero-cta-row {
          display: flex;
          align-items: center;
          gap: 1rem;
          flex-wrap: wrap;
          margin-top: 1.8rem;
        }

        .hero-cta-primary {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-height: 50px;
          padding: 0.8rem 1.6rem;
          border: 2px solid #000;
          background: var(--primary-orange);
          color: #000;
          font-family: var(--font-body);
          font-size: 0.98rem;
          font-weight: 700;
          text-decoration: none;
          box-shadow: 5px 5px 0 var(--secondary-blue);
          transition: transform 0.15s ease, box-shadow 0.15s ease;
        }

        .hero-cta-primary:hover {
          transform: translate(-2px, -2px);
          box-shadow: 7px 7px 0 var(--secondary-blue);
        }

        .hero-cta-secondary {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-height: 50px;
          padding: 0.8rem 1.6rem;
          border: 2px solid var(--text-primary);
          background: rgba(0, 0, 0, 0.35);
          color: var(--text-primary);
          font-family: var(--font-body);
          font-size: 0.98rem;
          font-weight: 700;
          text-decoration: none;
          box-shadow: 4px 4px 0 #000;
          transition: transform 0.15s ease, border-color 0.15s ease;
        }

        body.light-theme .hero-cta-secondary {
          background: rgba(255, 255, 255, 0.85);
        }

        .hero-cta-secondary:hover {
          transform: translate(-2px, -2px);
          border-color: var(--primary-orange);
          color: var(--primary-orange);
        }

        .hero-section {
           padding: 0 1.5rem;
                   margin-top: 5rem;




          }
            .hero-content {
                padding-top: 6rem;
            }
          .hero-bg-img {
            object-position: top right;
            transform: scale(1.5);
            transform-origin: top right;
          }
          .hero-title {
            font-size: 3rem;
            text-shadow: 0 0 10px var(--bg-primary), 2px 2px 0 var(--border-color);
          }
          .hero-subtitle {
            font-size: 0.9rem;
            letter-spacing: 2px;
          }
          .hero-description {
            font-size: 1.05rem;
          }
          .hero-bottom-lockup {
            margin-top: 2.5rem;
            flex-direction: column;
            align-items: flex-start;
            gap: 1rem;
          }
          .hero-bottom-text {
            font-size: 1rem;
            border-left: 3px solid var(--primary-orange);
            padding-left: 0.8rem;
          }
        }
      `}</style>
    </section>
  );
};

export default Hero;
