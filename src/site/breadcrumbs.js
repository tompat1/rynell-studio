// One breadcrumb trail per page, used by the visible breadcrumb (PageShell) and the
// BreadcrumbList JSON-LD (structuredData.js), so the two always match.
// "Studio › Section › Page". A section's own hub page is two levels: "Studio › Convert".

export const SECTIONS = {
  profile: { name: 'Profile pictures', path: '/profile-picture-maker' },
  convert: { name: 'Convert', path: '/convert' },
  vector: { name: 'Vector', path: '/image-to-vector' },
  guides: { name: 'Guides', path: '/guides' },
  gif: null, // one page only: "Studio › GIF maker"
  editor: null
};

const STUDIO = { name: 'Studio', path: '/' };

/**
 * [{ name, path }], the last entry being the current page (path = its own).
 * `exists(path)` says whether a section hub is a real page, so a hub that hasn't been
 * built yet is left out instead of linking to a 404.
 */
export function breadcrumbTrail(route, exists = () => true) {
  if (!route || route.path === '/' || route.kind === 'not-found') return [];
  const here = { name: route.crumb || route.h1, path: route.path };
  const section = route.section ? SECTIONS[route.section] : null;
  if (!section || section.path === route.path || !exists(section.path)) return [STUDIO, here];
  return [STUDIO, section, here];
}
