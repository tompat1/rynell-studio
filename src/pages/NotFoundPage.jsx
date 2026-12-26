import { useEffect, useRef, useState } from 'react';
import boltSvg from '../assets/lightning_bolt_sticker_vector.svg';
import { createInkWall } from '../utils/inkWall';
import './not-found.css';

// The six most-used tool pages.
const LINKS = [
  ['/profile-picture-maker', 'Profile picture maker', 'Frames and badges for 10 apps', 'ph-user-focus'],
  ['/linkedin-profile-picture-frame', 'LinkedIn frame', 'Your own words and colours', 'ph-linkedin-logo'],
  ['/convert', 'Convert', 'Images, PDFs and data', 'ph-swap'],
  ['/compress-pdf', 'Compress a PDF', 'Small enough to email', 'ph-file-pdf'],
  ['/png-to-svg', 'PNG to SVG', 'Trace a logo into an SVG', 'ph-bezier-curve'],
  ['/gif-maker', 'GIF maker', 'Turn images into a GIF', 'ph-gif']
];

const SHOUTS = ['Zap!', 'Krak!', 'Pow!', 'Bzzt!', 'Ka-boom!'];

// When the bolt lands in the opening animation (nf-strike in not-found.css).
const IMPACT_MS = 260;

// Hand-cut 4 with an open triangle, leaning like the logo's lettering.
const FOUR = 'M182 4 L298 -6 L262 226 L312 222 L300 306 L250 309 L237 398 L128 404 L142 315 L-6 322 L6 238 Z M156 232 L174 116 L96 236 Z';

// Spiky star. The lengths are fixed (not random), so the server and the browser draw the same one.
const SPIKES = [1, 0.78, 0.94, 0.72, 1.04, 0.8, 0.9, 0.74, 1.06, 0.82, 0.96, 0.7, 1.02, 0.84, 0.88, 0.76, 1.05, 0.79, 0.93];
const star = (rx, ry, inner, turn, shift = 0) => SPIKES.map((_, i) => {
  const length = SPIKES[(i + shift) % SPIKES.length];
  const at = (index, k) => {
    const a = ((index + turn) / SPIKES.length) * Math.PI * 2;
    return `${(500 + Math.cos(a) * rx * k).toFixed(1)} ${(270 + Math.sin(a) * ry * k).toFixed(1)}`;
  };
  return `${i ? 'L' : 'M'}${at(i, length)} L${at(i + 0.5, inner)}`;
}).join(' ') + ' Z';

const STAR_BACK = star(570, 300, 0.68, 0.35, 5);
const STAR_MID = star(520, 278, 0.7, 0);
const STAR_FRONT = star(440, 232, 0.74, 0.6, 9);

// One tile of halftone: the dots grow toward the bottom of the letter.
const DOT_ROWS = Array.from({ length: 30 }, (_, i) => ({ y: i * 14, x: i % 2 ? 7 : 0, r: Number((0.8 + i * 0.17).toFixed(2)) }));

const Four = ({ side }) => (
  <svg className={`nf-four nf-four-${side}`} viewBox="-34 -34 394 484" aria-hidden="true">
    <g strokeLinejoin="round">
      <path d={FOUR} transform="translate(16 20)" fill="#fff" stroke="#fff" strokeWidth="40" />
      <path d={FOUR} fill="#fff" stroke="#fff" strokeWidth="40" />
      <path d={FOUR} transform="translate(16 20)" fill="#000" stroke="#000" strokeWidth="20" />
      <path d={FOUR} transform="translate(8 10)" fill="#000" stroke="#000" strokeWidth="20" />
      <path d={FOUR} transform="translate(15 19)" fill="#0A6CFF" fillRule="evenodd" />
      <path d={FOUR} fill="#fff" fillRule="evenodd" stroke="#000" strokeWidth="12" />
      <path d={FOUR} fill="url(#nf-dots)" fillRule="evenodd" />
    </g>
  </svg>
);

