// Home page: why the tools run in the browser. Static copy, pre-rendered.
const HomeWhyLocal = () => (
  <section id="why-local" className="home-why bg-halftone" aria-labelledby="why-local-heading">
    <div className="container home-why-inner">
      <div className="section-label">PRIVATE BY DESIGN</div>
      <div className="home-why-card">
        <h2 id="why-local-heading" className="home-why-title comic-text">Why the tools run in your browser</h2>
        <p>
          Many free online tools upload your files to a server. These don’t. The work happens on your own device, in the
          browser tab, and closing the tab clears it. That makes them quick, with no upload to wait for, and keeps private
          photos and documents private. Everything the tools need comes from us: the tool itself and, for some jobs, an AI model
          that then runs on your device. The Photo Editor’s models are big, so it asks before it downloads them.
        </p>
        <p>
          There is one exception: AI fill and AI styles, two Pro extras in the Photo Editor. Their model is too big for a
          browser, so they send the photo, or the part you are filling, to Cloudflare, which doesn’t keep it. They ask
          before the first time.
        </p>
      </div>
    </div>

    <style>{`
      .home-why {
        position: relative;
        padding: 5rem 0 2.5rem;
        background: var(--bg-primary);
        color: var(--text-primary);
        border-top: 2px solid var(--border-color);
      }
      .home-why-inner { position: relative; display: flex; flex-direction: column; }
      .home-why-inner > .section-label {
        position: relative;
        top: auto;
        left: auto;
        display: inline-block;
        align-self: flex-start;
        margin: 0 0 1.25rem;
      }
      .home-why-card {
        max-width: 760px;
        padding: 2rem 2.4rem;
        border: 3px solid var(--text-primary);
        background: var(--bg-card);
        box-shadow: 10px 10px 0 var(--secondary-blue, #0078FF);
      }
      .home-why-title {
        margin: 0 0 0.9rem;
        font-family: var(--font-heading);
        font-size: clamp(2rem, 3.6vw, 2.8rem);
        letter-spacing: 2px;
        line-height: 0.95;
        transform: skewX(-8deg);
      }
      .home-why-card p {
        margin: 0;
        max-width: 65ch;
        color: var(--text-secondary);
        font: 1rem/1.6 var(--font-body);
      }
      .home-why-card p + p { margin-top: 0.9rem; }
      @media (max-width: 640px) {
        .home-why { padding: 3.5rem 0 2rem; }
        .home-why-card { padding: 1.6rem; box-shadow: 6px 6px 0 var(--secondary-blue, #0078FF); }
      }
    `}</style>
  </section>
);

export default HomeWhyLocal;
