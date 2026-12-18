// Home page only (trim-3 B6): tools mount when their section comes near the screen.
// Any jump to a section (a /#hash on load, a nav link, search) mounts every tool at once,
// so the target lands in the right place once the sections above it have their real height.
let mountAll = typeof window !== 'undefined' && window.location.hash.length > 1;
const listeners = new Set();

export const shouldMountAll = () => mountAll;

export function mountAllTools() {
  if (mountAll) return;
  mountAll = true;
  listeners.forEach((fn) => fn());
}

export function onMountAll(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

if (typeof window !== 'undefined') window.addEventListener('hashchange', mountAllTools);
