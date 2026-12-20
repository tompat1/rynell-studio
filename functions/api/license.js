/**
 * POST /api/license — Rynell Studio Pro license check (Cloudflare Pages Function).
 *
 * Body (JSON): { action: 'activate' | 'validate' | 'deactivate', key, instanceId?, instanceName? }
 * Response:    { valid: boolean, instanceId?: string, reason?: string, message?: string }
 *
 * Talks to Polar's license key API (polar.sh, our merchant of record) server-side. Keys are
 * accepted only for the configured organization and license key benefit (POLAR_ORGANIZATION_ID,
 * POLAR_BENEFIT_ID, set in the Pages project environment), so a key for another product can't
 * unlock Pro. `instanceId` is Polar's activation ID: one per device, counted against the
 * benefit's activation limit.
 *
 * Uses Polar's customer-portal license endpoints, which are made for apps and need no access
 * token. Sandbox and live are separate Polar environments with their own IDs: going live means
 * changing POLAR_API_BASE (or removing it), the two IDs and PRO_CHECKOUT_URL. No code change.
 *
 * Owner key: PRO_OWNER_KEY (a secret, set only in Cloudflare) unlocks Pro on any number of
 * devices without asking Polar, for testing. It never appears in the site's code. Change or
 * delete the variable and the old key stops working at each device's next daily check.
 * It must be at least 24 characters, so a weak value can't be guessed.
 *
 * `reason` lets the client tell a definitive "no" (invalid, limit, not-configured) from a
 * temporary failure (`unavailable`), which must never lock out a paying user.
 */

const DEFAULT_API_BASE = 'https://api.polar.sh';
const KEY_PATTERN = /^[A-Za-z0-9_-]{8,100}$/;

const json = (status, data) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
  });

const callPolar = async (env, path, fields) => {
  const base = (env.POLAR_API_BASE || DEFAULT_API_BASE).replace(/\/+$/, '');
  const resp = await fetch(`${base}/v1/customer-portal/license-keys/${path}`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ organization_id: env.POLAR_ORGANIZATION_ID, ...fields })
  });
  const data = resp.status === 204 ? null : await resp.json().catch(() => null);
  return { status: resp.status, data };
};

const detailText = (data) => {
  const d = data?.detail;
  if (typeof d === 'string') return d;
  if (Array.isArray(d)) return d.map((x) => x?.msg || '').join(' ');
  return String(data?.error || '');
};

// A key is ours only if it validates against our benefit and is still granted.
const isOurGrantedKey = (env, data) =>
  Boolean(data) &&
  (!data.benefit_id || String(data.benefit_id) === String(env.POLAR_BENEFIT_ID)) &&
  (!data.status || data.status === 'granted');

// Polar answers 404 both for keys that never existed and for revoked or disabled ones
// (e.g. after a refund); only the detail text tells them apart.
const isNoLongerActive = (status, data) =>
  (status === 404 && /no longer active|revoked|disabled/i.test(detailText(data))) ||
  (status === 200 && ['revoked', 'disabled'].includes(data?.status));

const NOT_RECOGNISED = { valid: false, reason: 'invalid', message: 'That key wasn’t recognised. Check for typos and try again.' };
const NO_LONGER_ACTIVE = {
  valid: false,
  reason: 'invalid',
  message: 'This key is no longer active, for example after a refund. Contact us if that’s unexpected.'
};

const OWNER_KEY_MIN_LENGTH = 24;

// Constant-time comparison, so response timing gives nothing away about the owner key.
const isOwnerKey = async (env, key) => {
  const owner = String(env.PRO_OWNER_KEY || '').trim();
  if (owner.length < OWNER_KEY_MIN_LENGTH || !key) return false;
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([
    crypto.subtle.digest('SHA-256', enc.encode(owner)),
    crypto.subtle.digest('SHA-256', enc.encode(key))
  ]);
  const x = new Uint8Array(a);
  const y = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < x.length; i += 1) diff |= x[i] ^ y[i];
  return diff === 0;
};

const UNAVAILABLE = { valid: false, reason: 'unavailable', message: 'The license server is not reachable. Try again in a minute.' };

