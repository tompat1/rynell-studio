# TODO — Thomas

What's left after trim-3. Everything here needs your accounts or your decisions. Most steps are values in **Cloudflare Pages → Settings → Environment variables**; they take effect on the next deploy. All variable names, with comments, are in `.env.example`.

## Start selling Pro

- [x] **1. Polar account** (sandbox done 2026-12-18: org "Rynell Studio", product "Rynell Studio Pro", licence-key benefit with 3 activations; live account set up 2026-12-19: product, License Keys benefit (prefix RS, 3 activations), checkout link; submitted for Polar review) (polar.sh, merchant of record, handles EU VAT). Sign up as a seller based in **Sweden**. Start in the **sandbox** (sandbox.polar.sh), which is a separate environment with its own IDs.
  - Check during sign-up that Polar/Stripe accepts your business type (individual / enskild firma, or a company).
  - Create the product "Rynell Studio Pro": one-time payment (no subscription).
  - Add a **License Keys** benefit to it, with an **activation limit** of about 3 devices. The limit is required: without one, Polar refuses activations and the site shows "Pro activation isn't set up correctly".
  - Create a checkout link for the product.
- [x] **2. Price** (€7 set 2026-12-18; €9 since 2026-12-28, €19 later) (suggested €5–9):
  - The price now lives in one place in the code: `PRO_PRICE_AMOUNT` (and `PRO_PRICE_CURRENCY`) in `src/config/publicConfig.js`. The label ("€9") is made from it, everywhere on the site and in the structured data. Change it there, and in Polar.
  - [ ] Delete `PRO_PRICE_DISPLAY` and `PRO_PRICE_AMOUNT` from the Cloudflare Pages variables: a value there wins over the code, so leaving them means the price is set in two places.
