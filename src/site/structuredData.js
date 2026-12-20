// JSON-LD for each page. Only facts that are visible on the page.
import { SITE_URL, PRO_CHECKOUT_URL, PRO_PRICE_AMOUNT, PRO_PRICE_CURRENCY } from '../config/site';
import { PRO_FAQ, PRO_FEATURES } from '../pro/proFeatures';
import { breadcrumbTrail } from './breadcrumbs';

// Set by routes.js once every route is known, so a hub that doesn't exist yet is skipped.
let sectionExists = () => true;
export const setSectionLookup = (fn) => { sectionExists = fn; };

const abs = (path) => (path === '/' ? `${SITE_URL}/` : `${SITE_URL}${path}`);

const AUTHOR = { '@type': 'Person', name: 'Thomas Rynell', url: 'https://rynell.org' };

const webApp = ({ name, path, description, category = 'MultimediaApplication' }) => ({
  '@context': 'https://schema.org',
  '@type': 'WebApplication',
  name,
  url: abs(path),
  description,
  applicationCategory: category,
  operatingSystem: 'Any',
  browserRequirements: 'Requires JavaScript and a current web browser',
  isAccessibleForFree: true,
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' },
  author: AUTHOR
});

const breadcrumbs = (route) => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: breadcrumbTrail(route, sectionExists).map((c, i, all) => ({
    '@type': 'ListItem',
    position: i + 1,
    name: c.name,
    ...(i < all.length - 1 ? { item: abs(c.path) } : {})
  }))
});

const faqPage = (items) => ({
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: items.map(({ q, a }) => ({
    '@type': 'Question',
    name: q,
    acceptedAnswer: { '@type': 'Answer', text: a }
  }))
});

// The /refunds page and the Pro FAQ: a full refund within 14 days, no reason needed, nothing to send back.
// The policy applies to every buyer; Google takes at most 50 countries, so this lists the EU/EEA and the
// largest other markets.
const REFUND_COUNTRIES = [
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU',
  'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'IS', 'LI', 'NO', 'CH', 'GB', 'US', 'CA', 'AU', 'NZ', 'JP'
];
const REFUND_POLICY = {
  '@type': 'MerchantReturnPolicy',
  applicableCountry: REFUND_COUNTRIES,
  returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
  merchantReturnDays: 14,
  returnFees: 'https://schema.org/FreeReturn',
  refundType: 'https://schema.org/FullRefund',
  merchantReturnLink: abs('/refunds')
};

const product = (route) => {
  const offer = {
    '@type': 'Offer',
    url: PRO_CHECKOUT_URL || abs(route.path),
    availability: 'https://schema.org/InStock',
    priceCurrency: PRO_PRICE_CURRENCY
  };
  // The price comes from PRO_PRICE_AMOUNT (publicConfig.js); with none, better a missing field than a made-up price.
  if (PRO_PRICE_AMOUNT && !Number.isNaN(Number(PRO_PRICE_AMOUNT))) offer.price = String(Number(PRO_PRICE_AMOUNT));
  offer.hasMerchantReturnPolicy = REFUND_POLICY;
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: 'Rynell Studio Pro',
    description: route.description,
    url: abs(route.path),
    image: `${SITE_URL}/og/pro.png`,
    brand: { '@type': 'Brand', name: 'Rynell Studio' },
    category: 'Software license',
    additionalProperty: PRO_FEATURES.map((f) => ({ '@type': 'PropertyValue', name: f.title, value: f.text })),
    offers: offer
  };
};

/** The JSON-LD objects for one route. */
export function structuredData(route) {
  if (route.kind === 'not-found') return [];
  if (route.path === '/') {
    return [
      webApp({ name: 'Rynell Studio', path: '/', description: route.description }),
      {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: 'Rynell Studio',
        url: abs('/')
      }
    ];
  }
  const out = [breadcrumbs(route)];
  if (route.kind === 'tool') {
    out.unshift(webApp({ name: `${route.h1} · ${route.appName}`, path: route.path, description: route.description, category: route.category }));
    if (route.faq?.length) out.push(faqPage(route.faq));
  }
  if (route.page === 'pro') {
    out.unshift(product(route));
    out.push(faqPage(PRO_FAQ));
  }
  return out;
}

export const jsonLdTags = (route) =>
  structuredData(route).map(
    (obj) => `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, '\\u003c')}</script>`
  );
