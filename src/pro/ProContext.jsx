import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { callLicenseApi, deviceName, readLicense, REVALIDATE_AFTER_MS, writeLicense } from './licenseStore';
import { track } from '../utils/analytics';

const ProContext = createContext(null);

export const ProProvider = ({ children }) => {
  // Pre-rendered HTML has no storage (readLicense returns null there); the client renders over it.
  const [license, setLicense] = useState(() => readLicense());
  const [panel, setPanel] = useState(null); // null | { view: 'overview' | 'key', feature?: string }

  useEffect(() => {
    const stored = readLicense();
    if (!stored) return;

    // Re-check at most once every 7 days. Only a definitive "invalid" removes Pro;
    // network errors and server problems keep it unlocked.
    if (Date.now() - (stored.checkedAt || 0) < REVALIDATE_AFTER_MS) return;
    callLicenseApi({ action: 'validate', key: stored.key, instanceId: stored.instanceId })
      .then((res) => {
        if (res.valid) {
          const next = { ...stored, checkedAt: Date.now() };
          writeLicense(next);
          setLicense(next);
        } else if (res.reason === 'invalid') {
          writeLicense(null);
          setLicense(null);
        }
      })
      .catch(() => {});
  }, []);

  const activate = useCallback(async (rawKey) => {
    const key = String(rawKey || '').trim();
    if (!key) return { ok: false, message: 'Paste your license key first.' };
    let res;
    try {
      res = await callLicenseApi({ action: 'activate', key, instanceName: deviceName() });
    } catch {
      return { ok: false, message: 'Could not reach the license server. Check your connection and try again.' };
    }
    if (!res.valid) {
      return { ok: false, reason: res.reason, message: res.message || 'That key could not be activated.' };
    }
    const next = { key, instanceId: res.instanceId, activatedAt: Date.now(), checkedAt: Date.now() };
    writeLicense(next);
    setLicense(next);
    track('License activated');
    return { ok: true };
  }, []);

  // Frees this device's activation slot, so the key can be used on another device.
  const deactivate = useCallback(async () => {
    if (!license) return { ok: true };
    try {
      await callLicenseApi({ action: 'deactivate', key: license.key, instanceId: license.instanceId });
    } catch {
      return { ok: false, message: 'Could not reach the license server, so Pro is still active here. Try again when you are online.' };
    }
    writeLicense(null);
    setLicense(null);
    return { ok: true };
  }, [license]);

  // Stable, so effects that depend on them don't re-run when the license changes.
  const openPanel = useCallback((view = 'overview', feature) => setPanel({ view, feature }), []);
  const closePanel = useCallback(() => setPanel(null), []);

  const value = useMemo(
    () => ({ isPro: Boolean(license), license, activate, deactivate, panel, openPanel, closePanel }),
    [license, activate, deactivate, panel, openPanel, closePanel]
  );

  return <ProContext.Provider value={value}>{children}</ProContext.Provider>;
};

export const usePro = () => {
  const ctx = useContext(ProContext);
  if (!ctx) throw new Error('usePro must be used inside ProProvider');
  return ctx;
};
