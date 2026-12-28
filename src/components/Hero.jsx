import { useEffect, useRef } from "react";
import heroImgDark from "../assets/hero_page_rynell_studio_clean.webp";
import heroImgLight from "../assets/hero_page_rynell_studio_clean_light.webp";
import heroImgDarkSmall from "../assets/hero_page_rynell_studio_clean-828.webp";
import heroImgLightSmall from "../assets/hero_page_rynell_studio_clean_light-828.webp";
import { ENABLE_AI_STUDIO } from "../config/features";

/*
 * Alternative hero headlines for Thomas to choose from:
 * - MAKE IT LOUDER.
 * - TOOLS WITH A BOLT IN THEM.
 */

const Hero = () => {
  const sectionRef = useRef(null);

  // The glint is a nonessential loop: pause it while the hero is off screen.
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || !('IntersectionObserver' in window)) return undefined;
    const io = new IntersectionObserver(([entry]) => {
      el.classList.toggle('hero-offscreen', !entry.isIntersecting);
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <section ref={sectionRef} id="top" className="hero-section" style={{ position: 'relative' }}>
      <div className="section-label">RYNELL STUDIO</div>
      {/* Big and Bold Background Image */}
      <div className="hero-bg-container">
        <img
          src={heroImgDark}
          srcSet={`${heroImgDarkSmall} 828w, ${heroImgDark} 1672w`}
          sizes="100vw"
          alt=""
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
          alt=""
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
          {/* The descriptive H1 for search engines and screen readers; the slogan stays the big visual line. */}
          <h1 className="hero-h1">Free profile picture, image and GIF tools</h1>
          <p className="hero-title" aria-hidden="true">
            <span className="hero-title-phrase">FREE CREATIVE TOOLS.</span>{" "}
            <span className="hero-title-phrase">LOUD BY DESIGN.</span>
          </p>

          <div className="hero-divider"></div>

          <p className="hero-description">
            {ENABLE_AI_STUDIO
              ? 'Make a profile picture that stands out, generate images, and convert or compress files. Most of it runs right in your browser, with no sign-up.'
              : 'Rynell Studio is a set of free creative tools that run in your browser. Frame a profile picture for LinkedIn and nine other apps, edit a photo in layers, convert images, PDFs and data, trace a logo into an SVG, or turn a set of images into a GIF. Your files stay on your device, unless you use AI fill or AI styles in the editor. No account, no watermark, no daily limit.'}
          </p>

          <div className="hero-cta-row">
            <a href="/#profile-pic" className="hero-cta hero-cta-primary">
              <span className="hero-cta-face">Make a profile pic</span>
            </a>
            <a href="/#convert" className="hero-cta hero-cta-secondary">
              <span className="hero-cta-face">Convert a file</span>
            </a>
          </div>
        </div>
      </div>

      <style>{`

        .hero-cta-row {
          display: flex;
          align-items: center;
          gap: 1rem;
          flex-wrap: wrap;
          margin-top: 1.8rem;
        }

        /* The two buttons need about 370px on one line in Inter but less in the fallback
           font, so on narrow phones they used to wrap only once Inter arrived, which moved
           the hero (layout shift). Up to 429px they always stack, whichever font is showing. */
        @media (max-width: 429px) {
          .hero-cta-row {
            flex-direction: column;
            align-items: flex-start;
          }
        }

        /* The link is a still hit area; its face carries the motion, so a hover near the
           edge never slides the button out from under the pointer. */
        .hero-cta {
          display: inline-flex;
          text-decoration: none;
          -webkit-tap-highlight-color: transparent;
        }

        .hero-cta-face {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-height: 50px;
          padding: 0.8rem 1.6rem;
          font-family: var(--font-body);
          font-size: var(--text-action);
          font-weight: 700;
          transition: transform 0.1s ease-out, box-shadow 0.1s ease-out;
        }

        .hero-cta-primary .hero-cta-face {
          border: 2px solid #000;
          background: var(--primary-orange);
          color: #000;
          box-shadow: 5px 5px 0 var(--secondary-blue);
        }

        .hero-cta-secondary .hero-cta-face {
          border: 2px solid var(--text-primary);
          background: rgba(0, 0, 0, 0.35);
          color: var(--text-primary);
          box-shadow: 4px 4px 0 #000;
        }

        body.light-theme .hero-cta-secondary .hero-cta-face {
          background: rgba(255, 255, 255, 0.85);
        }

        /* Lift toward the pointer, the shadow grows; press sinks into the shadow. */
        @media (hover: hover) {
          .hero-cta:hover .hero-cta-face {
            transform: translate(-2px, -2px);
            transition:
              transform 0.18s cubic-bezier(0.16, 1, 0.3, 1),
              box-shadow 0.18s cubic-bezier(0.16, 1, 0.3, 1),
              border-color 0.15s ease-out,
              color 0.15s ease-out;
          }
          .hero-cta-primary:hover .hero-cta-face { box-shadow: 7px 7px 0 var(--secondary-blue); }
          .hero-cta-secondary:hover .hero-cta-face {
            box-shadow: 6px 6px 0 #000;
            border-color: var(--primary-orange);
            color: var(--primary-orange);
          }
        }

        .hero-cta:active .hero-cta-face {
          transform: translate(3px, 3px);
          transition-duration: 0.06s;
        }
        .hero-cta-primary:active .hero-cta-face { box-shadow: 2px 2px 0 var(--secondary-blue); }
        .hero-cta-secondary:active .hero-cta-face { box-shadow: 1px 1px 0 #000; }

        .hero-cta:focus-visible { outline: none; }
        .hero-cta:focus-visible .hero-cta-face {
          outline: 3px solid var(--primary-orange);
          outline-offset: 4px;
        }
        .hero-cta-primary:focus-visible .hero-cta-face { outline-color: var(--text-primary); }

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
          animation: hero-glint 6s ease-in-out 0.35s infinite;
          pointer-events: none;
          z-index: 2;
        }

        /* transform, not left: moving "left" re-runs layout every frame (counted as layout shift).
           translateX % is of the glint's own width (60% of the hero): -200% = -120%, 266.67% = 160%. */
        .hero-strike-wait .hero-bg-container::after,
        .hero-offscreen .hero-bg-container::after {
          animation-play-state: paused;
        }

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

        /* Strike: when the art has loaded, it is cut in along the bolt's diagonal from the top
           right, overexposed like a lightning flash, settling to its real colour. Runs once per
           page load (classes on <html>, set by the script in index.html), only on the dark image
           shown at load. The text is never hidden. A sliver shows from the first frame. */
        .hero-strike-wait .hero-bg-img.img-dark {
          clip-path: polygon(96% 0, 100% 0, 100% 100%, 81% 100%);
        }

        .hero-strike-go .hero-bg-img.img-dark {
          animation:
            hero-strike-clip 0.42s cubic-bezier(0.2, 0.2, 0.5, 1) both,
            hero-strike-flash 0.7s cubic-bezier(0.16, 1, 0.3, 1) both;
          /* Even speed through the art (about 185 ms of visible sweep), soft landing past it.
             Browsers without linear() keep the cubic-bezier above. */
          animation-timing-function: linear(0, 0.6 60%, 0.9 82%, 1), cubic-bezier(0.16, 1, 0.3, 1);
        }

        @keyframes hero-strike-clip {
          from { clip-path: polygon(96% 0, 100% 0, 100% 100%, 81% 100%); }
          to { clip-path: polygon(0 0, 100% 0, 100% 100%, -15% 100%); }
        }

        @keyframes hero-strike-flash {
          0% { filter: brightness(2.4) saturate(1.5); }
          45% { filter: brightness(1.25) saturate(1.15); }
          100% { filter: none; }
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

        .hero-h1 {
          margin: 0 0 0.9rem;
          font-family: var(--font-heading);
          font-size: 1.35rem;
          font-weight: 400;
          line-height: 1.2;
          letter-spacing: 2px;
          color: var(--primary-orange);
          text-shadow: 1px 1px 0 var(--bg-primary);
        }

        .hero-title {
          margin-top: 0;
          font-family: var(--font-heading);
          font-size: 6rem;
          color: var(--text-primary);
          text-shadow: 0 0 10px var(--bg-primary), 3px 3px 0 var(--border-color);
          margin-bottom: 0;
          line-height: 0.9;
        }

        /* Each phrase wraps on its own, so a break never splits "LOUD BY / DESIGN." */
        .hero-title-phrase {
          display: block;
          text-wrap: balance;
        }

        .hero-divider {
          height: 1px;
          background: linear-gradient(90deg, var(--secondary-blue) 0%, transparent 100%);
          width: 80%;
          margin-bottom: 1.5rem;
          transform-origin: left center;
        }

        /* The divider draws with the slash and lands with it. */
        .hero-strike-wait .hero-divider { transform: scaleX(0); }
        .hero-strike-go .hero-divider {
          animation: hero-divider-draw 0.42s cubic-bezier(0.2, 0.2, 0.5, 1) both;
          animation-timing-function: linear(0, 0.6 60%, 0.9 82%, 1);
        }

        @keyframes hero-divider-draw {
          from { transform: scaleX(0); }
          to { transform: scaleX(1); }
        }

        /* Reduced motion: no slash, flash or sweep; the art fades up, buttons don't travel. */
        @media (prefers-reduced-motion: reduce) {
          .hero-strike-wait .hero-bg-img.img-dark { clip-path: none; opacity: 0.35; }
          .hero-strike-go .hero-bg-img.img-dark { animation: hero-fade 0.3s ease-out both; }
          .hero-strike-wait .hero-divider { transform: none; }
          .hero-strike-go .hero-divider { animation: none; }
          .hero-bg-container::after { animation: none; opacity: 0; }
          .hero-cta:hover .hero-cta-face,
          .hero-cta:active .hero-cta-face { transform: none; }
        }

        @keyframes hero-fade {
          from { opacity: 0.35; }
          to { opacity: 1; }
        }

        .hero-description {
          font-family: var(--font-body);
          font-size: var(--text-lead);
          line-height: 1.55;
          max-width: 30rem;
          color: var(--text-primary);
          letter-spacing: normal;
          text-transform: none;
          font-weight: 400;
          text-shadow: 1px 1px 0 var(--bg-primary);
        }

        /* Laptop widths: the copy runs over the art's white lettering, so a scrim holds the
           left side down (mobile has its own vertical overlay below). */
        @media (min-width: 769px) and (max-width: 1279px) {
          .hero-bg-overlay {
            display: block;
            background: linear-gradient(
              90deg,
              var(--bg-primary) 0%,
              color-mix(in srgb, var(--bg-primary) 82%, transparent) 38%,
              transparent 60%
            );
          }
        }

        /* Responsive Viewports */
        @media (max-width: 1024px) {
          .hero-title {
            font-size: 5rem;
          }
        }

        @media (max-width: 768px) {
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
          .hero-divider {
            width: 100%;
          }
        }

        @media (max-width: 480px) {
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
          .hero-description {
            font-size: 1.05rem;
          }
        }
      `}</style>
    </section>
  );
};

export default Hero;
