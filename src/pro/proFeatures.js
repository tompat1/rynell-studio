import { CREDITS_CHECKOUT_URL, creditsPriceLabel } from '../config/site';

/** AI credits a month for each key, for AI styles and AI fill together. The gateway counts them: CREDITS in execution/ai_credits.ts. Also in src/editor/markup.html and TODO-THOMAS.md (Polar). */
export const AI_CREDITS = 30;
/** In one bought pack: PACK in execution/ai_credits.ts, and the product in Polar. */
export const AI_PACK = 150;
/** What a pack is good for, in the editor, the checkout and the questions. */
export const PACK_IS = `${AI_PACK} AI styles or ${AI_PACK} spots with AI fill, or any mix of the two`;
export const PACK_MONTHS = `${AI_PACK / AI_CREDITS} times what Pro gives you in a month`;

// What Rynell Studio Pro unlocks, per tool. Shared by the Pro panel, /pro, the Pro note and JSON-LD.
// Only new features go here: nothing that is free today moves behind Pro (PRO_FREE_PROMISE).
export const PRO_FEATURES = [
  { id: 'frames', tool: 'Profile Pic', title: 'Premium frame styles', text: 'Halftone burst, comic panel, neon outline and split two-tone frames in the studio style.' },
  { id: 'fonts', tool: 'Profile Pic', title: 'Premium badge fonts', text: 'Four display fonts for your badge text: Bangers, Anton, Bungee and Archivo Black.' },
  { id: 'animated', tool: 'Profile Pic', title: 'Animated frame export', text: 'A subtly pulsing or rotating frame as a GIF or a video (MP4 or WebM, whichever your browser records), for places that show animated avatars.' },
  { id: 'batch', tool: 'Profile Pic', title: 'Batch export for several photos', text: 'All 10 platform sizes for every photo you add (up to 6), in one ZIP. The 10 sizes of one photo in a ZIP stay free.' },
  { id: 'presets', tool: 'Profile Pic', title: 'Saved presets', text: 'Save frame, colours, badge text and font as named presets on this device.' },
  { id: 'backdrops', tool: 'Profile Pic', title: 'Backdrops', text: 'Put a gradient, a spotlight glow, halftone dots or a blurred copy of your own background behind the cut-out.' },
  { id: 'looks', tool: 'Profile Pic', title: 'Photo looks', text: 'Black & white, duotone in your frame colour, warm, cool or punchy, with a strength slider.' },
  { id: 'banner', tool: 'Profile Pic', title: 'Matching banner', text: 'A LinkedIn cover (1584 × 396) or X header (1500 × 500) in your frame colours and font, with your own line of text.' },
  { id: 'editor-ai-styles', tool: 'Photo Editor', title: 'AI styles', text: `AI redraws your whole picture as a game cover, manga, anime, cyberpunk, retro 80s, a 60s hippie poster, a 70s soul sleeve or a pop comic, with a new background to match. Uses 1 of your ${AI_CREDITS} AI credits a month. It sends the picture to Cloudflare, and asks first.` },
  { id: 'editor-products', tool: 'Photo Editor', title: 'Batch product photos', text: 'Up to 50 product photos at once: each product cut out, on white, your colour or nothing, with a shadow, at the sizes Shopify, Amazon, Etsy, eBay and Instagram use, in one ZIP. It runs on your device, with no limit.' },
  { id: 'editor-enhance', tool: 'Photo Editor', title: 'Batch enhance', text: 'Better light, colour and sharpness for up to 50 photos at once, each one measured by itself, saved in one ZIP. It runs on your device, with no limit. One photo at a time is free.' },
  { id: 'editor-brand', tool: 'Photo Editor', title: 'Brand kit', text: 'Save your name, web address, logo, four colours and two fonts, also your own font files, and use them in everything you make in the editor. The colours can come straight from your logo. It is kept on your device.' },
  { id: 'editor-templates', tool: 'Photo Editor', title: 'The template collection', text: 'Eight designs, such as a sale, an event, a new product or a review, in five post shapes and in your brand. Everything in them can be changed, and your words and photo come along when you try another one. Headline and Quote are free.' },
  { id: 'editor-bigger', tool: 'Photo Editor', title: 'Bigger and sharper', text: 'Make a picture two or four times as big, or sharper at the same size, up to 36 megapixels. AI draws the missing detail on your device, with no limit, and you compare before and after first. Your first one is free.' },
  { id: 'editor-effects', tool: 'Photo Editor', title: 'Layer effects', text: 'Drop shadow, halo, outline, sticker edge, pop shadow, 3D block, inner shadow and inner glow for any cut-out, image or text. Combine them, and set opacity, size, distance, angle and colour.' },
  { id: 'editor-looks', tool: 'Photo Editor', title: 'Looks for each layer', text: 'Black & white, duotone in your colour, warm, cool or punchy, on one layer or only the background. Keep a person in colour on a black-and-white photo.' },
  { id: 'editor-fonts', tool: 'Photo Editor', title: 'Premium text fonts', text: 'Bangers, Anton, Bungee and Archivo Black in the Text tool.' },
  { id: 'editor-shapes', tool: 'Photo Editor', title: 'Every post shape at once', text: 'One design as a square, portrait, story, wide and link picture, in one ZIP. Each one is placed around your layers, and you can slide it or show the whole picture on a blurred background.' },
  { id: 'editor-ai-fill', tool: 'Photo Editor', title: 'AI fill', text: `Redraw the space behind something you moved or removed with a bigger AI model. Uses 1 of your ${AI_CREDITS} AI credits a month. It sends that part of the photo to Cloudflare, and asks first.` },
  { id: 'gif-video', tool: 'GIF Maker', title: 'Video export', text: 'Save your animation as an MP4 or WebM video (whichever your browser records), for places that take video but not GIFs.' },
  { id: 'gif-captions', tool: 'GIF Maker', title: 'Captions', text: 'Put a line of text over every frame, at the top or bottom, in one of five bold fonts.' },
  { id: 'gif-from-video', tool: 'GIF Maker', title: 'Video to GIF', text: 'Drop an MP4, WebM or MOV clip, pick the start, end, frame rate and width, and it becomes frames you can edit like any other.' },
  { id: 'gif-fit-size', tool: 'GIF Maker', title: 'Fit a size limit', text: 'Pick Slack emoji, Discord emoji, Discord upload or your own limit, and the GIF shrinks colours, size and frames until it fits.' },
  { id: 'gif-webp-apng', tool: 'GIF Maker', title: 'Animated WebP and APNG', text: 'Save the same animation in full colour with transparency, usually much smaller than the GIF.' },
  { id: 'gif-looks', tool: 'GIF Maker', title: 'Look and crop on every frame', text: 'Black & white, duotone in your colour, warm, cool or punchy, plus a zoom and crop, applied to every frame at once.' },
  { id: 'convert-batch', tool: 'Convert', title: 'Batch image conversion', text: 'Drop many images at once and convert them all with the same format and compression settings, downloaded as one ZIP.' },
  { id: 'convert-resize', tool: 'Convert', title: 'Resize on export', text: 'Set the longest side, an exact width and height, or a percentage, for one image or a whole batch.' },
  { id: 'convert-target', tool: 'Convert', title: 'Target file size', text: 'Say “under 500 KB” and Convert finds the best JPG or WebP quality that fits, for upload forms with size limits.' },
  { id: 'convert-pdf-merge', tool: 'Convert', title: 'Images to one PDF', text: 'Put photos or scans into one multi-page PDF, on A4, Letter or pages sized to each image.' },
  { id: 'convert-pdf-images', tool: 'Convert', title: 'PDF to images', text: 'Save every page of a PDF as a PNG or JPG at 72, 150 or 300 DPI, in one ZIP.' },
  { id: 'vector-batch', tool: 'Vector', title: 'Batch tracing', text: 'Drop many images at once and trace them all with the same engine, style and settings, downloaded as one ZIP of SVGs.' },
  { id: 'vector-layers', tool: 'Vector', title: 'Colour layers', text: 'Download each colour as its own SVG, lined up on the same canvas, in one ZIP. Made for screen printing and vinyl or laser cutters.' },
  { id: 'vector-png', tool: 'Vector', title: 'Large PNG export', text: 'Save the vector as a PNG 4096 or 8192 pixels wide, for print. The 2048 px PNG stays free.' },
  { id: 'vector-outline', tool: 'Vector', title: 'Outline mode', text: 'Turn the filled trace into strokes only, with a line width and your colours or plain black. For cutters, plotters and line art.' },
  { id: 'vector-smaller', tool: 'Vector', title: 'Smaller SVG', text: 'Round the numbers, merge same-colour shapes and drop extra markup, with a decimals slider and the bytes saved shown.' }
];

