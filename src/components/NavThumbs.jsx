// Small pictures for the tools in the phone menu, one per tool, in the studio's comic style.
// Drawn as SVG so they stay sharp and weigh almost nothing. 80 × 50 like the menu slot.
import portrait from '../assets/studio_portrait.jpg';

const INK = '#05070d';
const ORANGE = '#FF6A00';
const BLUE = '#0078FF';
const CYAN = '#00E5FF';
const GREEN = '#18864B';

const Halftone = ({ id, color, opacity = 0.35 }) => (
  <>
    <defs>
      <pattern id={id} width="5" height="5" patternUnits="userSpaceOnUse">
        <circle cx="2.5" cy="2.5" r="1.1" fill={color} opacity={opacity} />
      </pattern>
    </defs>
    <rect width="80" height="50" fill={`url(#${id})`} />
  </>
);

const ProfilePicThumb = () => (
  <svg viewBox="0 0 80 50" aria-hidden="true">
    <rect width="80" height="50" fill={ORANGE} />
    <Halftone id="nt-pp-dots" color={INK} opacity={0.28} />
    <defs>
      <clipPath id="nt-pp-clip"><circle cx="40" cy="25" r="18" /></clipPath>
    </defs>
    <circle cx="42" cy="27" r="19.5" fill={INK} />
    <image href={portrait} x="22" y="5" width="36" height="54" preserveAspectRatio="xMidYMin slice" clipPath="url(#nt-pp-clip)" />
    <circle cx="40" cy="25" r="18" fill="none" stroke="#fff" strokeWidth="1.6" />
    {/* the badge arc, bottom-left like the real frame */}
    <path d="M24.6 34.4 A18 18 0 0 0 52.7 37.7" fill="none" stroke={GREEN} strokeWidth="6" strokeLinecap="butt" />
    <path d="M24.6 34.4 A18 18 0 0 0 52.7 37.7" fill="none" stroke="#fff" strokeWidth="0.9" strokeDasharray="2 1.6" opacity="0.9" />
  </svg>
);

// A photo with one object lifted out of it as its own layer.
const PhotoEditorThumb = () => (
  <svg viewBox="0 0 80 50" aria-hidden="true">
    <rect width="80" height="50" fill={GREEN} />
    <Halftone id="nt-ed-dots" color="#fff" opacity={0.25} />
    <rect x="13" y="10" width="42" height="32" fill={INK} />
    <rect x="11" y="8" width="42" height="32" fill={CYAN} stroke={INK} strokeWidth="1.4" />
    <path d="M11.7 39.3 V31 l9 -9 l8 8 l6 -5 l17.6 14.3 z" fill={BLUE} />
    <g transform="rotate(5 55 25)">
      <circle cx="56" cy="26" r="11" fill={INK} />
      <circle cx="54" cy="24" r="11" fill={ORANGE} stroke={INK} strokeWidth="1.4" />
      <rect x="40" y="10" width="28" height="28" fill="none" stroke="#fff" strokeWidth="1.3" strokeDasharray="3 2" />
      {[[40, 10], [68, 10], [40, 38], [68, 38]].map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x - 2} y={y - 2} width="4" height="4" fill="#fff" stroke={INK} strokeWidth="1" />
      ))}
    </g>
  </svg>
);

const Tile = ({ x, y, fill, label, rotate = 0 }) => (
  <g transform={`rotate(${rotate} ${x + 11} ${y + 14})`}>
    <rect x={x + 2} y={y + 2} width="22" height="28" fill={INK} />
    <path d={`M${x} ${y} h15 l7 7 v21 h-22 z`} fill={fill} stroke={INK} strokeWidth="1.4" />
    <path d={`M${x + 15} ${y} v7 h7`} fill="none" stroke={INK} strokeWidth="1.2" />
    <text x={x + 11} y={y + 21} textAnchor="middle" fontFamily="Inter, Arial, sans-serif" fontWeight="800" fontSize="6.4" fill={INK}>{label}</text>
  </g>
);

const ConvertThumb = () => (
  <svg viewBox="0 0 80 50" aria-hidden="true">
    <rect width="80" height="50" fill="#0d1424" />
    <Halftone id="nt-cv-dots" color={BLUE} opacity={0.45} />
    <Tile x={9} y={9} fill={CYAN} label="PNG" rotate={-6} />
    <path d="M35 25 h9" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
    <path d="M42 20.5 l5 4.5 l-5 4.5" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    <Tile x={50} y={10} fill={ORANGE} label="WEBP" rotate={5} />
  </svg>
);

const VectorThumb = () => (
  <svg viewBox="0 0 80 50" aria-hidden="true">
    <rect width="80" height="50" fill={BLUE} />
    <Halftone id="nt-vt-dots" color="#fff" opacity={0.22} />
    {/* the traced shape */}
    <path d="M10 40 C 16 10, 34 8, 40 24 S 62 42, 70 12" fill="none" stroke={INK} strokeWidth="6" strokeLinecap="round" />
    <path d="M10 40 C 16 10, 34 8, 40 24 S 62 42, 70 12" fill="none" stroke={ORANGE} strokeWidth="3.6" strokeLinecap="round" />
    {/* pen-tool handles */}
    <path d="M28 12 L40 24 L52 36" stroke="#fff" strokeWidth="1" />
    <circle cx="28" cy="12" r="2.2" fill="#fff" stroke={INK} strokeWidth="1" />
    <circle cx="52" cy="36" r="2.2" fill="#fff" stroke={INK} strokeWidth="1" />
    {[[10, 40], [40, 24], [70, 12]].map(([x, y]) => (
      <rect key={`${x}-${y}`} x={x - 3} y={y - 3} width="6" height="6" fill="#fff" stroke={INK} strokeWidth="1.3" />
    ))}
  </svg>
);

const GifThumb = () => (
  <svg viewBox="0 0 80 50" aria-hidden="true">
    <rect width="80" height="50" fill="#1a0d00" />
    <rect x="0" y="6" width="80" height="38" fill={INK} />
    {/* sprocket holes */}
    {Array.from({ length: 10 }, (_, i) => (
      <g key={i}>
        <rect x={3 + i * 8} y="8" width="4" height="3" rx="0.6" fill="#fff" opacity="0.85" />
        <rect x={3 + i * 8} y="39" width="4" height="3" rx="0.6" fill="#fff" opacity="0.85" />
      </g>
    ))}
    {/* three frames, the ball moving across */}
    {[0, 1, 2].map((i) => (
      <g key={i}>
        <rect x={4 + i * 25} y="14" width="22" height="22" fill={i === 1 ? ORANGE : '#2a1708'} stroke={i === 1 ? '#fff' : ORANGE} strokeWidth="1" />
        <circle cx={10 + i * 25 + i * 4} cy={29 - i * 5} r="4" fill={i === 1 ? INK : CYAN} />
      </g>
    ))}
  </svg>
);

const THUMBS = {
  'profile-pic': ProfilePicThumb,
  'photo-editor': PhotoEditorThumb,
  convert: ConvertThumb,
  vector: VectorThumb,
  gif: GifThumb
};

/** The tool's own picture, or null when it has none (the menu then shows its photo). */
export const NavToolThumb = ({ id }) => {
  const Thumb = THUMBS[id];
  return Thumb ? <Thumb /> : null;
};
