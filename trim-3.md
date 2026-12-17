# trim-3.md — Rynell Studio: Pro unlock, payments and SEO

Follow-up to trim.md and trim-2.md. Two goals in this pass:

- **Part A — Pro unlock:** a one-time payment that unlocks extras in Profile Pic. **Everything that is free today stays free.**
- **Part B — SEO:** give each strong tool and use case its own indexable page, so Profile Pic, the LinkedIn features, the converters and GIF Maker can each be found in Google, Bing and other search engines.

Same rules as before: keep the visual identity, commit after each step, and log anything unclear in `TRIM-NOTES.md` under "Open questions". **Before you start, report the site's stack** (framework, how it's built, where it's hosted) and how pages are rendered (static, server-side or client-only). Part B depends on that.

## Things only Thomas does

Don't do these. Prepare everything else, and list what is waiting on Thomas in `TRIM-NOTES.md`:

- Creating the payment-provider account, the product, and the API keys.
- Setting the final price.
- Verifying the site in Google Search Console and Bing Webmaster Tools.
- Approving the legal pages (terms, privacy, refunds) before they go live.

Never put API keys, secrets or webhook signing secrets in client code or in the repo. Use environment variables on the host and add their names (not values) to `.env.example`.

---

## Part A — Pro unlock

### A1. Payment provider

- Use a **merchant-of-record** provider, so the provider handles EU VAT. Default: **Lemon Squeezy**. Paddle is the alternative. Thomas confirms which one.
- Build everything in the provider's **test mode** first. Switching to live must be a config change, not a code change.
- Product: one product, **"Rynell Studio Pro"**, a **one-time payment** that issues a **license key**. No subscription.
- Price: keep it in config (`PRO_PRICE_DISPLAY`) and show `TBD` until Thomas sets it. Suggested range for Thomas to consider: €5–9.

### A2. How the unlock works

The tools run in the browser, so keep the unlock light:

1. The user clicks **"Get Pro"** and the provider's hosted checkout opens (overlay or new tab). Don't build your own payment form, and never handle card details.
2. After payment the provider shows and emails a license key.
3. The user pastes the key into an **"I have a key"** field on the site (also offer a "Restore Pro" link in the footer).
4. A small **serverless function** (on the existing host, for example a Cloudflare Worker or Netlify/Vercel function) checks the key with the provider's license API using the secret key from environment variables. It returns only `valid: true/false`.
5. If valid, store a flag and the key in `localStorage` (wrapped in try/catch) and unlock the Pro features. Re-check with the function at most once every 7 days. If the check can't reach the server, keep Pro unlocked; don't lock out paying users because of a network error.
6. Respect the provider's activation limit (for example 3 devices) and show a clear message when it's reached.

No user accounts and no sign-up. Pro lives on the device with the key.

### A3. What Pro unlocks (Profile Pic only, for now)

Build these as Pro-only. If a feature is too big for this pass, build the gating and the UI, mark the feature "Coming soon", and log it.

- **Premium frame styles:** at least 4 new ones in the brand style (for example halftone burst, comic panel, neon outline, split two-tone).
- **Premium badge fonts:** 3–4 display fonts for the badge text. Check that each font's licence allows embedding in a web tool and in exported images.
- **Animated frame export:** an animated version of the badge (subtle rotation or pulse) exported as GIF and MP4/WebM, for platforms that support animated avatars. Reuse GIF Maker's encoder where possible.
- **Batch export:** export all 10 platform sizes for every uploaded photo (up to 6) in one ZIP.
- **Saved presets:** save frame, colours, badge text and font as named presets, stored locally.

### A4. Free tier rules

- Everything that works free today keeps working free, with the same quality and resolution.
- No watermark on free exports.
- Add an **optional**, **off-by-default** "Add a small 'made with studio.rynell.org' credit" checkbox on exports. It's the same for free and Pro users.
- Pro features are visible but marked with a small **PRO** badge in the brand style. Clicking one opens a short panel: what Pro includes, the price, **"Get Pro"**, and **"I have a key"**.
- Upsell only there. No pop-ups on page load, no countdown timers, no nagging after export.

### A5. Pages the payment provider requires

Create simple pages in the site's style, linked from the footer:

