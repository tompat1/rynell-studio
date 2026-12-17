/**
 * POST /api/license — Rynell Studio Pro license check (Cloudflare Pages Function).
 *
 * Body (JSON): { action: 'activate' | 'validate' | 'deactivate', key, instanceId?, instanceName? }
 * Response:    { valid: boolean, instanceId?: string, reason?: string, message?: string }
 *
 * Talks to the Lemon Squeezy License API server-side, so the browser never sees provider
 * settings. Keys are accepted only for the configured store and product
 * (LEMONSQUEEZY_STORE_ID, LEMONSQUEEZY_PRODUCT_ID, set in the Pages project environment).
 * Test-mode and live keys use the same endpoints, so going live is a config change.
 *
 * `reason` lets the client tell a definitive "no" (invalid, limit, not-configured) from a
 * temporary failure (`unavailable`), which must never lock out a paying user.
 */

const DEFAULT_API_BASE = 'https://api.lemonsqueezy.com';
const KEY_PATTERN = /^[A-Za-z0-9-]{8,64}$/;

const json = (status, data) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
  });

const callProvider = async (env, path, fields) => {
  const base = (env.LICENSE_API_BASE || DEFAULT_API_BASE).replace(/\/+$/, '');
  const resp = await fetch(`${base}/v1/licenses/${path}`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(fields).toString()
  });
  const data = await resp.json().catch(() => null);
  return { status: resp.status, data };
};

// Same store and product, so a key bought elsewhere can't unlock Pro.
const belongsToProduct = (env, meta) =>
  meta &&
  String(meta.store_id) === String(env.LEMONSQUEEZY_STORE_ID) &&
  String(meta.product_id) === String(env.LEMONSQUEEZY_PRODUCT_ID);

export async function onRequestPost({ request, env }) {
  const origin = request.headers.get('Origin');
  if (origin && new URL(origin).host !== new URL(request.url).host) {
    return json(403, { valid: false, reason: 'forbidden', message: 'Not allowed.' });
  }

  if (!env.LEMONSQUEEZY_STORE_ID || !env.LEMONSQUEEZY_PRODUCT_ID) {
    return json(503, { valid: false, reason: 'not-configured', message: 'Pro checkout is not live yet.' });
  }

  const body = await request.json().catch(() => null);
  const action = body?.action;
  const key = String(body?.key ?? '').trim();
  const instanceId = String(body?.instanceId ?? '').trim();

  if (!['activate', 'validate', 'deactivate'].includes(action)) {
    return json(400, { valid: false, reason: 'bad-request', message: 'Unknown action.' });
  }
  if (!KEY_PATTERN.test(key)) {
    return json(200, { valid: false, reason: 'invalid', message: 'That doesn’t look like a license key. Copy it from your receipt email.' });
  }
  if (action !== 'activate' && !instanceId) {
    return json(400, { valid: false, reason: 'bad-request', message: 'Missing device ID.' });
  }

  try {
    if (action === 'activate') {
      const instanceName = String(body?.instanceName || 'Rynell Studio device').slice(0, 100);
      const { status, data } = await callProvider(env, 'activate', { license_key: key, instance_name: instanceName });
      if (status >= 500 || !data) return json(502, { valid: false, reason: 'unavailable', message: 'The license server is not reachable. Try again in a minute.' });
      if (data.activated && belongsToProduct(env, data.meta)) {
        return json(200, { valid: true, instanceId: data.instance?.id });
      }
      if (data.activated) {
        // Valid key for a different product: free the slot again so it isn't wasted.
        await callProvider(env, 'deactivate', { license_key: key, instance_id: data.instance?.id || '' }).catch(() => {});
        return json(200, { valid: false, reason: 'invalid', message: 'That key is for a different product.' });
      }
      const error = String(data.error || '');
      if (/activation limit/i.test(error)) {
        return json(200, {
          valid: false,
          reason: 'limit',
          message: 'This key is already active on the maximum number of devices. Remove Pro on another device (Pro panel → “Remove Pro from this device”), then try again.'
        });
      }
      if (/expired|disabled/i.test(error) || /expired|disabled/.test(data.license_key?.status || '')) {
        return json(200, { valid: false, reason: 'invalid', message: 'This key is no longer active. Contact us if you think that is wrong.' });
      }
      return json(200, { valid: false, reason: 'invalid', message: 'That key wasn’t recognised. Check for typos and try again.' });
    }

    if (action === 'validate') {
      const { status, data } = await callProvider(env, 'validate', { license_key: key, instance_id: instanceId });
      if (status >= 500 || !data) return json(502, { valid: false, reason: 'unavailable' });
      const ok = Boolean(data.valid) && belongsToProduct(env, data.meta);
      return json(200, ok ? { valid: true } : { valid: false, reason: 'invalid' });
    }

    // deactivate: free this device's slot
    const { status, data } = await callProvider(env, 'deactivate', { license_key: key, instance_id: instanceId });
    if (status >= 500 || !data) return json(502, { valid: false, reason: 'unavailable' });
    return json(200, { valid: false, deactivated: Boolean(data.deactivated) });
  } catch {
    return json(502, { valid: false, reason: 'unavailable', message: 'The license server is not reachable. Try again in a minute.' });
  }
}

