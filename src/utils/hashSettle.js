// Tools mount after the page loads and push sections down, so a /#section link can land in
// the wrong place. Each tool calls settleHash() once it mounts; it re-aligns the target until
// the visitor scrolls on their own or 5 s pass.
let userMoved = false;
const start = typeof performance !== 'undefined' ? performance.now() : 0;

if (typeof window !== 'undefined') {
  const mark = () => { userMoved = true; };
  ['wheel', 'touchmove', 'keydown', 'mousedown'].forEach((t) => window.addEventListener(t, mark, { once: true, passive: true }));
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
