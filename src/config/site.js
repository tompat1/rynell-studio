// Runtime access to the public build-time config. __SITE_CONFIG__ is replaced with a literal
// object by Vite (vite.config.js) and by the pre-render build.
import { PUBLIC_CONFIG_DEFAULTS } from './publicConfig.js';

const injected = typeof __SITE_CONFIG__ !== 'undefined' ? __SITE_CONFIG__ : {};

export const SITE_CONFIG = { ...PUBLIC_CONFIG_DEFAULTS, ...injected };

export const SITE_URL = SITE_CONFIG.SITE_URL;
export const PRO_PRICE_DISPLAY = SITE_CONFIG.PRO_PRICE_DISPLAY || 'TBD';
export const PRO_CHECKOUT_URL = SITE_CONFIG.PRO_CHECKOUT_URL;
export const TIP_URL = SITE_CONFIG.TIP_URL;
export const PAYMENT_PROVIDER = SITE_CONFIG.PAYMENT_PROVIDER;
export const PRO_PRICE_AMOUNT = SITE_CONFIG.PRO_PRICE_AMOUNT;
export const PRO_PRICE_CURRENCY = SITE_CONFIG.PRO_PRICE_CURRENCY || 'EUR';

/** Price label for UI copy: "€7" when set, otherwise "Price TBD". */
export const proPriceLabel = () => (PRO_PRICE_DISPLAY && PRO_PRICE_DISPLAY !== 'TBD' ? PRO_PRICE_DISPLAY : 'Price TBD');
