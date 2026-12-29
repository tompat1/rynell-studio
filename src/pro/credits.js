// AI credits (Pro). The gateway counts them (execution/ai_credits.ts); this asks for them and leads to a pack.
import { getLicenseSnapshot } from './licenseStore';
import { CREDITS_CHECKOUT_URL } from '../config/site';

export const GATEWAY = import.meta.env.VITE_CLOUDFLARE_WORKER_URL || 'https://rynell-ai-gateway.thomasrynell.workers.dev';

/** The form fields that say who asks. */
export const who = () => { const { key = '', instanceId = '' } = getLicenseSnapshot() ?? {}; return { key, instanceId }; };

/** { left, extra, each, renews, ref }: what is left of this month's credits and of the bought ones. Null when nobody knows. */
export const loadCredits = async () => {
  const body = new FormData();
  for (const [name, value] of Object.entries(who())) body.append(name, value);
  const answer = await fetch(`${GATEWAY}/api/credits`, { method: 'POST', body, signal: AbortSignal.timeout(15000) })
    .then((r) => (r.ok ? r.json() : null)).catch(() => null);
  return Number.isInteger(answer?.left) ? { extra: 0, ...answer } : null;
};

/** The checkout for a pack. `ref` is a scrambled form of the Pro key: Polar puts it on the order, and the gateway finds the key by it. */
export const packUrl = (ref) => {
  const url = new URL(CREDITS_CHECKOUT_URL);
  url.searchParams.set('reference_id', ref);
  return url;
};
