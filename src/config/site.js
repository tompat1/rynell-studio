// Runtime access to the public build-time config. __SITE_CONFIG__ is replaced with a literal
// object by Vite (vite.config.js) and by the pre-render build.
import { PUBLIC_CONFIG_DEFAULTS } from './publicConfig.js';

const injected = typeof __SITE_CONFIG__ !== 'undefined' ? __SITE_CONFIG__ : {};

export const SITE_CONFIG = { ...PUBLIC_CONFIG_DEFAULTS, ...injected };

export const SITE_URL = SITE_CONFIG.SITE_URL;
export const PRO_CHECKOUT_URL = SITE_CONFIG.PRO_CHECKOUT_URL;
export const CREDITS_CHECKOUT_URL = SITE_CONFIG.CREDITS_CHECKOUT_URL;
export const TIP_URL = SITE_CONFIG.TIP_URL;
/** The analytics service this build loads: 'plausible', 'umami', 'cloudflare', or '' for none. */
export const ANALYTICS_PROVIDER = SITE_CONFIG.ANALYTICS_ID ? (SITE_CONFIG.ANALYTICS_PROVIDER || '').toLowerCase() : '';
export const PAYMENT_PROVIDER = SITE_CONFIG.PAYMENT_PROVIDER;
export const PRO_PRICE_AMOUNT = SITE_CONFIG.PRO_PRICE_AMOUNT;
export const PRO_PRICE_CURRENCY = SITE_CONFIG.PRO_PRICE_CURRENCY || 'EUR';

/** "€7" from the amount and currency (two decimals only when the price has cents), or '' with no amount. */
const formatPrice = (amount, currency) => {
  const value = Number(amount);
  if (amount === '' || amount == null || !Number.isFinite(value)) return '';
  try {
    return new Intl.NumberFormat('en-IE', {
      style: 'currency',
      currency,
      minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
      maximumFractionDigits: 2
    }).format(value);
  } catch {
    return `${value} ${currency}`;
  }
};

const explicitDisplay = SITE_CONFIG.PRO_PRICE_DISPLAY && SITE_CONFIG.PRO_PRICE_DISPLAY !== 'TBD' ? SITE_CONFIG.PRO_PRICE_DISPLAY : '';
export const PRO_PRICE_DISPLAY = explicitDisplay || formatPrice(PRO_PRICE_AMOUNT, PRO_PRICE_CURRENCY);

/** Price label for UI copy, e.g. "€7". Set the price once, as PRO_PRICE_AMOUNT in publicConfig.js. */
export const proPriceLabel = () => PRO_PRICE_DISPLAY || 'Price TBD';

/** The price of a pack of AI credits, e.g. "€5". */
export const creditsPriceLabel = () => formatPrice(SITE_CONFIG.CREDITS_PRICE_AMOUNT, PRO_PRICE_CURRENCY);
