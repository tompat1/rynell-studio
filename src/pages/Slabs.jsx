// Full-width slabs of colour with halftone dots and pictures, for /pro and the Photo Editor's manual.
import { useState } from 'react';
import './slabs.css';

// Halftone dots that grow along a slope. Colour, angle and place come from slabs.css.
export const Dots = ({ className = '' }) => <span className={`pro-dots ${className}`} />;

// What the extras of one tool make: one big picture, eight small ones, and sometimes a wide one.
// Pictures that move stand still for people who asked their device for less motion.
export const Examples = ({ shots, className = '' }) => {
  const [paused, setPaused] = useState(false);
  const moving = shots.some((s) => s.still);
  return (
    <div className="pro-examples">
      <div className={`pro-shots ${className}`}>
        {shots.map(({ src, still, name, alt, kind = '' }, i) => (
          <figure key={name} className={i ? kind : `big ${kind}`}>
            <picture>
              {still && !paused && <source media="(prefers-reduced-motion: reduce)" srcSet={still} />}
              <img src={still && paused ? still : src} width={i ? 400 : 640} height={kind === 'strip' ? 100 : i ? 400 : 640} alt={alt} loading="lazy" decoding="async" />
            </picture>
            <figcaption>{name}</figcaption>
          </figure>
        ))}
      </div>
      {moving && (
        <button type="button" className="pro-shots-pause" aria-pressed={paused} onClick={() => setPaused(!paused)}>
          {paused ? 'Play the animations' : 'Pause the animations'}
        </button>
      )}
    </div>
  );
};
