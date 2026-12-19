// Device-local Pro state. No accounts: Pro lives on the device that holds the key.
// Every storage access is wrapped in try/catch (private mode, disabled storage).

const STORAGE_KEY = 'rynell_pro_v1';
export const REVALIDATE_AFTER_MS = 24 * 60 * 60 * 1000; // once a day

const listeners = new Set();
let cache; // undefined = not read yet

/** Reads storage; prefer the cached `getLicenseSnapshot` inside React. */
export const readLicense = () => {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const data = raw ? JSON.parse(raw) : null;
    return data && data.key && data.instanceId ? data : null;
  } catch {
    return null;
  }
};

export const writeLicense = (data) => {
  try {
    if (data) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage unavailable: Pro still works for this visit.
  }
  cache = data || null;
  listeners.forEach((fn) => fn());
};

// useSyncExternalStore plumbing. The server snapshot is "no license", so pre-rendered HTML
// always shows the free state and the browser switches to Pro right after hydration.
export const subscribeLicense = (fn) => {
  listeners.add(fn);
  const onStorage = (e) => {
    if (e.key === STORAGE_KEY) {
      cache = readLicense();
      fn();
    }
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(fn);
    window.removeEventListener('storage', onStorage);
  };
};
export const getLicenseSnapshot = () => {
  if (cache === undefined) cache = readLicense();
  return cache;
};
export const getServerLicenseSnapshot = () => null;

/** Short, human device label for the provider's activation list. */
export const deviceName = () => {
  try {
    const ua = navigator.userAgent;
    const browser = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
    const os = /iPhone|iPad/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Mac OS X/.test(ua) ? 'macOS' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : 'device';
    return `Rynell Studio · ${browser} on ${os} · ${new Date().toISOString().slice(0, 10)}`;
  } catch {
    return 'Rynell Studio device';
  }
};

export const callLicenseApi = async (payload) => {
  const resp = await fetch('/api/license', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await resp.json().catch(() => null);
  if (!data) throw new Error('unavailable');
  return data;
};