- `/pro` — what Pro includes, the price, a short FAQ (one-time payment, how keys work, devices, refunds), the "Get Pro" button and the "I have a key" field.
- `/terms` — draft terms of sale.
- `/privacy` — a privacy policy that matches reality: which tools run locally, what GIF Maker does with files (from trim-2), what the payment provider collects, and the analytics used (see B7).
- `/refunds` — draft refund policy. Suggest 14 days, no questions asked.

Mark the drafts clearly: **"DRAFT — Thomas to review before going live"**. Thomas may want a lawyer to check them; they aren't legal advice.

### A6. Tip jar

Add a small **"Buy me a coffee"** link (Ko-fi or Buy Me a Coffee; Thomas will give the URL) to the About strip and the footer. Use a `TIP_URL` config value; hide the link while it's empty.

---

## Part B — SEO

### B1. Pages, not anchors

Search engines index pages, not `#anchors`. Every tool and key use case needs **its own URL**, with its own title, description, H1, intro copy and the tool loaded in the right mode. The home page stays as it is and links to them all.

**Every page must have real, server-rendered or pre-rendered HTML** with its title, meta description, H1 and main copy in the initial response, not only after JavaScript runs. If the site is a client-only single-page app today, add static pre-rendering (for example the framework's static generation, or a pre-render step at build time). Report which method you chose.

### B2. Page list

Each page: a unique `<title>` (under about 60 characters), a unique meta description (about 150 characters), one H1, 150–300 words of useful, original copy (what it does, how to use it in 3 steps, a short FAQ), the tool itself preloaded in the right mode, and links to 3–4 related pages. **No thin or copy-pasted pages.** If a page would only repeat another one, drop it and log why.

**Profile Pic**
| URL | H1 / focus |
|---|---|
| `/profile-picture-maker` | Free profile picture maker with frames and badges |
| `/linkedin-profile-picture-frame` | LinkedIn profile picture frame |
| `/open-to-work-frame` | Custom #OpenToWork frame (preset: #OPEN TO WORK) |
| `/hiring-frame` | #Hiring profile picture frame (preset: #HIRING) |
| `/profile-picture-size` | Profile picture sizes for LinkedIn, Instagram, TikTok, X and more (a guide page with the tool embedded) |
| `/remove-background-profile-picture` | Remove the background from a profile photo, in your browser |

**Convert anything**
| URL | Focus |
|---|---|
| `/convert` | Convert anything: images, PDFs and JSON |
| `/png-to-svg` | PNG to SVG (trace) |
| `/jpg-to-svg` | JPG to SVG |
| `/svg-to-png` | SVG to PNG |
| `/image-to-favicon` | Make a favicon (.ico) from an image |
| `/webp-to-png` | WebP to PNG (only if the tool supports it; otherwise drop the page) |
| `/compress-image` | Compress JPG, PNG and WebP images |
| `/compress-pdf` | Compress a PDF |
| `/json-to-csv` | JSON to CSV |

**GIF Maker**
| URL | Focus |
|---|---|
| `/gif-maker` | Make an animated GIF from images |
| `/images-to-gif` | Turn photos into a GIF (only if the copy can be genuinely different from `/gif-maker`; otherwise drop it) |

**Other**
- `/pro`, `/terms`, `/privacy`, `/refunds` from Part A.

Keep the old in-page anchors working on the home page.

### B3. Copy rules for SEO pages

- Write for people first: say what the tool does in the first sentence, in plain words.
- Use the phrase people search for naturally in the title, H1, first paragraph and one subheading. No keyword stuffing, no hidden text.
- Only claim what's true. "Runs in your browser" only on tools that really do (see trim-2).
- Keep the brand voice in headings; body copy is plain and readable, in sentence case.

### B4. Technical SEO

- `<link rel="canonical">` on every page, pointing to itself (no query strings).
- One `sitemap.xml` listing all indexable pages with `lastmod`. Generate it at build time.
- `robots.txt` that allows everything public, blocks nothing needed for rendering (CSS/JS), and points to the sitemap.
- Open Graph and Twitter card tags on every page, with a **1200 × 630 share image per page** in the brand style (bolt plus the page's tool name). Generate them at build time if possible.
- `lang="en"` on `<html>`.
- A proper 404 page in the brand style, returning a real 404 status.
- Clean, lowercase, hyphenated URLs. No trailing-slash duplicates: pick one style and redirect the other.
- Redirect `http` → `https`, and pick www or non-www and redirect the other.

### B5. Structured data (JSON-LD)

- Home and each tool page: `WebApplication` with name, description, URL, `applicationCategory: "MultimediaApplication"` (or `"DeveloperApplication"` for JSON to CSV), `operatingSystem: "Any"`, and `offers` with price `0`.
- `/pro`: `Product` with an `Offer` (price from config). Don't add ratings or reviews; there aren't any real ones yet.
- A `BreadcrumbList` on every sub-page.
- `FAQPage` markup only where the page shows that FAQ visibly. Google shows FAQ rich results only for a few kinds of sites, so this is a minor nice-to-have.
- Validate everything with Google's Rich Results Test and log the results.

### B6. Speed and Core Web Vitals

Page speed is a ranking factor and it matters for a tools site.

- Lazy-load heavy tool code: load a tool's scripts only on the page or section that uses it.
- Serve images as WebP/AVIF with set width and height (no layout shift). The hero image gets `fetchpriority="high"`; nothing else above the fold is lazy-loaded.
- Self-host the fonts with `font-display: swap` and preload the display font.
- Targets on mobile Lighthouse for the home page and three tool pages: performance ≥ 85, accessibility ≥ 95, SEO = 100, best practices ≥ 95. Log before and after.

### B7. Measurement

- Add **privacy-friendly analytics** with no cookies (Plausible, Umami or Cloudflare Web Analytics; Thomas picks). Then no cookie banner is needed. Use an `ANALYTICS_ID` config value.
- Track a few events only: tool used (per tool), export clicked, "Get Pro" clicked, license activated.
- Prepare the verification setup for Google Search Console and Bing Webmaster Tools (a meta-tag slot or DNS instructions). Thomas does the verification and submits the sitemap.
- Add **IndexNow** support (ping on deploy for changed URLs) so Bing and other participating engines pick up changes fast.

### B8. Internal links and the home page

- Under each tool section on the home page, add a short row of links to its sub-pages (for example under Profile Pic: "LinkedIn frame · #OpenToWork frame · Profile picture sizes").
- Expand the footer with the main tool pages, grouped (Profile Pic, Convert, GIF Maker) as plain links.
- Every sub-page links back to the home page and to 3–4 related pages.

### B9. Later (don't build now; list as ideas in TRIM-NOTES.md)

- Swedish and Polish versions of the top pages with `hreflang`. Thomas speaks both, which could be an easy edge in less crowded searches.
- A short guide or two (for example "How to make your LinkedIn photo stand out"), only if Thomas wants to write them.

---

## Acceptance checklist

**Pro and payments**
- [ ] Checkout opens the provider's hosted page in test mode; a test purchase issues a key.
- [ ] Pasting a valid test key unlocks Pro; an invalid key shows a clear error; "Restore Pro" works.
- [ ] No secrets in client code or in the repo; `.env.example` lists the variable names.
- [ ] Every Pro feature is either working or marked "Coming soon" and logged.
- [ ] All features that were free before this pass still work free, at the same quality, with no watermark.
- [ ] No upsell pop-ups on load or after export.
- [ ] `/pro`, `/terms`, `/privacy` and `/refunds` exist, linked from the footer; drafts are marked for Thomas's review.
- [ ] The tip link is hidden while `TIP_URL` is empty.

**SEO**
- [ ] Every page in B2 (minus any dropped and logged) exists with a unique title, description, H1 and copy, all present in the HTML before JavaScript runs.
- [ ] Each tool page loads the tool in the right mode and the tool works there.
- [ ] Canonicals, `sitemap.xml`, `robots.txt`, OG images, the 404 page and the redirects are all in place.
- [ ] Structured data passes the Rich Results Test with no errors.
- [ ] Lighthouse targets in B6 are met, or the gap is logged with a reason.
- [ ] Analytics events fire; the Search Console and Bing verification slots are ready.
- [ ] Zero console errors on every page.
- [ ] `TRIM-NOTES.md` has a "Pass 3" section: what was built, chosen methods, what's waiting on Thomas, open questions, and Lighthouse before and after.