const NotFoundPage = ({ onSearchClick }) => {
  const [hits, setHits] = useState(0);
  const sectionRef = useRef(null);
  const canvasRef = useRef(null);
  const copyRef = useRef(null);
  const stageRef = useRef(null);
  const boltRef = useRef(null);
  const wallRef = useRef(null);

  const splash = () => {
    const box = boltRef.current?.getBoundingClientRect();
    if (box) wallRef.current?.splash(box.left + box.width / 2, box.top + box.height / 2);
  };

  useEffect(() => {
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    const wall = createInkWall(canvasRef.current, {
      keepClear: () => [copyRef.current.getBoundingClientRect()],
      still: () => calm.matches
    });
    wallRef.current = wall;

    // The bolt starts falling as soon as the HTML is painted, before this code runs:
    // throw the first ink when it lands, or right away if it already has.
    const fallen = boltRef.current.getAnimations?.()[0]?.currentTime;
    const timer = window.setTimeout(splash, Math.max(0, IMPACT_MS - (fallen ?? IMPACT_MS)));

    const section = sectionRef.current;
    const lean = (e) => {
      if (e.pointerType !== 'mouse' || calm.matches) return;
      section.style.setProperty('--mx', (e.clientX / window.innerWidth * 2 - 1).toFixed(3));
      section.style.setProperty('--my', (e.clientY / window.innerHeight * 2 - 1).toFixed(3));
    };
    section.addEventListener('pointermove', lean);
    return () => {
      window.clearTimeout(timer);
      section.removeEventListener('pointermove', lean);
      wall.destroy();
      wallRef.current = null;
    };
  }, []);

  const hitBolt = () => {
    const stage = stageRef.current;
    stage.classList.remove('nf-strike', 'nf-hit');
    void stage.offsetWidth; // restart the animation on every hit
    stage.classList.add('nf-hit');
    splash();
    setHits((n) => n + 1);
  };

  return (
    <main id="main" className="nf" ref={sectionRef}>
      <canvas className="nf-ink" ref={canvasRef} aria-hidden="true" />

      <div className="nf-center">
        <div className="nf-stage nf-strike" ref={stageRef}>
          <svg className="nf-star" viewBox="0 0 1000 540" aria-hidden="true">
            <defs>
              <pattern id="nf-dots" width="14" height="420" patternUnits="userSpaceOnUse">
                {DOT_ROWS.map(({ x, y, r }) => (
                  <g key={y} fill="#0A6CFF">
                    <circle cx={x} cy={y} r={r} />
                    {x === 0 && <circle cx="14" cy={y} r={r} />}
                  </g>
                ))}
              </pattern>
            </defs>
            <g strokeLinejoin="miter" strokeMiterlimit="6">
              <path d={STAR_BACK} fill="#FF5A00" stroke="#fff" strokeWidth="22" />
              <path d={STAR_BACK} fill="#FF5A00" stroke="#000" strokeWidth="9" />
              <path d={STAR_MID} fill="#0A6CFF" stroke="#000" strokeWidth="9" />
              <path d={STAR_FRONT} fill="#0A1E3F" stroke="#000" strokeWidth="9" />
            </g>
          </svg>
          <Four side="left" />
          <Four side="right" />
          <button type="button" className="nf-bolt" ref={boltRef} onClick={hitBolt} aria-label="Hit the bolt">
            <img src={boltSvg} alt="" width={1122} height={1376} draggable="false" />
          </button>
          <span className="nf-shout" key={hits} aria-hidden="true">
            {hits ? SHOUTS[(hits - 1) % SHOUTS.length] : 'Hit the bolt'}
          </span>
        </div>

        <div className="nf-copy" ref={copyRef}>
          <h1>This page got zapped</h1>
          <p>There’s nothing at this address. The link may be old, or have a typo in it. The tools are all still here.</p>
          <div className="nf-actions">
            <a className="nf-btn nf-btn-primary" href="/">Back to Rynell Studio</a>
            <button type="button" className="nf-btn" onClick={onSearchClick}>Search the site</button>
          </div>
        </div>
      </div>

      <nav className="nf-strip" aria-label="Popular tools">
        <ul>
          {LINKS.map(([href, name, text, icon]) => (
            <li key={href}>
              <a href={href}>
                <span className="nf-panel">
                  <i className={`ph-bold ${icon}`} aria-hidden="true" />
                  <strong>{name}</strong>
                  <span>{text}</span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </main>
  );
};

export default NotFoundPage;