/**
 * The tools Pro adds to, in the order /pro shows them, with what each one keeps for free.
 * Keep `free` true to the free tool: /pro shows it next to the Pro extras.
 */
export const PRO_TOOLS = [
  { tool: 'Profile Pic', href: '/profile-picture-maker', free: 'Four frames, your own badge text and colours, background removal, and all 10 app sizes of a photo in one ZIP.' },
  { tool: 'Photo Editor', href: '/photo-editor', free: 'Automatic layers, picking objects, move, merge and group, the brushes, text, crop, one-click enhance, eight photo styles that run on your device, two post templates, project files, and PNG, JPG and WebP. Enhanced photos and product photos one at a time.' },
  { tool: 'GIF Maker', href: '/gif-maker', free: 'GIFs from photos, frames or a ZIP of images, with timing, size, loop and crossfades.' },
  { tool: 'Convert', href: '/convert', free: 'PNG, JPG, WebP, AVIF, SVG, ICO and more, one image at a time with compression, plus PDF compression and JSON to CSV.' },
  { tool: 'Vector', href: '/png-to-svg', free: 'Two tracing engines, editable colours, the SVG code and PNGs up to 2048 px.' }
];

/** PRO_FEATURES grouped by tool, in order: [{ tool, features }]. */
export const PRO_FEATURE_GROUPS = PRO_FEATURES.reduce((groups, f) => {
  const group = groups.find((g) => g.tool === f.tool);
  if (group) group.features.push(f);
  else groups.push({ tool: f.tool, features: [f] });
  return groups;
}, []);