- [x] **3. Polar settings in Cloudflare** (sandbox values set on Production 2026-12-18; swap in the live checkout link, IDs and remove `POLAR_API_BASE` when going live):
  - build-time: `PRO_CHECKOUT_URL` = the checkout link (sandbox first);
  - Pages Functions (server-side): `POLAR_ORGANIZATION_ID`, `POLAR_BENEFIT_ID` (the License Keys benefit's ID), and `POLAR_API_BASE=https://sandbox-api.polar.sh` while testing.
- [x] **4. Test purchase in the sandbox.** (done 2026-12-18: buy, unlock, remove + restore, refund revokes the key; refunds return the VAT too. One unrefunded sandbox key is kept for testing.)
  1. Buy with a test card.
  2. Paste the key from the receipt email into "I have a key" and check that Pro unlocks.
  3. Check that "Restore Pro" in the footer works.
  4. Refund the test order in Polar and check that the key stops working (Pro locks at the next check, or right away when activating again). The refund page promises this.

  Then go live: set the live `POLAR_ORGANIZATION_ID`, `POLAR_BENEFIT_ID` and `PRO_CHECKOUT_URL`, and remove `POLAR_API_BASE`. No code change is needed.
- [x] **5. Payouts.** (done 2026-12-19: Revolut Pro EUR account via Stripe) Polar pays out (manually, when you request it) through a Stripe account linked to your bank, not to a card. Connect the bank account you want, e.g. Revolut. Check in Stripe's setup that it accepts that account (country and currency, SEK or EUR).
- [x] **4a. Your own owner key, to test Pro** (added 2026-12-20; done 2026-12-21: `PRO_OWNER_KEY` set as an encrypted Pages secret on Production with wrangler, saved in the macOS Keychain under "RYNELL_PRO_OWNER_KEY", production redeployed and the key validated on the live site. Step 5, the €0 test purchase, is still open). A key only you know that unlocks Pro on all your devices, without Polar. It lives only in Cloudflare, never in the site's code.
  1. Make one in Terminal: `echo RS-OWNER-$(openssl rand -hex 24)`. Keep it in your password manager.
  2. Cloudflare Pages → Settings → Environment variables → Production → add `PRO_OWNER_KEY` with that value, and press **Encrypt**. It works only from 24 characters up.
  3. Redeploy (or wait for the next push), then paste the key into "I have a key" on any browser.
  4. To revoke it, change or delete the variable: devices drop Pro at their next daily check.
  5. Once, also buy Pro for €0 with a one-use 100% discount code in Polar, to see what a buyer sees.
- [x] **5b. The checkout window** (added 2026-12-28; done 2026-12-29; "Get Pro" now opens Polar's form in a window on the site, `src/pro/CheckoutWindow.jsx`):
  1. Polar → Settings → Embedding: check that `studio.rynell.org` is listed. Add `localhost:4173` to try it on your computer.
  2. ~~Polar → Settings → Domains: verify the domain~~ (done 2026-12-19). For Apple Pay and Google Pay, `studio.rynell.org` has a line of its own under Settings → Embedding (added 2026-12-29): the automatic `*.rynell.org` is not enough, so keep it. Apple Pay shows in the window (checked in Safari on a Mac 2026-12-29). Someone logged in to Link sees their Link card first instead.
  3. ~~Upload the square product picture and logo~~ (done 2026-12-29).
  4. ~~Buy Pro once with a one-use 100% discount code~~ (done 2026-12-29: bought, and Pro unlocked).
- [x] **5c. Sell AI credits** (added 2026-12-29; done 2026-12-29). The buttons are live, and a test purchase put 150 credits on the key (30 became 180). **Not tried yet: a refund** (end of step 5). To hide the buttons: empty `CREDITS_CHECKOUT_URL` in `src/config/publicConfig.js`.
  1. Polar → Products → New product. Name: `150 AI credits`. One-time purchase, €5, tax the same way as Pro. **No benefits: not the license key**, or buyers get a second Pro key. Description:

     ```markdown
     150 extra AI credits for Rynell Studio Pro. Enough for 150 AI styles or 150 spots with AI fill in the Photo Editor, or any mix of the two: 5 times what Pro gives you in a month.

     You need Rynell Studio Pro. Buy them with the button in the Photo Editor or on the Pro page, so they end up on your key. They are added by themselves within a minute.

     They don't expire, and your 30 monthly credits are used first. One payment, no subscription. Full refund within 14 days if you haven't used any of them.
     ```
  2. Copy the product ID (⋯ on the product), and make a checkout link for it (Products → Checkout links). Give both to Claude: the ID goes in `wrangler.toml` as `CREDITS_PRODUCT_ID`. Neither is a secret.
  3. Polar → Settings → Webhooks → Add endpoint. URL `https://rynell-ai-gateway.thomasrynell.workers.dev/api/polar`, format Raw, events `order.paid` and `order.refunded`. Copy the secret (it is shown once), run `npx wrangler secret put POLAR_WEBHOOK_SECRET` in the project folder and paste it there. Don't paste it in a chat.
  4. The checkout link is `CREDITS_CHECKOUT_URL` in `src/config/publicConfig.js`.
  5. Buy a pack once with a one-use 100% discount code, and see that 150 credits show up in the editor. Then refund it in Polar if you can, and see that they go away.

  Refunds: a pack is only refunded if none of it was used. Ask Claude to look up the order, or see `execution/ai_credits.ts` (`/api/credits/order`). If an order has no Pro key on it, you get an email.
- [x] **5a. Update the Pro description in Polar** (added 2026-12-20; done 2026-12-25; done again 2026-12-28 with the Photo Editor and the €9 price; done again 2026-12-29 with batch product photos, AI styles, bigger and sharper, the brand kit with templates, and batch enhance; and once more 2026-12-29 with AI credits and the layer and text effects). Pro now has extras in all five tools, so the live product "Rynell Studio Pro" should list them. Paste this into the product's description (without `**`: Polar shows the stars). It matches the feature list in `src/pro/proFeatures.js`, so if Pro changes, update both. Check that "up to 3 browsers" still matches the License Keys activation limit.

  Short version, where Polar asks for one: "One-time unlock: extra features in Profile Pic, Photo Editor, GIF Maker, Convert and Vector. No subscription, no account."

  ```markdown
  A one-time unlock for extra features in every Rynell Studio tool. No subscription, no account. Everything that is free today stays free, at the same quality, with no watermark.

  €9 now, paid once. The price will go up to €19 later. Buy now and you keep Pro, with nothing more to pay.

  PROFILE PIC
  - Premium frame styles: halftone burst, comic panel, neon outline and split two-tone
  - Premium badge fonts: Bangers, Anton, Bungee and Archivo Black
  - Animated frames, saved as a GIF or a video (MP4 or WebM)
  - Batch export for several photos: all 10 platform sizes for up to 6 photos in one ZIP (one photo's 10 sizes stay free)
  - Saved presets for frame, colours, badge text and font
  - Backdrops behind the cut-out: gradient, spotlight, halftone or your own background blurred
  - Photo looks: black & white, duotone, warm, cool or punchy
  - A matching LinkedIn cover or X header in your frame colours and font

  PHOTO EDITOR
  - 30 AI credits every month, for AI styles and AI fill. They are yours alone, and a try that fails is free
  - AI styles: your picture redrawn as a game cover, manga, anime, cyberpunk, retro 80s, 60s hippie, 70s soul or pop comic, with a new background to match. Uses 1 AI credit
  - AI fill: redraw the space behind something you moved or removed with a bigger AI model. Uses 1 AI credit
  - Layer and text effects: drop shadow, halo, outline, sticker edge, pop shadow, 3D block, inner shadow and inner glow. Combine them, and set opacity, size, distance, angle and colour
  - Batch product photos: up to 50 at once, cut out and put on a clean background with a shadow, at the sizes Shopify, Amazon, Etsy, eBay and Instagram use, in one ZIP
  - Batch enhance: better light, colour and sharpness for up to 50 photos at once, in one ZIP. One photo at a time is free
  - Brand kit: your name, web address, logo, four colours and two fonts (also your own font files), saved on your device and used in everything you make in the editor
  - The template collection: eight designs, such as a sale, an event, a new product or a review, in five post shapes and in your brand. Headline and Quote are free
  - Bigger and sharper: a picture two or four times as big, or sharper at the same size, with detail drawn by AI on your device. No limit
  - Looks for one layer or only the background: black & white, duotone, warm, cool or punchy
  - Premium text fonts: Bangers, Anton, Bungee and Archivo Black
  - Every post shape at once: one design as a square, portrait, story, wide and link picture, in one ZIP

  GIF MAKER
  - Video export (MP4 or WebM), for places that take video but not GIFs
  - Captions over every frame, at the top or bottom, in five bold fonts
  - Video to GIF: an MP4, WebM or MOV clip becomes frames, with start, end, frame rate and width
  - Fit a size limit: Slack emoji, Discord emoji, Discord upload or your own, by shrinking colours, size and frames
  - Animated WebP and APNG: full colour and transparency, usually much smaller than GIF
  - A look and crop on every frame: B&W, duotone, warm, cool or punchy, plus zoom

  CONVERT
  - Batch image conversion: many images at once, same settings, one ZIP
  - Resize on export: longest side, exact size or a percentage
  - Keep under a file size: the best JPG or WebP quality that fits a limit like 500 KB
  - Images to one PDF: photos or scans as one multi-page PDF, on A4, Letter or fitted pages
  - PDF to images: every page as a PNG or JPG at 72, 150 or 300 DPI, in one ZIP

  VECTOR
  - Batch tracing: many images traced with the same settings, one ZIP of SVGs
  - Colour layers: each colour as its own aligned SVG, for screen printing and vinyl or laser cutters
  - Large PNG export at 4096 or 8192 px, for print
  - Outline mode: strokes only, with a line width, for cutters, plotters and line art
  - Smaller SVG: rounded numbers, merged same-colour shapes and less markup, with the bytes saved shown

  HOW IT WORKS
  After checkout you get a license key by email. Paste it into "I have a key" on studio.rynell.org and Pro unlocks in that browser. One key works on up to 3 browsers. Your files stay on your device, except with AI fill and AI styles, which send the photo or part of it to Cloudflare and ask first. Unlocking Pro sends the key and a device label, to check the key.

  Full refund within 14 days of buying.
  ```

## Legal pages

- [x] **6. Review `/terms`, `/privacy` and `/refunds`.** (done 2026-12-20: private individual trading as rynell, Smedvägen 8, 146 36 Tullinge; Swedish law; 14-day refunds; removed Pro features are replaced with something of similar value; DRAFT banners removed, also on /pro.) Fill in everything in [square brackets]:
  - business name, Swedish organisation number and address;
  - VAT number;
  - governing law (the drafts now say Swedish law);
  - ~~analytics provider~~ (done: Cloudflare Web Analytics);
  - review date;
  - what happens to keys if Pro ends;
  - confirmation of the 14-day refund window.

  Then remove the yellow "DRAFT" banners. Consider having a lawyer check them; they aren't legal advice.

## Small settings

- [x] **7. Tip jar (Polar):** (done 2026-12-19: "Buy me a coffee" product in the live account; its checkout link is set as `TIP_URL` on Production) in the live Polar account, add a second product, e.g. "Buy me a coffee".
  - Pricing: **pay what you want**, with a suggested amount (e.g. €3) and a minimum.
  - No benefit needed. Create a checkout link for it; success URL `https://studio.rynell.org/`.
  - Send Claude the checkout link to set as `TIP_URL`. Until then the tip links stay hidden: the footer and About strip "Tip jar", and the "Happy with it? Buy me a coffee" line under the downloads in Profile Pic, Convert, Vector and GIF Maker.
- [x] **8. Analytics:** (switched to Umami Cloud 2026-12-25: `ANALYTICS_PROVIDER=umami` and `ANALYTICS_ID=215f29ee-951c-4fe7-8752-eba25bbb2748` on Production; tool, export and Pro events are now sent, see `src/utils/analytics.js`. Before that: done 2026-12-20: Cloudflare Web Analytics, manual snippet; `ANALYTICS_PROVIDER=cloudflare` and `ANALYTICS_ID` set on Production; named on /privacy. Page views only: Cloudflare has no custom events, so the tool/export/Pro events are not sent.) pick Plausible, Umami or Cloudflare Web Analytics, all cookieless.
  - Set `ANALYTICS_PROVIDER` (`plausible`, `umami` or `cloudflare`) and `ANALYTICS_ID`.
  - Put the provider's name in the privacy page.

## Search engines

The site is already live.

- [x] **9. Verify the site** in Google Search Console and Bing Webmaster Tools. (Google done 2026-12-19: the rynell.org domain property, verified by DNS TXT, covers studio.rynell.org; sitemap submitted. Bing done 2026-12-20: https://studio.rynell.org/ added as its own site, verified by the meta tag `BING_SITE_VERIFICATION` on Production; the import only brought in https://rynell.org/. Fully done 2026-12-21: both verified, sitemap submitted in both, no Google token needed because the domain property covers the subdomain; IndexNow notified of all 33 URLs the same day.) Either:
  - add the DNS TXT record each one gives you in Cloudflare DNS; or
  - set `GOOGLE_SITE_VERIFICATION` and `BING_SITE_VERIFICATION`.

  Then submit `https://studio.rynell.org/sitemap.xml` in both.
- [x] **10. Rich Results Test** (passed 2026-12-20 on all three; the Pro offer now carries the 14-day refund as a MerchantReturnPolicy) (search.google.com/test/rich-results) on:
  - `https://studio.rynell.org/`;
  - one tool page, e.g. `/profile-picture-maker`;
  - `/pro`.

  The only expected warning: `/pro` has no price until step 2 is done.
- [x] **11. IndexNow:** (done 2026-12-20: `INDEXNOW_KEY` = `64069a8c2adc44b1ade2fb0abba7d7f8` set on Production, key file live at /64069a8c2adc44b1ade2fb0abba7d7f8.txt, all 21 URLs submitted, HTTP 202. Later: `INDEXNOW_KEY=64069a8c2adc44b1ade2fb0abba7d7f8 npm run indexnow` after a deploy.)
  1. Set `INDEXNOW_KEY` to any random string (for example from `uuidgen`).
  2. After the next deploy, run `npm run indexnow -- --all` once.
  3. After later deploys, run `npm run indexnow`. It sends only the changed pages.

- [ ] **12. Google Search Console, after the Photo Editor launch** (added 2026-12-29). All 36 pages were checked live the same day: they answer correctly, each has its own title, description and canonical address, and they load fast on a phone. What is left is telling Google about the new pages.
  1. **Sitemaps:** open the sitemap. It should say Success and 37 pages once the page about removing objects is live (36 before that). If it says fewer, submit `https://studio.rynell.org/sitemap.xml` again.
  2. **Request indexing** for the pages below: paste the address in the search field at the top, wait, and press Request indexing. Once per page; asking again doesn't make it faster. There is a daily limit, so carry on the next day if Google says stop.

     What Google said on 2026-12-25: 9 pages indexed, 24 not. No errors. 20 are only queued ("Upptäckt", never visited), and 4 were visited on December 26 but not added yet ("Genomsökt").

     Day 1, new pages:
     - [ ] `https://studio.rynell.org/photo-editor`
     - [ ] `https://studio.rynell.org/remove-object-from-photo`
     - [ ] `https://studio.rynell.org/product-photos`
     - [ ] `https://studio.rynell.org/enhance-photos`

     Day 1 or 2, visited but not added:
     - [ ] `https://studio.rynell.org/pro`
     - [ ] `https://studio.rynell.org/open-to-work-frame`
     - [ ] `https://studio.rynell.org/png-to-svg`
     - [ ] `https://studio.rynell.org/hiring-frame`

     After that, a few a day of the queued ones:
     - [ ] `https://studio.rynell.org/compress-pdf`
     - [ ] `https://studio.rynell.org/compress-image`
     - [ ] `https://studio.rynell.org/jpg-to-png`
     - [ ] `https://studio.rynell.org/image-to-favicon`
     - [ ] `https://studio.rynell.org/jpg-to-svg`
     - [ ] `https://studio.rynell.org/guides/png-vs-svg`
     - [ ] `https://studio.rynell.org/guides/why-is-my-pdf-so-big`

     Leave the rest to the sitemap. Terms, Privacy and Refunds never need it.
  3. **Indexing → Pages:** look at "Why pages aren't indexed". "Discovered" or "Crawled, currently not indexed" is normal for a site this new. Errors such as 404, redirect error or "Duplicate, Google chose different canonical" are not: send those to Claude.
  4. **Bing:** nothing to do by hand once IndexNow has been sent for the new pages (step 11).
- [ ] **13. Link from rynell.org:** the link goes to `http://studio.rynell.org`. Change it to `https://studio.rynell.org/`, and add one straight to the Photo Editor. Links from other places (LinkedIn, Instagram, a Product Hunt or AlternativeTo listing) help a new site more than anything on the pages.
- [ ] **14. Look at Performance in Search Console** in two to four weeks (mid to late January 2027). Sort by impressions: pages that are shown but not clicked need a better title, and searches without a page of their own are ideas for new ones.

## Optional later

- New pages for things the Photo Editor already does, each with its own words and example: cut out with a magnetic lasso, sticker edge or outline around a photo, text effects.
- A guide or two that link to the Photo Editor, Product photos and Enhance photos. None of the four guides do yet.
- Swedish and Polish versions of the top pages (Profile Pic, LinkedIn frames), with `hreflang`. Only if you want to write the copy.
- A short guide, e.g. "How to make your LinkedIn photo stand out", linking to the LinkedIn frame and profile picture size pages.
