// JSON-LD for each page: one <script> with an @graph. Only facts that are visible on the page.
// The site-wide entities (WebSite, Person) are described in full on the home page and
// referenced by @id elsewhere. Google doesn't follow an @id to another page, so the Person is
// also included in full wherever it's the author (guides) or the subject (/about).
import { SITE_URL, SITE_CONFIG, PRO_CHECKOUT_URL, PRO_PRICE_AMOUNT, PRO_PRICE_CURRENCY } from '../config/site';
import { PRO_FAQ } from '../pro/proFeatures';
import { breadcrumbTrail } from './breadcrumbs';
import { plainText } from './richText';

// Set by routes.js once every route is known, so a hub that doesn't exist yet is skipped.
let sectionExists = () => true;
export const setSectionLookup = (fn) => { sectionExists = fn; };

const abs = (path) => (path === '/' ? `${SITE_URL}/` : `${SITE_URL}${path}`);

export const WEBSITE_ID = `${SITE_URL}/#website`;
export const PERSON_ID = `${SITE_URL}/#person`;

const website = () => ({
  '@type': 'WebSite',
  '@id': WEBSITE_ID,
  url: abs('/'),
  name: 'Rynell Studio',
  description: 'Free browser tools for profile pictures, photo editing, image conversion, vector tracing, PDF compression and GIFs.',
  inLanguage: 'en',
  publisher: { '@id': PERSON_ID }
  // No SearchAction: the site search is an overlay without a query URL.
});

const person = () => ({
  '@type': 'Person',
  '@id': PERSON_ID,
  name: 'Thomas Rynell',
  url: 'https://rynell.org/',
  jobTitle: 'Digital Designer',
  // LINKEDIN_URL is a public build setting (publicConfig.js); it's left out until it's set.
  sameAs: ['https://rynell.org/', SITE_CONFIG.LINKEDIN_URL].filter(Boolean)
});

const CATEGORY_BY_TOOL = {
  profile: 'DesignApplication',
  convert: 'UtilitiesApplication',
  vector: 'DesignApplication',
  gif: 'MultimediaApplication',
  editor: 'DesignApplication'
};

const FREE_OFFER = { '@type': 'Offer', price: '0', priceCurrency: 'EUR' };

const webApp = (route, extra = {}) => ({
  '@type': 'WebApplication',
  '@id': `${abs(route.path)}#app`,
  name: route.h1,
  url: abs(route.path),
  description: route.description,
  applicationCategory: CATEGORY_BY_TOOL[route.tool] || 'MultimediaApplication',
  operatingSystem: 'Any (runs in the browser)',
  browserRequirements: 'Requires JavaScript',
  isAccessibleForFree: true,
  offers: FREE_OFFER,
  creator: { '@id': PERSON_ID },
  isPartOf: { '@id': WEBSITE_ID },
  ...extra
});

const breadcrumbs = (route) => ({
  '@type': 'BreadcrumbList',
  itemListElement: breadcrumbTrail(route, sectionExists).map((c, i, all) => ({
    '@type': 'ListItem',
    position: i + 1,
    name: c.name,
    ...(i < all.length - 1 ? { item: abs(c.path) } : {})
  }))
});

// Built from the same list as the visible FAQ, so the two never drift apart.
const faqPage = (items) => ({
  '@type': 'FAQPage',
  mainEntity: items.map(({ q, a }) => ({
    '@type': 'Question',
    name: plainText(q),
    acceptedAnswer: { '@type': 'Answer', text: plainText(a) }
  }))
});

// /refunds and the Pro FAQ: a full refund within 14 days, no reason needed, nothing to send back.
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

// /pro: the free tools and the one-time Pro unlock, as two offers on one WebApplication.
const proApp = (route) => {
  const pro = {
    '@type': 'Offer',
    name: 'Rynell Studio Pro, one-time',
    url: PRO_CHECKOUT_URL || abs(route.path),
    availability: 'https://schema.org/InStock',
    priceCurrency: PRO_PRICE_CURRENCY,
    hasMerchantReturnPolicy: REFUND_POLICY
  };
  // The price comes from PRO_PRICE_AMOUNT (publicConfig.js); with none, better a missing field than a made-up price.
  if (PRO_PRICE_AMOUNT && !Number.isNaN(Number(PRO_PRICE_AMOUNT))) pro.price = String(Number(PRO_PRICE_AMOUNT));
  return webApp(route, {
    name: 'Rynell Studio',
    offers: [{ ...FREE_OFFER, name: 'Free tools' }, pro]
  });
};

const article = (route) => ({
  '@type': 'Article',
  '@id': `${abs(route.path)}#article`,
  headline: route.h1,
  description: route.description,
  author: { '@id': PERSON_ID },
  publisher: { '@id': PERSON_ID },
  datePublished: route.published,
  dateModified: route.modified || route.published,
  image: `${SITE_URL}/og/${route.path.slice(1)}.png`,
  inLanguage: 'en',
  mainEntityOfPage: abs(route.path),
  isPartOf: { '@id': WEBSITE_ID }
});

const pageNode = (route, type) => ({
  '@type': type,
  '@id': `${abs(route.path)}#page`,
  url: abs(route.path),
  name: route.h1,
  description: route.description,
  isPartOf: { '@id': WEBSITE_ID }
});

/** The @graph nodes for one route. */
export function structuredData(route) {
  if (route.kind === 'not-found') return [];
  if (route.path === '/') return [website(), person()];
  const graph = [];
  if (route.kind === 'tool') graph.push(webApp(route));
  if (route.page === 'pro') graph.push(proApp(route));
  if (route.page === 'about') graph.push({ ...pageNode(route, 'AboutPage'), mainEntity: { '@id': PERSON_ID } }, person());
  if (route.page === 'guides') graph.push(pageNode(route, 'CollectionPage'));
  if (route.kind === 'guide') graph.push(article(route), person());
  graph.push(breadcrumbs(route));
  const faq = route.page === 'pro' ? PRO_FAQ : route.faq;
  if (faq?.length) graph.push(faqPage(faq));
  return graph;
}

export const jsonLdTags = (route) => {
  const graph = structuredData(route);
  if (!graph.length) return [];
  const doc = { '@context': 'https://schema.org', '@graph': graph };
  return [`<script type="application/ld+json">${JSON.stringify(doc).replace(/</g, '\\u003c')}</script>`];
};
