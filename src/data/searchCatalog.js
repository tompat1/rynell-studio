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
  feature('tool-convert-image', 'Convert & Compress Images', 'TOOL', 'CONVERT', '#convert', 'Convert between PNG, JPG, WebP, SVG, ICO, AVIF, GIF, APNG, JXL, and SVGZ with optional compression.', ['png', 'jpg', 'webp', 'svg', 'ico', 'favicon', 'avif', 'compress image', 'shrink image'], { convertMode: 'image', compress: true }),
  feature('tool-convert-pdf', 'Compress PDF Locally', 'TOOL', 'CONVERT', '#convert', 'Shrink bloated decks, invoices, and scanned PDFs right in your browser without uploading files.', ['compress pdf', 'shrink pdf', 'reduce pdf', 'pdf optimizer', 'pdf zip'], { convertMode: 'pdf' }),
  feature('tool-convert-data', 'JSON to CSV Converter', 'TOOL', 'CONVERT', '#convert', 'Turn JSON objects or arrays into spreadsheet-ready CSV with dot-notated flattening.', ['json', 'csv', 'json to csv', 'flatten json', 'spreadsheet'], { convertMode: 'data' }),
  feature('tool-vector', 'Image to Vector (SVG Trace)', 'TOOL', 'VECTOR', '#vector', 'Trace a logo, icon or drawing into a scalable SVG. Pick a style, tune colours and edges, then copy or download.', ['vector', 'vectorize', 'vectorise', 'trace', 'image to svg', 'png to svg', 'jpg to svg', 'logo to vector', 'svg', 'line art']),
  feature('tool-gif', 'GIF Maker', 'TOOL', 'GIF MAKER', '#gif', 'Turn frames into an animated GIF or WebP with timing, transitions, and live preview.', ['gif', 'animated gif', 'frames to gif', 'webp animation']),
  feature('tool-about', 'Made by Thomas Rynell', 'ABOUT', 'ABOUT', '#made-by', 'Digital designer in Tricity, Poland. See more work at rynell.org.', ['about', 'thomas rynell', 'contact', 'rynell.org'])
];

export const POPULAR_SEARCH_PILLS = [
  { label: 'Profile Pic', query: 'profile' },
  { label: 'Compress PDF', query: 'pdf' },
  { label: 'WebP / PNG', query: 'webp' },
  { label: 'JSON to CSV', query: 'json' },
  { label: 'Image to vector', query: 'vector' },
  { label: 'GIF Maker', query: 'gif' }
];