export const PRO_FREE_PROMISE = 'Everything that is free today stays free, at the same quality, with no watermark.';

// Shown on /pro and used for its FAQPage JSON-LD.
export const PRO_FAQ = [
  {
    q: 'Is Pro a subscription?',
    a: 'No. You pay once and Pro stays unlocked. There is nothing to renew and nothing to cancel.'
  },
  {
    q: 'Do I need an account?',
    a: 'No. After checkout you get a license key by email. Paste it into “I have a key” and Pro unlocks in that browser.'
  },
  {
    q: 'Can I use Pro on more than one device?',
    a: 'Yes, on a limited number of browsers per key. To move Pro, open the Pro panel on the old device and choose “Remove Pro from this device”, then unlock the new one.'
  },
  {
    q: 'Will anything that is free today become Pro?',
    a: 'No. Every tool that is free today stays free, at the same quality, with no watermark. Pro only adds new extras on top.'
  },
  {
    q: 'Do my photos leave my device with Pro?',
    a: 'Only if you use AI fill or AI styles in the Photo Editor. AI fill sends the part of the photo around the spot you are filling, and AI styles send the whole picture, made smaller. They go to Cloudflare, which runs the AI and doesn’t keep the picture. The editor asks before the first time you use each. Everything else in Pro runs in your browser like the free tools. Your license key and a device label are, when you unlock Pro and for a quick check at most once a day.'
  },
  {
    q: 'How many AI styles and AI fills do I get?',
    a: `${AI_CREDITS} AI credits a month with each key, to use on either. They are yours alone. Every picture in an AI style takes one credit, and so does every spot you fill with AI fill. Trying again takes another one, but a try that fails is free. The editor shows how many you have left. You get ${AI_CREDITS} new ones on the 1st, and unused ones don’t carry over. The Photo Editor’s own styles and fill run on your device, are free and have no limit.`
  },
  ...(CREDITS_CHECKOUT_URL ? [{
    q: 'What if I need more AI credits?',
    a: `With Pro you can buy ${AI_PACK} more for ${creditsPriceLabel()}, in the Photo Editor or on this page. That is enough for ${PACK_IS}: ${PACK_MONTHS}. Your monthly credits are used first, and bought credits don’t expire. They belong to your Pro key, so they work in every browser where you unlocked it. It is a single payment, and nothing is bought by itself. You can get your money back within 14 days if you haven’t used any of them.`
  }] : []),
  {
    q: 'How good are AI styles?',
    a: 'The pictures on this page show what to expect from a clear portrait. The AI draws a new picture, so faces come out alike but not identical, and small details, logos and text can change or disappear. The result is 1024 pixels on its longest side: fine for posts and profile pictures. Bigger and sharper can make it larger for print.'
  },
  {
    q: 'What if Pro isn’t for me?',
    a: 'Ask within 14 days of buying and you get a full refund. The refunds page explains how.'
  }
];
