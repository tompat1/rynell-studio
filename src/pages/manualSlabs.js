// The quick manual under the Photo Editor. The first slab, the questions, is `faq` in toolPages.js.
// The pictures are made with the editor itself (prototypes/editor/scripts/make-manual-examples.mjs),
// except the two AI styles, which come straight from the AI.
import { AI_CREDITS } from '../pro/proFeatures';

const files = import.meta.glob(['../assets/manual/*.webp', '../assets/styles/{game,comic}.webp'], { eager: true, query: '?url', import: 'default' });
const pic = (id) => files[`../assets/manual/${id}.webp`];
const style = (id) => files[`../assets/styles/${id}.webp`];

const EFFECTS = [
  ['posterize', 'Posterize', 'in a few flat colours'],
  ['ink', 'Ink', 'in black ink on white'],
  ['cel', 'Cel Shade', 'with flat shadows and dark lines, like a cartoon'],
  ['twotone', 'Duotone', 'in purple and turquoise only'],
  ['scanline', 'Scanline', 'with the lines of an old screen'],
  ['screen', 'Screen Print', 'in bright poster colours'],
  ['sepia', 'Sepia', 'in warm brown, like an old print'],
  ['halftone', 'Halftone', 'made of small printed dots']
];

/** Each slab: a heading, one line, pictures (the big one first) and what to press. */
export const EDITOR_MANUAL = [
  {
    id: 'move', title: 'Move and remove things', layout: 'five',
    intro: 'Objects become layers of their own, and the space behind it is filled in.',
    shots: [
      { src: pic('move-photo'), name: 'The photo', alt: 'A white van with a colourful logo, parked by a dark building' },
      { src: pic('move-layer'), name: 'Its own layer', kind: 'clear', alt: 'The van cut out, with nothing behind it' },
      { src: pic('move-gone'), name: 'Removed', alt: 'The same place without the van' },
      { src: pic('move-moved'), name: 'Smaller, and moved', alt: 'The van at half its size, further to the right' },
      { src: pic('move-added'), name: 'Image added', alt: 'The photo with the studio logo as a sticker beside the van' }
    ],
    items: [
      ['Get the layers', 'Press **Find all objects**, or **Pick one myself** and click the thing you want. For something big, drag a box around it.'],
      ['Select it by hand', 'Rest on **Select** in the toolbar and choose **Rectangle**, **Circle**, **Lasso**, **Polygon** or **Magnetic lasso**. The magnetic one clings to the edge while you follow it roughly. If it goes wrong, **Esc** lets go of the nearest node, and again for more. What you select becomes a layer.'],
      ['Move or resize', 'Drag the object. Drag its orange corner to change the size.'],
      ['Remove', 'Select it and press **Delete**. The filled-in part is a guess. If it looks odd, set **Fill gaps** to Calm before you pick the object. [More about removing things](/remove-object-from-photo).'],
      ['Clean up the edges', '**Erase** rubs out part of a layer. **Restore** brushes the photo back in.'],
      ['Add another picture', '**Add image** puts it on top, as its own layer.'],
      ['Changed your mind?', '**Undo** takes back one step at a time, and **Reset** puts the layers back where they started.']
    ]
  },
  {
    id: 'enhance', title: 'Enhance in one click', layout: 'five',
    intro: 'Better light, colour and sharpness. Free, with no limit, and made on your device.',
    shots: [
      { src: pic('enhance-van'), name: 'Too dark', alt: 'A van in a dark photo on the left, and the same photo well lit on the right' },
      { src: pic('enhance-portrait'), name: 'Dull', alt: 'A grey portrait on the left, and with clear colours on the right' },
      { src: pic('enhance-cap'), name: 'Too yellow', alt: 'A cap in yellow light on the left, and in whiter light on the right' },
      { src: pic('enhance-board'), name: 'Dark and grey', alt: 'A billboard under a grey sky on the left, and a bright one on the right' },
      { src: pic('enhance-hoodie'), name: 'Soft', alt: 'A soft photo of a hoodie on the left, and a crisper one on the right' }
    ],
    items: [
      ['Press one button', 'Open a photo and press **Enhance** in the toolbar. The photo is measured and gets what it needs. (We spoiled ours on purpose for these pictures.)'],
      ['Turn it down', 'Use the slider under **Enhanced**. All the way to the left is the photo as it was.'],
      ['Compare', 'Hold **Show before** to see the photo without it. **Remove** takes it off.'],
      ['Only an added image', 'Select an image you added, and the button works on that one.'],
      ['Many photos', '[Enhance photos](/enhance-photos) does up to 50 at once. Saving one at a time is free, and all of them in one ZIP is [Pro](/pro).']
    ]
  },
  {
    id: 'effects', title: 'Photo effects',
    intro: 'One photo, eight effects. All free, with no limit, and made on your device.',
    shots: [
      { src: pic('effect-none'), name: 'The photo', alt: 'A portrait of a man with glasses, drinking from a mug' },
      ...EFFECTS.map(([id, name, how]) => ({ src: pic(`effect-${id}`), name, alt: `The same portrait ${how}` }))
    ],
    items: [
      ['Pick one', 'Open **Design** in the panel beside the photo and press an effect. Press another to swap.'],
      ['Turn it down', 'Use the **Strength** slider to let more of the photo through.'],
      ['Only one thing', 'Select a layer and choose **Selected**, and the rest of the photo stays as it is.'],
      ['Mix them', 'Give each layer an effect of its own, such as Ink on the background and Halftone on a person.']
    ]
  },
  {
    id: 'posts', title: 'Text, crop and posts', layout: 'five',
    intro: 'Turn a photo into a post, in the shape the app wants.',
    shots: [
      { src: pic('post-text'), name: 'Text on a photo', kind: 'top', alt: 'A billboard against the sky, with the words Big news in white below it' },
      { src: pic('post-square'), name: 'Square', kind: 'whole', alt: 'The picture cut to a square' },
      { src: pic('post-portrait'), name: 'Portrait', kind: 'whole', alt: 'The picture cut to a portrait post' },
      { src: pic('post-story'), name: 'Story', kind: 'whole', alt: 'The picture cut to a tall story' },
      { src: pic('post-wide'), name: 'Wide', kind: 'whole', alt: 'The picture cut to a wide shape, close to the billboard' }
    ],
    items: [
      ['Write', 'Press **Text** and click where you want it. Choose the font, colour, outline and shadow in the panel. Double-click a text to change it.'],
      ['Crop', 'Press **Crop** and choose a shape: square, portrait, story, wide or link picture. You can change it later.'],
      ['Save the picture', 'Press **Save** and choose PNG, JPG or WebP. There is no watermark.'],
      ['Save the project', 'Not finished? **Save project** keeps every layer, text and crop, so you can carry on another day.']
    ]
  },
  {
    id: 'templates', title: 'Templates and brand kit',
    intro: 'Ready designs for posts, in your own colours, fonts and logo. Headline and Quote are free. The other six, and keeping your brand kit, are [Pro](/pro).',
    shots: [
      { src: pic('template-kit'), name: 'A brand kit', kind: 'top', alt: 'A logo, letters in two fonts, and four colours: orange, light blue, navy and white' },
      { src: pic('template-headline'), name: 'Headline', kind: 'top', alt: 'A photo with a big headline over the lower half' },
      { src: pic('template-split'), name: 'Split', alt: 'A portrait above a slanted orange panel with a headline' },
      { src: pic('template-sale'), name: 'Sale', alt: 'A photo with a star that says 30% off, and Weekend sale below' },
      { src: pic('template-quote'), name: 'Quote', alt: 'A quote in big letters on orange, with a dot pattern' },
      { src: pic('template-product'), name: 'Product', alt: 'A framed photo with a name and a price tag below' },
      { src: pic('template-event'), name: 'Event', alt: 'A photo with a date block, and the words Open house' },
      { src: pic('template-tips'), name: 'Tips', alt: 'A big number 5 and the headline of a list' },
      { src: pic('template-review'), name: 'Review', alt: 'A round portrait with five stars and what a customer said' }
    ],
    items: [
      ['Start with a design', 'Press **Or make a post from a template** on the opening poster, or **Templates** under **Design** in the panel to use the photo you have open.'],
      ['Choose the shape first', 'Square, portrait, story, wide or link picture. Each design lays itself out again for the shape.'],
      ['Make it yours', 'Select a text to change it. It gets smaller by itself if you write more. Select the photo and press **Change photo**.'],
      ['Try another one', 'Press **Templates** again. Your words and your photo come along.'],
      ['Set up your brand', 'Open **Brand kit** under **Design** in the panel and choose your logo. The colours come from it, and you can change them and the fonts.'],
      ['Use it anywhere', '**Add logo** puts your logo on any picture, and your colours are beside the text colour.']
    ]
  },
  {
    id: 'pro', title: 'What Pro adds here', link: { href: '/pro#pro-tool-photo-editor', text: 'See Pro →' },
    intro: 'Everything above is free. [Pro](/pro) is one payment, with no subscription.',
    shots: [
      { src: pic('pro-colour'), name: 'One thing in colour', alt: 'The van in colour with a white edge, on a black-and-white photo' },
      { src: style('game'), name: 'AI: Game cover', alt: 'The portrait redrawn by AI as a game cover' },
      { src: style('comic'), name: 'AI: Pop comic', alt: 'The portrait redrawn by AI as a pop comic' },
      { src: pic('pro-bigger'), name: 'Bigger and sharper', alt: 'A close-up of glasses, blurry on the left and sharp on the right' },
      { src: pic('pro-font'), name: 'Display fonts', alt: 'The words New van in a comic font above the van' },
      { src: pic('pro-sticker'), name: 'Sticker edge', alt: 'The van with a thick white edge' },
      { src: pic('pro-glow'), name: 'Glow', alt: 'The van with a blue glow around it' },
      { src: pic('pro-pop'), name: 'Pop shadow', alt: 'The van with a flat orange shadow' },
      { src: pic('pro-look'), name: 'Coloured look', alt: 'The van in its own colours on a pink photo' }
    ],
    items: [
      ['AI styles', `The whole picture redrawn, with a new background. Uses 1 of your ${AI_CREDITS} AI credits a month. Sends the picture to Cloudflare, and asks first.`],
      ['Brand kit and all templates', 'Your logo, colours and fonts, saved on your device, and eight designs to use them in.'],
      ['Bigger and sharper', 'Two or four times the size, or sharper at the same size. No limit, on your device, and the first one is free.'],
      ['Effects and looks', 'Select a layer or a text and open **Effects and looks** under **Layers**. Tick a drop shadow, halo, outline, sticker edge, 3D block or inner glow, as many as you like, and set opacity, size, distance and angle. There are also colour looks for one layer or only the background.'],
      ['Every post shape at once', 'One design as five shapes, in one ZIP.'],
      ['AI fill', `A bigger AI model redraws the space behind something. Uses 1 of your ${AI_CREDITS} AI credits a month. Sends that part of the photo to Cloudflare, and asks first.`],
      ['50 enhanced photos at once', 'Better light, colour and sharpness for all of them, in one ZIP. [Try it with one photo](/enhance-photos) for free.'],
      ['50 product photos at once', 'Cut out, on a clean background, in the sizes shops want. [Try it with one photo](/product-photos) for free.']
    ]
  }
];
