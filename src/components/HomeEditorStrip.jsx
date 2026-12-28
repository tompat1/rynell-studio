import large from '../assets/photo-editor-layers.webp';
import small from '../assets/photo-editor-layers-640.webp';

// Home page: the Photo Editor lives on its own page (its downloads and page headers are only for
// that page), so here is a picture of it and a link. The picture is made in the editor.
const HomeEditorStrip = () => (
  <section id="editor" className="home-editor bg-halftone" aria-labelledby="home-editor-heading">
    <div className="container">
      <div className="section-label">PHOTO EDITOR</div>
      <div className="home-editor-card">
        <div className="home-editor-copy">
          <h2 id="home-editor-heading" className="home-editor-title comic-text">PULL A PHOTO APART.</h2>
          <p>
            Open a photo and the editor finds the things in it and makes each one a layer. Move them, hide them, or put
            big type behind them. Add other images, crop for a post and save. It’s free, and all of that happens on
            your device.
          </p>
          <a className="home-editor-btn" href="/photo-editor">Open the Photo Editor</a>
        </div>
        <img
          src={small}
          srcSet={`${small} 640w, ${large} 1114w`}
          sizes="(max-width: 860px) 88vw, 520px"
          width={1114}
          height={954}
          alt="A photo of a van in the Photo Editor. The van is selected as its own layer, and the word LOUD stands behind it."
          loading="lazy"
          decoding="async"
        />
      </div>
    </div>

    <style>{`
      .home-editor {
        position: relative;
        padding: 5rem 0;
        background: var(--bg-primary);
        color: var(--text-primary);
        border-top: 2px solid var(--border-color);
        scroll-margin-top: 80px;
      }
      .home-editor > .container { position: relative; z-index: 1; } /* above the halftone dots */
      .home-editor .section-label { position: relative; top: auto; left: auto; display: inline-block; margin: 0 0 1.25rem; }
      .home-editor-card {
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(0, 520px);
        align-items: center;
        gap: 2.5rem;
        padding: 2.2rem 2.4rem;
        border: 3px solid var(--text-primary);
        background: var(--bg-card);
        box-shadow: 10px 10px 0 var(--primary-orange);
      }
      .home-editor-title {
        margin: 0 0 0.9rem;
        font-family: var(--font-heading);
        font-size: clamp(2.4rem, 4.6vw, 3.8rem);
        letter-spacing: 2px;
        line-height: 0.95;
        transform: skewX(-8deg);
      }
      .home-editor-card p { margin: 0 0 1.5rem; max-width: 52ch; color: var(--text-secondary); font: 1rem/1.6 var(--font-body); }
      .home-editor-card img { display: block; width: 100%; height: auto; border: 3px solid #000; box-shadow: 6px 6px 0 var(--secondary-blue, #0078FF); }
      .home-editor-btn {
        display: inline-flex;
        align-items: center;
        min-height: 46px;
        padding: 0.7rem 1.35rem;
        border: 2px solid #000;
        background: var(--primary-orange);
        color: #000;
        box-shadow: 4px 4px 0 var(--secondary-blue, #0078FF);
        font-family: var(--font-body);
        font-size: var(--text-action);
        font-weight: 700;
        text-decoration: none;
        transition: transform 0.15s ease, box-shadow 0.15s ease;
      }
      .home-editor-btn:hover { transform: translate(-2px, -2px); box-shadow: 6px 6px 0 var(--secondary-blue, #0078FF); }
      @media (max-width: 860px) {
        .home-editor { padding: 3.5rem 0; }
        .home-editor-card { grid-template-columns: 1fr; gap: 1.6rem; padding: 1.5rem; }
        .home-editor-card img { order: -1; }
      }
    `}</style>
  </section>
);

export default HomeEditorStrip;
