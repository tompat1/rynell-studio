// Every URL the site serves. Used by the app, the build-time pre-renderer and the sitemap.
// Paths: lowercase, hyphenated, no trailing slash (Cloudflare Pages redirects /x/ to /x).
import { TOOL_PAGES } from './toolPages';
import { GUIDES } from './guides';
import { PRO_FEATURES, PRO_FEATURE_GROUPS } from '../pro/proFeatures';
import { proPriceLabel } from '../config/site';
import { setSectionLookup } from './structuredData';

const proToolNames = PRO_FEATURE_GROUPS.map((g) => g.tool);
const listNames = (names) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0]);

export const HOME_ROUTE = {
  path: '/',
  kind: 'home',
  title: 'Rynell Studio · Free profile picture, image and GIF tools',
  description:
    'Free browser tools by Thomas Rynell: profile picture frames for 10 apps, image and PDF converters, a vector tracer and a GIF maker. No uploads, no sign-up.',
  priority: 1.0
};

export const CONTENT_PAGES = [
  {
    path: '/pro',
    kind: 'page',
    page: 'pro',
    title: 'Rynell Studio Pro · Extra features in every tool',
    // Made from proFeatures.js and the price, so it stays true as extras are added.
    description: `${PRO_FEATURES.length} extras for ${listNames(proToolNames)}, for a one-time ${proPriceLabel()}. No subscription, no account, and your files stay on your device.`,
    h1: 'Rynell Studio Pro',
    crumb: 'Pro',
    priority: 0.6
  },
  {
    path: '/about',
    kind: 'page',
    page: 'about',
    // Thomas approves this page before it goes live: remove `draft` to drop the banner.
    draft: true,
    title: 'About Rynell Studio · Free browser tools by Thomas Rynell',
    description:
      'Rynell Studio is a set of free, private creative tools by digital designer Thomas Rynell. Why they run in your browser and how Pro keeps them free.',
    h1: 'About Rynell Studio',
    crumb: 'About',
    priority: 0.5
  },
  {
    path: '/guides',
    kind: 'page',
    page: 'guides',
    section: 'guides',
    title: 'Guides · Profile pictures, image formats and file sizes',
    description:
      'Short, practical guides from Rynell Studio: profile picture sizes, open-to-work frames, when to vectorise a logo and why PDFs get so big.',
    h1: 'Guides',
    crumb: 'Guides',
    priority: 0.6
  },
  {
    path: '/terms',
    kind: 'page',
    page: 'terms',
    title: 'Terms of use · Rynell Studio',
    description: 'The terms for using the free tools on studio.rynell.org and for buying Rynell Studio Pro.',
    h1: 'Terms of use',
    crumb: 'Terms',
    priority: 0.2
  },
  {
    path: '/privacy',
    kind: 'page',
    page: 'privacy',
    title: 'Privacy · Rynell Studio',
    description:
      'What studio.rynell.org does with your data: the tools run in your browser, so your files stay on your device. Here is the full list of what is and isn’t sent.',
    h1: 'Privacy',
    crumb: 'Privacy',
    priority: 0.2
  },
  {
    path: '/refunds',
    kind: 'page',
    page: 'refunds',
    title: 'Refunds · Rynell Studio Pro',
    description: 'How refunds work for Rynell Studio Pro: ask within 14 days of purchase for a full refund, no questions asked.',
    h1: 'Refunds',
    crumb: 'Refunds',
    priority: 0.2
  }
];

export const NOT_FOUND_ROUTE = {
  path: '/404',
  kind: 'not-found',
  title: 'Page not found · Rynell Studio',
  description: 'That page doesn’t exist. The tools are one click away.',
  noindex: true
};

export const ROUTES = [HOME_ROUTE, ...TOOL_PAGES, ...CONTENT_PAGES, ...GUIDES];

const BY_PATH = new Map(ROUTES.map((r) => [r.path, r]));

export function normalizePath(pathname = '/') {
  let p = String(pathname || '/').split(/[?#]/)[0].toLowerCase();
  if (p.endsWith('/index.html')) p = p.slice(0, -'index.html'.length);
  else if (p.endsWith('.html')) p = p.slice(0, -'.html'.length);
  if (p.length > 1) p = p.replace(/\/+$/, '');
  return p || '/';
}

/** The route for a path, or the 404 route. */
export function findRoute(pathname) {
  return BY_PATH.get(normalizePath(pathname)) || NOT_FOUND_ROUTE;
}

export const routeByPath = (path) => BY_PATH.get(path) || null;

setSectionLookup((p) => BY_PATH.has(p));
