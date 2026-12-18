// Tools mount after the page loads and push sections down, so a /#section link can land in
// the wrong place. Each tool calls settleHash() once it mounts; it re-aligns the target until
// the visitor scrolls on their own or 5 s pass. A new in-page jump (hashchange) restarts that
// window, because on the home page the tools above the target only mount after the jump.
let userMoved = false;
let start = typeof performance !== 'undefined' ? performance.now() : 0;

if (typeof window !== 'undefined') {
  const mark = () => { userMoved = true; };
  const watch = () => ['wheel', 'touchmove', 'keydown'].forEach((t) => window.addEventListener(t, mark, { once: true, passive: true }));
  watch();
  // mousedown only counts at load: a click on a nav link is not "scrolling away".
  window.addEventListener('mousedown', mark, { once: true, passive: true });
  window.addEventListener('hashchange', () => {
    userMoved = false;
    start = performance.now();
    watch();
  });
}

export function settleHash() {
  if (userMoved || performance.now() - start > 5000) return;
  const id = window.location.hash.slice(1);
  if (!id) return;
  requestAnimationFrame(() => {
    const el = document.getElementById(decodeURIComponent(id));
    if (el && !userMoved) el.scrollIntoView({ block: 'start' });
  });
}
