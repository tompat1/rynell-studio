// Clicks on Pro, checkout, tip and guide links, counted in one place so every such link on the
// site is covered, including the ones written in page copy.
import { PRO_CHECKOUT_URL, TIP_URL } from '../config/site';
import { guideSlug, track } from './analytics';

/** Where a "Go Pro" link sits. A `data-pro-cta` on or around the link wins over the page it's on. */
const proCtaLocation = (link, route) => {
  const marked = link.closest('[data-pro-cta]');
  if (marked) return marked.dataset.proCta;
  if (link.closest('.global-navbar, .mobile-menu-overlay')) return 'nav';
  if (link.closest('footer')) return 'footer';
  if (route.page === 'about') return 'about';
  return { home: 'home', tool: 'tool', guide: 'guide' }[route.kind];
};

/** Starts listening; returns the clean-up function. */
export function trackLinks(route) {
  const onClick = (event) => {
    const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
    if (!link) return;
    const href = link.getAttribute('href');
    if (PRO_CHECKOUT_URL && href === PRO_CHECKOUT_URL) track('pro_checkout_start');
    else if (TIP_URL && href === TIP_URL) track('tip_click');
    else if (/^\/pro(#|$)/.test(href)) track('pro_cta_click', { location: proCtaLocation(link, route) });
    else if (route.kind === 'guide' && link.closest('.page-try-it')) track('guide_cta_click', { guide: guideSlug(route.path) });
  };
  // Capture phase: counted even when the click removes the link from the page.
  document.addEventListener('click', onClick, true);
  return () => document.removeEventListener('click', onClick, true);
}
