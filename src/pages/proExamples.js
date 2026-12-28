// The example pictures on /pro. Those in assets/pro are made with the tools' own code
// (prototypes/editor/scripts/make-pro-examples.mjs); those in assets/styles come straight from the AI.
const files = import.meta.glob(['../assets/pro/*.webp', '../assets/styles/*.webp'], { eager: true, query: '?url', import: 'default' });
const style = (id) => files[`../assets/styles/${id}.webp`];
const pro = (id) => files[`../assets/pro/${id}.webp`];
const moving = (id) => ({ src: pro(id), still: pro(`${id}-still`) });

/** For each tool, the big one first. `kind`: 'whole' shows all of a picture that isn't square, 'clear' has nothing behind it, 'strip' is a wide one, 'top' has its name at the top because there is text below. */
export const EXAMPLES = {
  'Profile Pic': [
    { ...moving('profile-animated'), name: 'Animated neon frame', kind: 'top', alt: 'A portrait in front of halftone dots, with a pulsing orange neon ring that says #THOMAS' },
    { src: pro('profile-halftone'), name: 'Halftone', kind: 'top', alt: 'The portrait in an orange halftone ring that says #DESIGNER' },
    { src: pro('profile-comic'), name: 'Comic', kind: 'top', alt: 'The portrait in a blue comic ring with a caption box that says #NOWHIRING' },
    { src: pro('profile-bungee'), name: 'Neon', kind: 'top', alt: 'The portrait in a green neon ring that says #OPENTOWORK' },
    { src: pro('profile-split'), name: 'Split', kind: 'top', alt: 'The portrait in a ring that is half pink and half navy, and says #FREELANCE' },
    { src: pro('profile-spotlight'), name: 'Spotlight', kind: 'top', alt: 'The portrait cut out, in front of a blue spotlight glow' },
    { src: pro('profile-gradient'), name: 'Gradient', kind: 'top', alt: 'The portrait cut out, in front of a gradient from orange to pink' },
    { src: pro('profile-duotone'), name: 'Duotone', kind: 'top', alt: 'The portrait in shades of cyan' },
    { src: pro('profile-bw'), name: 'Black & white', kind: 'top', alt: 'The portrait in black and white, in an orange and yellow ring' },
    { src: pro('profile-banner'), name: 'Matching banner', kind: 'strip', alt: 'A LinkedIn cover in navy and orange that says Design that hits' }
  ],
  'Photo Editor': [
    { src: style('original'), name: 'The photo, and its AI styles', alt: 'A portrait of a man with glasses, drinking from a mug' },
    ...[['game', 'Game cover'], ['manga', 'Manga'], ['anime', 'Anime'], ['cyber', 'Cyberpunk'], ['eighties', 'Retro 80s'], ['sixties', '60s hippie'], ['soul', '70s soul'], ['comic', 'Pop comic']]
      .map(([id, name]) => ({ src: style(id), name, alt: `The same portrait redrawn by AI: ${name}` }))
  ],
  'GIF Maker': [
    { ...moving('gif-styles'), name: 'Captions on every frame', kind: 'top', alt: 'An animation of one portrait in eight styles, with the caption One photo, eight styles' },
    { ...moving('gif-bangers'), name: 'Caption on top', alt: 'An animation that zooms in on a van, with the caption We deliver!' },
    { ...moving('gif-bungee'), name: 'Or below', kind: 'top', alt: 'An animation of a billboard with the caption Think big' },
    { ...moving('gif-duotone'), name: 'Duotone', alt: 'The van animation in shades of orange' },
    { ...moving('gif-bw'), name: 'Black & white', alt: 'An animation in black and white, from a face to a coffee mug' },
    { ...moving('gif-punchy'), name: 'Punchy', kind: 'top', alt: 'A poster animation in stronger colours' },
    { ...moving('gif-cool'), name: 'Cool', alt: 'The billboard animation in cooler colours' },
    { ...moving('gif-crop'), name: 'Zoom and crop', alt: 'An animation zoomed in on a hoodie and a bag' },
    { ...moving('gif-clear'), name: 'See-through', kind: 'clear', alt: 'The studio logo, pulsing, with nothing behind it' }
  ],
  Convert: [
    { src: pro('convert-photo'), name: 'One photo: PNG, 2.9 MB', alt: 'A photo of a white van with a colourful logo' },
    { src: pro('convert-jpg'), name: 'JPG, 466 KB', alt: 'The same photo as a JPG of 466 KB' },
    { src: pro('convert-webp'), name: 'WebP, 99 KB', alt: 'The same photo as a WebP of 99 KB' },
    { src: pro('convert-tiny'), name: 'JPG, 30 KB', alt: 'The same photo as a JPG of 30 KB, made smaller to fit' },
    { src: pro('convert-square'), name: '1080 × 1080', kind: 'whole', alt: 'The photo cut to a square' },
    { src: pro('convert-wide'), name: '1200 × 630', kind: 'whole', alt: 'The photo cut to a wide link picture' },
    { src: pro('convert-half'), name: 'Half the size', kind: 'whole half', alt: 'The whole photo at half its size' },
    { src: pro('convert-page1'), name: 'PDF, page 1', kind: 'whole', alt: 'An A4 page with a merch poster on it' },
    { src: pro('convert-page2'), name: 'PDF, page 2', kind: 'whole', alt: 'An A4 page with a second poster on it' }
  ],
  Vector: [
    { src: pro('vector-trace'), name: 'A logo, traced', alt: 'The studio logo as a sticker, traced to six flat colours' },
    { src: pro('vector-pixels'), name: 'Pixels, close', alt: 'A small part of the logo picture, with visible pixels' },
    { src: pro('vector-close'), name: 'Vector, close', alt: 'The same part of the traced logo, with sharp edges' },
    { src: pro('vector-outline'), name: 'Outline', alt: 'The logo as thin black lines' },
    { src: pro('vector-lines'), name: 'In colour', alt: 'The logo as lines in its own colours' },
    { src: pro('vector-layer1'), name: 'Layer: orange', alt: 'Only the orange shapes of the logo' },
    { src: pro('vector-layer2'), name: 'Layer: navy', alt: 'Only the navy shapes of the logo' },
    { src: pro('vector-layer3'), name: 'Layer: light blue', alt: 'Only the light blue shapes of the logo' },
    { src: pro('vector-layer4'), name: 'Layer: blue', alt: 'Only the blue shapes of the logo' }
  ]
};
