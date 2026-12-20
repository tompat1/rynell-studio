// Privacy-friendly analytics events (no cookies). The provider script is added by the
// pre-rendered HTML only when ANALYTICS_PROVIDER and ANALYTICS_ID are set (see B7).
// Events tracked: "Tool used", "Export clicked", "Get Pro clicked", "License activated".
// "Export clicked" is also announced in the page as a `rynell:export` event, for the
// browser-only Pro note (src/pro/exportNudge.js). Nothing extra is sent anywhere.

export const track = (name, props) => {
  if (typeof window === 'undefined') return;
  try {
    // Kept for debugging and tests: window.__rsEvents lists every event this page sent.
    (window.__rsEvents = window.__rsEvents || []).push({ name, props: props || {}, at: Date.now() });
    if (name === 'Export clicked') window.dispatchEvent(new CustomEvent('rynell:export', { detail: props || {} }));
    if (typeof window.plausible === 'function') window.plausible(name, props ? { props } : undefined);
    else if (window.umami && typeof window.umami.track === 'function') window.umami.track(name, props);
    // Cloudflare Web Analytics has no custom events; page views only.
  } catch {
    // Analytics must never break a tool.
  }
};

// "Tool used" fires once per tool per page view, on the first real interaction.
const usedTools = new Set();
export const trackToolUsed = (tool) => {
  if (usedTools.has(tool)) return;
  usedTools.add(tool);
  track('Tool used', { tool });
};
