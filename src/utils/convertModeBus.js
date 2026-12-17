// Asks Convert to switch mode. Convert is lazy-loaded, so a request made before it mounts is
// kept and read when it does.
let pending = null;

export function requestConvertMode(detail) {
  pending = detail;
  window.dispatchEvent(new CustomEvent('rynell:convert-mode', { detail }));
}

export const peekPendingConvertMode = () => pending;

export function clearPendingConvertMode() {
  pending = null;
}
