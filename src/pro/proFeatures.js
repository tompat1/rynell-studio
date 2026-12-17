// What Rynell Studio Pro unlocks (Profile Pic only, for now). Shared by the Pro panel and /pro.
// `status: 'soon'` marks a feature whose gating and UI exist but whose output isn't built yet.
export const PRO_FEATURES = [
  { id: 'frames', title: 'Premium frame styles', text: 'Halftone burst, comic panel, neon outline and split two-tone frames in the studio style.' },
  { id: 'fonts', title: 'Premium badge fonts', text: 'Four display fonts for your badge text: Bangers, Anton, Bungee and Archivo Black.' },
  { id: 'animated', title: 'Animated frame export', text: 'A subtly pulsing or rotating frame as a GIF or a video (MP4 or WebM, whichever your browser records), for places that show animated avatars.' },
  { id: 'batch', title: 'Batch export', text: 'All 10 platform sizes for every uploaded photo (up to 6) in one ZIP.' },
  { id: 'presets', title: 'Saved presets', text: 'Save frame, colours, badge text and font as named presets on this device.' }
];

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
    a: 'No. Every tool that is free today stays free, at the same quality, with no watermark. Pro only adds extras to Profile Pic.'
  },
  {
    q: 'Do my photos leave my device with Pro?',
    a: 'No. Pro features run in your browser like the free ones. The only thing Pro sends is your license key, when you unlock it and for a quick check at most once a week.'
  },
  {
    q: 'What if Pro isn’t for me?',
    a: 'Ask within 14 days of buying and you get a full refund. The refunds page explains how.'
  }
];
