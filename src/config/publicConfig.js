// Public, build-time settings for studio.rynell.org (Pass 3).
//
// These are NOT secrets: they end up in the browser bundle and in the pre-rendered HTML.
// Each one is read from an environment variable of the same name at build time (see
// vite.config.js and scripts/prerender.mjs), so switching the payment provider from test
// mode to live mode is a change of environment variables on the host, not of code.
// Secrets (payment-provider IDs used for license checks, IndexNow key) live only in the
// Cloudflare Pages Function environment; see .env.example.

export const PUBLIC_CONFIG_KEYS = [
  'SITE_URL',
  'PAYMENT_PROVIDER',
  'PRO_PRICE_DISPLAY',
  'PRO_PRICE_AMOUNT',
  'PRO_PRICE_CURRENCY',
  'PRO_CHECKOUT_URL',
  'CREDITS_CHECKOUT_URL',
  'CREDITS_PRICE_AMOUNT',
  'TIP_URL',
  'ANALYTICS_PROVIDER',
  'ANALYTICS_ID',
  'ANALYTICS_SCRIPT_URL',
  'GOOGLE_SITE_VERIFICATION',
  'BING_SITE_VERIFICATION',
  'LINKEDIN_URL'
];

export const PUBLIC_CONFIG_DEFAULTS = {
  SITE_URL: 'https://studio.rynell.org',
  PAYMENT_PROVIDER: 'polar',
  // The Pro price: change it here and every label (Pro panel, its button, /pro) and the
  // structured data follow. Keep it in step with the product price in Polar.
  PRO_PRICE_AMOUNT: '9', // number only, e.g. 7 or 7.50
  PRO_PRICE_CURRENCY: 'EUR', // ISO 4217
  PRO_PRICE_DISPLAY: '', // optional override for the label; empty = made from the amount, e.g. "€7"
  PRO_CHECKOUT_URL: '', // hosted checkout link from the provider (test mode first)
  CREDITS_CHECKOUT_URL: 'https://buy.polar.sh/polar_cl_IBcmcUzaqA047w0eYP6NhPOKJMpQLVQgB0Lkd2FyXwS', // for a pack of AI credits; '' hides everything about buying them
  CREDITS_PRICE_AMOUNT: '5', // the price of a pack, in PRO_PRICE_CURRENCY. Keep it in step with Polar
  TIP_URL: '', // Polar pay-what-you-want checkout link; tip links are hidden while empty
  ANALYTICS_PROVIDER: '', // 'plausible' | 'umami' | 'cloudflare'
  ANALYTICS_ID: '', // Plausible domain, Umami website ID or Cloudflare beacon token
  ANALYTICS_SCRIPT_URL: '', // optional: the provider's script URL (Plausible's own per-site script, or a first-party proxy path)
  GOOGLE_SITE_VERIFICATION: '', // content of the google-site-verification meta tag
  BING_SITE_VERIFICATION: '', // content of the msvalidate.01 meta tag
  LINKEDIN_URL: '' // Thomas's LinkedIn profile URL, for the Person sameAs in the JSON-LD; left out while empty
};

/** Resolve the public config from an env object (process.env or Vite's loadEnv result). */
export const resolvePublicConfig = (env = {}) =>
  Object.fromEntries(
    PUBLIC_CONFIG_KEYS.map((key) => {
      const raw = env[key];
      const value = typeof raw === 'string' && raw.trim() !== '' ? raw.trim() : PUBLIC_CONFIG_DEFAULTS[key];
      return [key, key === 'SITE_URL' ? value.replace(/\/+$/, '') : value];
    })
  );
