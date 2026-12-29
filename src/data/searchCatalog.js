import { ENABLE_AI_STUDIO } from '../config/features';

const feature = (id, title, category, section, anchor, description, keywords = [], extra = {}) => ({
  id,
  kind: 'FEATURE',
  title,
  category,
  section,
  anchor,
  description,
  keywords,
  ...extra
});

export const TOOL_SEARCH_DATA = [
  feature('tool-profile-pic', 'Profile Pic Frame Generator', 'TOOL', 'PROFILE PIC', '#profile-pic', 'Upload a portrait, add a badge or ring, remove background, and export 1080×1080 for 10 social apps.', ['linkedin', 'avatar', 'profile picture', 'frame', 'open to work', 'badge']),
  ...(ENABLE_AI_STUDIO ? [feature('tool-ai-studio', 'AI Image Studio', 'TOOL', 'AI STUDIO', '#ai-studio', 'Describe an image and get it in seconds, or upload a photo to edit, upscale to 4K, or trace into a vector.', ['ai image', 'generate image', 'upscale 4k', 'vector trace', 'edit photo'])] : []),
  feature('tool-editor', 'Photo Editor', 'TOOL', 'PHOTO EDITOR', '', 'Open a photo, turn the things in it into layers, then move, hide or combine them. Add text, crop and save.', ['photo editor', 'edit photo', 'layers', 'remove object', 'erase', 'move object', 'combine photos', 'crop', 'add text', 'photoshop', 'rynell file', 'template', 'post template', 'instagram post', 'story', 'brand kit', 'logo', 'quote', 'sale'], { href: '/photo-editor' }),
  feature('tool-remove-object', 'Remove an object from a photo', 'TOOL', 'PHOTO EDITOR', '', 'Brush over something you don’t want in the picture, and the space behind it is filled in.', ['remove object', 'remove person', 'erase', 'eraser', 'clean up', 'cleanup', 'inpaint', 'retouch', 'photobomb', 'delete from photo'], { href: '/remove-object-from-photo' }),
  feature('tool-enhance', 'Enhance Photos', 'TOOL', 'PHOTO EDITOR', '', 'Better light, colour and sharpness in one click, for one photo or up to 50 at once.', ['enhance', 'photo enhancer', 'auto fix', 'improve photo', 'brighten', 'dark photo', 'white balance', 'colour correction', 'sharpen', 'batch'], { href: '/enhance-photos' }),
  feature('tool-products', 'Product Photos', 'TOOL', 'PHOTO EDITOR', '', 'Cut out your products and put them on a clean background, at the sizes Shopify, Amazon, Etsy and eBay ask for.', ['product photo', 'product photos', 'white background', 'remove background', 'background remover', 'cut out', 'shopify', 'amazon', 'etsy', 'ebay', 'batch', 'packshot', 'shadow'], { href: '/product-photos' }),
  feature('tool-convert-image', 'Convert & Compress Images', 'TOOL', 'CONVERT', '#convert', 'Convert between PNG, JPG, WebP, SVG, ICO, AVIF, GIF, APNG, JXL, and SVGZ with optional compression.', ['png', 'jpg', 'webp', 'svg', 'ico', 'favicon', 'avif', 'compress image', 'shrink image'], { convertMode: 'image', compress: true }),
  feature('tool-convert-pdf', 'Compress PDF Locally', 'TOOL', 'CONVERT', '#convert', 'Shrink bloated decks, invoices, and scanned PDFs right in your browser without uploading files.', ['compress pdf', 'shrink pdf', 'reduce pdf', 'pdf optimizer', 'pdf zip'], { convertMode: 'pdf' }),
  feature('tool-convert-data', 'JSON to CSV Converter', 'TOOL', 'CONVERT', '#convert', 'Turn JSON objects or arrays into spreadsheet-ready CSV with dot-notated flattening.', ['json', 'csv', 'json to csv', 'flatten json', 'spreadsheet'], { convertMode: 'data' }),
  feature('tool-vector', 'Image to Vector (SVG Trace)', 'TOOL', 'VECTOR', '#vector', 'Trace a logo, icon or drawing into a scalable SVG. Pick a style, tune colours and edges, then copy or download.', ['vector', 'vectorize', 'vectorise', 'trace', 'image to svg', 'png to svg', 'jpg to svg', 'logo to vector', 'svg', 'line art']),
  feature('tool-gif', 'GIF Maker', 'TOOL', 'GIF MAKER', '#gif', 'Turn frames into an animated GIF or WebP with timing, transitions, and live preview.', ['gif', 'animated gif', 'frames to gif', 'webp animation']),
  feature('tool-about', 'Made by Thomas Rynell', 'ABOUT', 'ABOUT', '#made-by', 'Swedish digital designer based in Poland. See more work at rynell.org.', ['about', 'thomas rynell', 'contact', 'rynell.org'], { href: '/about' }),
  // Pages with their own URL: choosing one opens the page (`href`), not a section of the home page.
  feature('page-guides', 'Guides', 'GUIDE', 'GUIDES', '', 'Short guides: profile picture sizes, open-to-work frames, PNG vs SVG and why PDFs get so big.', ['guide', 'guides', 'how to', 'help', 'tips'], { href: '/guides', type: 'GUIDE', tag: 'GUIDES' }),
  feature('guide-linkedin', 'The LinkedIn profile picture guide', 'GUIDE', 'GUIDES', '', 'The right size, the circle crop, what makes a good headshot and when to add a frame.', ['linkedin', 'profile picture size', 'headshot', 'photo tips'], { href: '/guides/linkedin-profile-picture', type: 'GUIDE', tag: 'GUIDES' }),
  feature('guide-open-to-work', 'The open-to-work frame, explained', 'GUIDE', 'GUIDES', '', 'What the green frame signals, when it helps, and quieter ways to say you’re looking.', ['open to work', 'opentowork', 'job search', 'recruiter'], { href: '/guides/open-to-work-frame', type: 'GUIDE', tag: 'GUIDES' }),
  feature('guide-png-svg', 'PNG vs SVG: which one, when', 'GUIDE', 'GUIDES', '', 'Pixels or shapes: which format suits logos, icons and photos, and how to trace a PNG.', ['png vs svg', 'svg', 'vector', 'logo format'], { href: '/guides/png-vs-svg', type: 'GUIDE', tag: 'GUIDES' }),
  feature('guide-pdf', 'Why is my PDF so big?', 'GUIDE', 'GUIDES', '', 'What makes a PDF heavy, why some barely shrink, and how to get one under a size limit.', ['pdf size', 'large pdf', 'pdf too big', 'shrink pdf'], { href: '/guides/why-is-my-pdf-so-big', type: 'GUIDE', tag: 'GUIDES' })
];

export const POPULAR_SEARCH_PILLS = [
  { label: 'Profile Pic', query: 'profile' },
  { label: 'Photo Editor', query: 'photo editor' },
  { label: 'Compress PDF', query: 'pdf' },
  { label: 'WebP / PNG', query: 'webp' },
  { label: 'JSON to CSV', query: 'json' },
  { label: 'Image to vector', query: 'vector' },
  { label: 'GIF Maker', query: 'gif' },
  { label: 'Guides', query: 'guide' }
];
