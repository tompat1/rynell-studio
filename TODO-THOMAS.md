# TODO — Thomas

What's left after trim-3. Everything here needs your accounts or your decisions. Most steps are values in **Cloudflare Pages → Settings → Environment variables**; they take effect on the next deploy. All variable names, with comments, are in `.env.example`.

## Start selling Pro

- [ ] **1. Payment provider.** Confirm Lemon Squeezy (the code is built for it; Paddle would need extra work). Create the store and the product "Rynell Studio Pro", in **test mode** first:
  - one-time payment (no subscription);
  - license keys on;
  - activation limit about 3 devices.
- [ ] **2. Price** (suggested €5–9):
  - `PRO_PRICE_DISPLAY`: the label on the site, e.g. `€7`;
  - `PRO_PRICE_AMOUNT`: the number only, e.g. `7` (used for search engines);
  - `PRO_PRICE_CURRENCY`: defaults to `EUR`.
- [ ] **3. Provider settings in Cloudflare:**
  - `PRO_CHECKOUT_URL`: the hosted checkout link (test-mode link first);
  - secrets for the key check (Pages Functions): `LEMONSQUEEZY_STORE_ID`, `LEMONSQUEEZY_PRODUCT_ID`, `LEMONSQUEEZY_API_KEY`.
- [ ] **4. Test purchase.**
  1. Buy with a test card.
  2. Paste the key into "I have a key" and check that Pro unlocks.
  3. Check that "Restore Pro" in the footer works.

  Then swap `PRO_CHECKOUT_URL` for the live link. No code change is needed.

## Legal pages

- [ ] **5. Review `/terms`, `/privacy` and `/refunds`.** Fill in everything in [square brackets]:
  - business name and address;
  - VAT number;
  - governing law;
  - analytics provider;
  - review date;
  - what happens to keys if Pro ends;
  - confirmation of the 14-day refund window.

  Then remove the yellow "DRAFT" banners. Consider having a lawyer check them; they aren't legal advice.

## Small settings

- [ ] **6. Tip jar:** set `TIP_URL` to your Ko-fi or Buy Me a Coffee link. The link stays hidden until it's set.
- [ ] **7. Analytics:** pick Plausible, Umami or Cloudflare Web Analytics, all cookieless.
  - Set `ANALYTICS_PROVIDER` (`plausible`, `umami` or `cloudflare`) and `ANALYTICS_ID`.
  - Put the provider's name in the privacy page.

## Search engines

The site is already live.

- [ ] **8. Verify the site** in Google Search Console and Bing Webmaster Tools. Either:
  - add the DNS TXT record each one gives you in Cloudflare DNS; or
  - set `GOOGLE_SITE_VERIFICATION` and `BING_SITE_VERIFICATION`.

  Then submit `https://studio.rynell.org/sitemap.xml` in both.
- [ ] **9. Rich Results Test** (search.google.com/test/rich-results) on:
  - `https://studio.rynell.org/`;
  - one tool page, e.g. `/profile-picture-maker`;
  - `/pro`.

  The only expected warning: `/pro` has no price until step 2 is done.
- [ ] **10. IndexNow:**
  1. Set `INDEXNOW_KEY` to any random string (for example from `uuidgen`).
  2. After the next deploy, run `npm run indexnow -- --all` once.
  3. After later deploys, run `npm run indexnow`. It sends only the changed pages.

## Optional later

- Swedish and Polish versions of the top pages (Profile Pic, LinkedIn frames), with `hreflang`. Only if you want to write the copy.
- A short guide, e.g. "How to make your LinkedIn photo stand out", linking to the LinkedIn frame and profile picture size pages.