export async function onRequestPost({ request, env }) {
  const origin = request.headers.get('Origin');
  if (origin && new URL(origin).host !== new URL(request.url).host) {
    return json(403, { valid: false, reason: 'forbidden', message: 'Not allowed.' });
  }

  const body = await request.json().catch(() => null);
  const action = body?.action;
  const key = String(body?.key ?? '').trim();
  const instanceId = String(body?.instanceId ?? '').trim();

  if (!['activate', 'validate', 'deactivate'].includes(action)) {
    return json(400, { valid: false, reason: 'bad-request', message: 'Unknown action.' });
  }

  // The owner key works on any number of devices and never reaches Polar.
  if (await isOwnerKey(env, key)) {
    if (action === 'activate') return json(200, { valid: true, instanceId: `owner-${crypto.randomUUID()}` });
    if (action === 'validate') return json(200, { valid: true });
    return json(200, { valid: false, deactivated: true });
  }

  if (!env.POLAR_ORGANIZATION_ID || !env.POLAR_BENEFIT_ID) {
    return json(503, { valid: false, reason: 'not-configured', message: 'Pro checkout is not live yet.' });
  }
  if (!KEY_PATTERN.test(key)) {
    return json(200, { valid: false, reason: 'invalid', message: 'That doesn’t look like a license key. Copy it from your receipt email.' });
  }
  if (action !== 'activate' && !instanceId) {
    return json(400, { valid: false, reason: 'bad-request', message: 'Missing device ID.' });
  }

  try {
    if (action === 'activate') {
      // 1. Check the key belongs to Pro before using up a device slot.
      const check = await callPolar(env, 'validate', { key, benefit_id: env.POLAR_BENEFIT_ID });
      if (check.status >= 500 || check.status === 429) return json(502, UNAVAILABLE);
      if (isNoLongerActive(check.status, check.data)) return json(200, NO_LONGER_ACTIVE);
      if (check.status === 404 || (check.status === 200 && !isOurGrantedKey(env, check.data))) {
        return json(200, NOT_RECOGNISED);
      }
      if (check.status !== 200) return json(502, UNAVAILABLE);

      // 2. Activate this device.
      const label = String(body?.instanceName || 'Rynell Studio device').slice(0, 100);
      const { status, data } = await callPolar(env, 'activate', { key, label });
      if (status >= 500 || status === 429) return json(502, UNAVAILABLE);
      if (status === 200 && data?.id) return json(200, { valid: true, instanceId: data.id });
      if (status === 403 && /limit/i.test(detailText(data))) {
        return json(200, {
          valid: false,
          reason: 'limit',
          message: 'This key is already active on the maximum number of devices. Remove Pro on another device (Pro panel → “Remove Pro from this device”), then try again.'
        });
      }
      if (status === 403) {
        // The benefit has no activation limit set in Polar: a setup problem, not the buyer's fault.
        return json(503, { valid: false, reason: 'not-configured', message: 'Pro activation isn’t set up correctly yet. Please contact us.' });
      }
      if (status === 404) return json(200, NO_LONGER_ACTIVE);
      return json(502, UNAVAILABLE);
    }

    if (action === 'validate') {
      const { status, data } = await callPolar(env, 'validate', { key, activation_id: instanceId, benefit_id: env.POLAR_BENEFIT_ID });
      if (status >= 500 || status === 429) return json(502, { valid: false, reason: 'unavailable' });
      if (status === 200) return json(200, isOurGrantedKey(env, data) ? { valid: true } : { valid: false, reason: 'invalid' });
      // 404: unknown, revoked (e.g. refunded) or disabled key, or the activation was removed.
      if (status === 404) return json(200, { valid: false, reason: 'invalid' });
      return json(502, { valid: false, reason: 'unavailable' });
    }

    // deactivate: free this device's slot (204 on success)
    const { status } = await callPolar(env, 'deactivate', { key, activation_id: instanceId });
    if (status >= 500 || status === 429) return json(502, { valid: false, reason: 'unavailable' });
    return json(200, { valid: false, deactivated: status === 204 || status === 200 });
  } catch {
    return json(502, UNAVAILABLE);
  }
}
