# TRIM-NOTES.md — Rynell Studio Cleanup Log

## Lighthouse Scores (Before vs. After)

Measured against local production builds (`npm run build && npm run preview` at `http://127.0.0.1:4173/`) using headless Chrome Lighthouse CLI (`--only-categories=performance,accessibility,best-practices`).

| Metric / Category | Before Trim | After Trim | Delta |
|---|---:|---:|---:|
| **Performance** | **42** | **43** | **+1** |
| **Accessibility** | **76** | **83** | **+7** |
| **Best Practices** | **96** | **100** | **+4** |
| First Contentful Paint (FCP) | 1.5 s | 1.5 s | 0.0 s |
| Largest Contentful Paint (LCP) | 14.7 s | 6.8 s | **-7.9 s (2.1× faster)** |
| Total Blocking Time (TBT) | 6,910 ms | 530 ms | **-6,380 ms (13× faster)** |
| Console Errors on Load | 2 | **0** | **-2 (Clean)** |

### Baseline Console Errors Resolved
1. `ElevenLabs API error: 401 - This request exceeds your quota...` — eliminated by removing automatic TTS synthesis on load and defaulting voice to off.
2. `Failed to load resource: status 401` — eliminated with the same fix.

---

## Removed from the Public Site / Bundle

1. **Client-Side Admin & CMS Credentials (Phase 0):**
   - Removed `AdminCmsDrawer` and `AdminFloatingBar` from `src/App.jsx` so they are no longer shipped in the public bundle.
   - Removed `ADMIN_ACCOUNT`, `loginAsAdmin`, `admin@rynell.org` / `admin` password bypass, and client-side `isAdmin` elevation from `src/contexts/AuthContext.jsx`.
   - Removed hardcoded PIN bypass (`['admin', 'admin2026', 'rynell', 'rynelladmin', '1337']`) and hardcoded `'Authorization': 'Bearer admin'` publishing from `src/contexts/CmsContext.jsx`.
   - Removed the "Instant Login as Root Admin" shortcut box from `src/components/AccountDrawer.jsx`.
   - Removed hardcoded fallback ElevenLabs API key (`sk_75e69f09...`) from `src/services/elevenlabs.js`, `src/contexts/AudioContext.jsx`, and `src/components/Loader.jsx`.
2. **Dead / Placeholder Links (Phase 0):**
   - Removed dead `href="#"` social icon links in `Footer.jsx` and dead `#instagram`, `#x`, `#contact` anchors in `Navbar.jsx`.
3. **Preloader & Auto-Audio (Phase 1):**
   - Removed `<Loader />` and its 5-second "NEXT" gate / internal asset filename display from `src/App.jsx`.
   - Defaulted voice/audio to muted (`true`) with `try/catch`-wrapped `localStorage` persistence (`rynell_voice_muted`), and removed the voice toggle from the top nav.
4. **Commerce UI (Phase 1 — Feature-Flagged, Not Deleted):**
   - Hidden behind `ENABLE_COMMERCE = false` in `src/config/features.js`: `Shop`, `CartDrawer`, `CheckoutDrawer`, `AccountDrawer`, navbar Account & Cart icons, AI Studio guest sign-up nudge, and "Deluxe plans (149 SEK)" banner/modal.
5. **Four Separate Utility Sections Replaced by One Unified Tool (Phase 3):**
   - Unmounted `StudioConverter`, `StudioCompressor`, `StudioPdfCompressor`, and `JsonTransformer` from `src/App.jsx` and merged them into `src/components/ConvertAnything.jsx` (`#convert`) with **Image · PDF · Data** modes reusing all existing utility engines.
6. **Vendor/Model Jargon in Visible UI Copy (Phase 4):**
   - Stripped Cloudflare Workers AI, RunPod, Pruna, ESRGAN, FLUX, SDXL, Phoenix, MozJPEG, and pngquant from visible UI copy across Hero, Profile Pic, AI Studio, Convert Anything, and GIF Maker.

---

## Moved to `/_moved-to-rynell-org/`

Exported all removed agency/portfolio/editorial assets and copy to `/_moved-to-rynell-org/` with an inventory in `/_moved-to-rynell-org/README.md`:
- **Collections:** 6 plates (`collection_01..09.webp`) + copy
- **Ads / Campaigns:** 6 plates (`campaign_01..06.webp`) + copy
- **Services:** 4 images (`service_ai.png`, `service_branding.png`, `service_campaign.png`, `service_content.png`) + dark/light section backgrounds (`design_that_hits_clean*.webp`) + copy
- **Journal:** 3 images (`ai_fashion.png`, `brutalist_typography.png`, `neon_nights.png`) + copy
- **About Manifesto:** `studio_portrait.jpg` + manifesto copy

---

## Not Done / Deferred

- **Server-side `/admin` route for CMS:** Per Phase 0 ("If you can't do that safely, remove it from the public build and write down what you removed"), the CMS drawer was removed from the public bundle rather than building an unverified server-side auth system. The source files (`AdminCmsDrawer.jsx`, `AdminFloatingBar.jsx`) remain in the repo for future server-backed `/admin` migration if desired.

---

## Open Questions for Thomas

1. **ElevenLabs API Key Removed:** Removed `VITE_ELEVENLABS_API_KEY` from `.env`, `.env.example`, `src/services/elevenlabs.js`, and `src/contexts/AudioContext.jsx` so zero ElevenLabs credentials exist in the client bundle. If TTS is re-enabled later, proxy it server-side through the Cloudflare Worker.
2. **Real Social Links for Footer:** All dead `#` social links were removed. Share your real Instagram / LinkedIn / X URLs if you want them added next to `rynell.org` in the slimmed footer.
3. **Business Card Mockup (`service_branding.png`):** Moved to `/_moved-to-rynell-org/assets/services/service_branding.png` (and no longer shown on `studio.rynell.org`). Regenerate with real details before reusing on `rynell.org`.
4. **Hero Headline Choice:** Currently set to `FREE CREATIVE TOOLS. LOUD BY DESIGN.`, with your two alternatives (`MAKE IT LOUDER.` and `TOOLS WITH A BOLT IN THEM.`) left as a comment at the top of `src/components/Hero.jsx`.
5. **Voice Toggle in AI Studio:** Voice was removed from the top nav and defaulted to off. Let me know if you want an explicit opt-in voice button inside AI Studio or if voice narration can be retired completely now that About/Services/Journal moved to `rynell.org`.

---

## Acceptance Checklist Verification

- [x] **Passed** — No 1-click root login, passkey, or admin bypass anywhere in the public bundle (verified via grep on `dist/assets/*.js`).
- [x] **Passed** — No preloader. First meaningful paint immediately renders the Hero (`FREE CREATIVE TOOLS. LOUD BY DESIGN.`).
- [x] **Passed** — No sound plays without user action; voice defaults to muted and persists in `localStorage` with `try/catch`.
- [x] **Passed** — Nav shows exactly 5 items (`Profile Pic · AI Studio · Convert · GIF Maker · About`) plus `Let's talk` on one line at `1024 px`, `1280 px`, and `1440 px` with zero wrapping and zero clipping.
- [x] **Passed** — Mobile drawer (`390 px`) lists the same 5 items plus `Let's talk`.
- [x] **Passed** — Shop, cart, checkout, account, and paid-plan ("149 SEK" / Deluxe) UI are hidden when `ENABLE_COMMERCE = false`.
- [x] **Passed** — Collections, Ads, About, Services, and Journal are gone from the page; their assets and copy are saved in `/_moved-to-rynell-org/`.
- [x] **Passed** — One "Convert anything" tool (`#convert`) with Image, PDF, and Data modes replaces the four old sections; all formats (PNG, JPG, WebP, SVG trace, ICO, plus More formats disclosure: AVIF, GIF, APNG, JXL, SVGZ), Compress toggle, PDF compression, and JSON-to-CSV work.
- [x] **Passed** — Legacy anchors redirect on load and `hashchange` (`#pdf-compressor` → `#convert` PDF tab, `#collections` → `#made-by`, etc.).
- [x] **Passed** — Zero vendor or model names in visible UI copy (verified via live DOM text scan).
- [x] **Passed** — Zero placeholder contact details, fake numbers, or dead `#` social links on the live page.
- [x] **Passed** — Zero console errors on load (verified via both Lighthouse and headless Chrome CDP).
- [x] **Passed** — Lighthouse Performance (`42 → 43`) and Accessibility (`76 → 83`) both improved; Best Practices reached `100`.
- [x] **Passed** — Profile Pic (`1080×1080` canvas), AI Studio (4 clean modes), Convert anything (Image: `266 KB → 47.4 KB WebP`, PDF: `6.84 MB → 601 KB`, Data: JSON → CSV table & download), and GIF Maker (6 sample frames rendered) all verified end to end.

---

# Pass 2 (trim-2.md)

## GIF Maker: where files go (step 1)

**Finding: fully local. Nothing is uploaded.** Option 2 from trim-2.md applied.

- Files dropped or picked are turned into `blob:` URLs with `URL.createObjectURL` (`src/components/AnimatedGifMaker.jsx`, `processIncomingFiles`).
- ZIP (stored and deflate, via the browser's `DecompressionStream`) and TAR are unpacked in the browser by `src/utils/archiveExtractor.js`. 7z and RAR are rejected with an error.
- The GIF is encoded in the browser by `src/utils/gifEncoder.js`.
- No `fetch`, XHR, `FormData`, `sendBeacon` or WebSocket anywhere in GIF Maker or its utils. The Cloudflare worker (`execution/cloudflare_worker.ts`) has no GIF route; its only upload endpoint is `/api/cms/upload` for CMS media.
- The "deleted after 1 hour" countdown was a `setInterval` in the page that cleared the page's own state after 60 minutes. There was never a server copy to delete.
- The 200 MB limit is a real check in the code (`MAX_FILE_SIZE_BYTES`), so it stays, worded "Works with files up to 200 MB."

**Changes:**
- Removed "200MB Upload Capacity", "Ephemeral zero-retention vault" and the countdown copy.
- Added the same "Runs in your browser" badge as Convert (reuses the `convert-local-badge` class; the GIF section defines the same `--cv-green` values).
- Removed the 1-hour purge timer itself. It only existed to back the vault claim, and it would otherwise wipe a user's frames after an hour with a "privacy window expired" message. Blob URLs are still released when the section unmounts and on "Clear all".
- Hero subline left as "Everything runs right in your browser" — true for GIF Maker.

## AI Studio (step 6)

Not restored. The `ENABLE_AI_STUDIO` build-time flag (off unless the build environment sets `ENABLE_AI_STUDIO=true`; see "AI Studio flag is build-time" below) keeps it off the page, the nav, the footer and search. Its code is still in the repo, unused: `src/components/StudioLab.jsx`, `QwenStudio.jsx`, `StudioModelSelector.jsx`, `BeforeAfterSlider.jsx`, `PricingTable.jsx`, plus the AI routes in `execution/cloudflare_worker.ts`.

~~`src/App.jsx` still imports `StudioLab` statically~~. Now lazy-loaded; see "AI Studio lazy-loaded" below.

## What changed in Pass 2

| Step | Change | Commit |
|---|---|---|
| 1 | GIF Maker: vault, upload-capacity and countdown copy removed; "Runs in your browser" badge added; "Works with files up to 200 MB."; fake 1-hour purge timer removed | `a421d42` |
| 2 | Profile Pic: "Preview for 10 apps", "Exporting for LinkedIn · 1080 × 1080 px", "Ready · runs in your browser", "Upload up to 6 photos to compare"; every status notice rewritten in sentence case without `//`; mock Discord bio no longer uses `//` | `cd699ae` |
| 2 | GIF Maker: one formats line, "Try a demo:", "Reverse order", "Add images", "Clear all"; emoji removed from every label (demo titles, size presets, loop options, compression buttons, result actions); "Send to studio compressor" is now "Send to Convert" (it really hands the GIF to Convert); 7z/RAR errors no longer say "upload" | `cd699ae` |
| 2 | Follow-up: generate button showed `GENERATE ANIMATED GIF (… // CROSSFADE)` when a transition was set; now `· CROSSFADE` | `af59385` |
| 2 | Follow-up: Profile Pic workbench bar, notice and privacy note now use the body font. The heading font (Bebas Neue) has no lowercase, so sentence-case copy still rendered in capitals | `dbf66c2` |
| 3 | "Studio merch drop" demo replaced by "Studio portrait (6 frames)" (the Profile Pic sample portrait with a slow zoom). "Campaign edit" renamed "Studio brand (4 frames)"; its Merch Drop poster (`campaign_04`) and cup-mockup plate (`campaign_03`) swapped for the billboard (`campaign_05`) and van (`campaign_06`). Merch images stay in `src/assets/merch/` for the flagged-off Shop | `8e958ea` |
| 4 | Hero subline: sentence case, normal letter spacing, Poppins at 1.2rem (19.2 px) on desktop, 1.05rem (16.8 px) under 480 px, line-height 1.55. Headline unchanged | `e925658` |
| 4 | Follow-up: subline capped at 30rem so lines end before the logo art at 1280 and 1440 px | `ea44326` |
| 5 | Secondary hero button: "Convert a file" → `#convert` (no longer switches to `#ai-studio` when the flag is on) | `eed103c` |
| 6 | AI Studio left off and unused; see the AI Studio section above | `88c09b2` |

## How Pass 2 was verified

Production build (`npm run build && npm run preview`), headless Chromium.

- **GIF Maker end to end.** Each demo generated a valid GIF89a with the NETSCAPE2.0 loop block and the expected frame count: Studio portrait 6 frames (681×1024), Studio brand 4 (1024×1024), Pulse bolt 4 (122×150). Uploaded files: 3 PNGs → 3-frame GIF; a deflate ZIP of the same PNGs → identical 3-frame GIF; a plain (ustar) TAR → 3 frames. Crossfade on the portrait demo → 18 frames. Each result had a working `blob:` download link.
- **Nothing left the browser.** Zero non-GET or cross-origin requests during the whole GIF run.
- **Profile Pic export.** Uploaded a photo, downloaded the LinkedIn PNG (1080×1080), then the all-apps ZIP (10 PNGs, all 1080×1080). The exported image shows the portrait with the frame.
- **Hero.** Checked at 1024, 1280, 1440 and 390 px. No horizontal overflow.
- **Console.** Zero console errors or warnings on load and through every test run.

## Not done

- ~~Crash on undecodable images~~: fixed after Pass 2, see below.
- **Hero at 1024 px.** The logo art reaches the left half of the hero at this width and already sits under the headline. The subline's middle words overlap the edge of the art but stay readable thanks to the dark falloff and text shadow. Clearing it fully would mean moving or dimming the background image, which is a visual-identity change.

## Open questions (Pass 2)

1. ~~**Button labels in caps.**~~ Resolved: GIF Maker buttons moved to the body font (see below).
2. **Campaign plates as a demo.** Pass 1 moved Ads/Campaigns to `rynell.org`, but the "Studio brand" demo still uses four of those plates (no merch). Keep them, or switch to bolt-only and portrait-only demos?
3. ~~**Pulse bolt demo size.**~~ Resolved: the demo now defaults to a square 600×600 canvas (see below).
4. ~~**AI Studio in the bundle.**~~ Resolved: AI Studio is lazy-loaded (see below).
5. **Purge timer removed.** GIF Maker no longer clears itself after an hour. Confirm you're fine with that, since it was only there to back the vault claim.
6. **Sample photo names.** Profile Pic slots still show "STUDIO SAMPLE 01" and "STUDIO B&W 02" as photo names. They are names rather than helper text, so I left them.

## Acceptance checklist (trim-2)

- [x] **Passed:** hero claim and GIF Maker agree. GIF Maker is fully local; the hero says "Everything runs right in your browser" and GIF Maker shows "Runs in your browser". No network requests while building a GIF.
- [x] **Passed:** no "engine", "vault", "zero-retention" or `//` in visible copy. Checked with a live DOM text scan and by grepping visible strings, including the transition-state generate label that the default scan can't see.
- [x] **Passed:** no emoji labels in GIF Maker. The remaining glyphs are icon controls (✕ delete/dismiss, ◀ ▶ move, ⬇ download).
- [x] **Passed:** no merch images in any demo. `merch/*` imports and `campaign_03`/`campaign_04` removed from the presets.
- [x] **Passed:** hero subline is sentence case and readable at 1024, 1280, 1440 and 390 px (19.2 px desktop, 16.8 px mobile, 3–4 lines). See the note on 1024 px above.
- [x] **Passed:** secondary hero button says "Convert a file" → `#convert`.
- [x] **Passed:** GIF Maker works end to end with each demo and with uploaded PNGs, ZIP and TAR (including macOS-made TARs). Undecodable files are skipped with a message (see the crash fix below).
- [x] **Passed:** zero console errors on load.
- [x] **Passed:** `TRIM-NOTES.md` updated with this pass.

## Fix: GIF Maker crash on bad images (after Pass 2)

**Cause.** A file the browser can't decode (corrupt data, or a format like HEIC or PDF that the file picker allows but Chrome can't render) became a timeline frame. The live preview then called `ctx.drawImage` on the broken image, which throws `InvalidStateError` inside a `useEffect`. With no error boundary, React unmounted the whole app and the page went blank. macOS-made TARs triggered it too: `extractTarImages` ignored the entry type, so `PaxHeader/*.png` metadata records came through as fake PNGs.

**Fix:**
- `src/components/AnimatedGifMaker.jsx`: each incoming file or archive entry is test-decoded before it joins the timeline. Failures are dropped, their blob URLs released, and the user sees "Skipped a file this browser can’t open as an image: name.png." (up to 3 names, then "and N more"). Archive errors and skipped files share one notice. `drawFrameHelper` wraps `drawImage` in `try/catch` as a backstop.
- `src/utils/archiveExtractor.js`: TAR now takes only regular-file entries (typeflag NUL, `0` or `7`), skipping pax headers, long-name records, links and folders. ZIP and TAR both skip macOS `._*` files (ZIP already skipped `__MACOSX/`).
- `src/components/SectionErrorBoundary.jsx` (new), used in `src/App.jsx` around Profile Pic, Convert, GIF Maker and (when flagged on) AI Studio. If a tool crashes, only that section is replaced by a short message and a "Reload the page" button. The section keeps its `id`, so nav links still work.

**Verified** (production build, headless Chromium):
- A corrupt PNG is skipped with the message; the demo frames stay and the site stays up.
- A corrupt PNG plus two good ones gives 2 frames and a 2-frame GIF.
- A macOS `tar` archive gives 3 frames and a 3-frame GIF.
- A ZIP holding `__MACOSX/._*`, `._*` and a broken PNG gives the 2 real frames, with the broken one named in the notice.
- Forcing a crash inside GIF Maker shows the fallback, and Hero, Profile Pic and Convert keep working.
- The Pass 2 end-to-end run (all demos, PNG/ZIP/TAR uploads, the .7z error) and the Profile Pic exports all still pass. Zero window errors, zero console errors, no outbound requests.

## GIF Maker buttons in the body font (after Pass 2)

Settles open question 1. Every GIF Maker button that was set in Bebas Neue (caps only) now uses Poppins, like Convert's buttons: weight 600 (700 for the generate and download buttons), normal letter spacing. Covers the demo buttons, "Reverse order" and "Add images", "Clear all", playback controls, frame-delay presets, canvas size, fit, background and transition options, generate, download, "Send to Convert" and "Open in new tab".

- Labels rewritten in sentence case to match ("Fit source", "Cross-fade", "Generate animated GIF (6 frames · crossfade)", and so on). The leftover ⏳ emoji on "Composing GIF" is gone.
- Poppins is much wider than Bebas, so: generate 1.25rem → 1.05rem, download 1.35rem → 1.1rem; "Step back"/"Step next" → "⏮ Back"/"Next ⏭" (tooltips still say Previous/Next Frame); "Download animated .GIF" → "Download GIF" (the size badge sits beside it). Under 480 px the download label and badge stay on one line and the playback buttons get tighter padding.
- **Left as is:** the monospace pills (canvas size presets, tween count, tween speed, colour-reduction buttons) keep their technical monospace style and caps. Section headings and field labels ("ANIMATION CONTROLS", "FRAME FIT:") stay in Bebas as headings.
- **Checked** at 1280 and 390 px: no overflow, no clipped labels. Generate wraps to two centred lines at 390 px, and so do "Send to Convert" and "Open in new tab", which sit side by side. The end-to-end run and the bad-file tests still pass, with zero console errors.

## Pulse bolt demo defaults to a square canvas (after Pass 2)

Settles open question 3. The bolt SVGs have no fixed pixel size, so "Fit source" produced a 122×150 GIF. The Pulse bolt preset in `src/utils/gifSequencePresets.js` now sets `canvasSizeMode: 'square'`, and `handleLoadDemoSequence` applies each demo's preference. Demos without one go back to "Fit source", so a square canvas doesn't carry over into the next demo.

**Verified:** Pulse bolt → "Square 600×600" active, 600×600 GIF with 4 frames. Studio portrait → "Fit source", 681×1024. Studio brand → "Fit source", 1024×1024. Users can still pick any size after loading.

~~**Note:** frames 2–4 ran off the top and bottom.~~ Fixed, see "Pulse bolt stays in frame" below.

## Pulse bolt stays in frame (after Pass 2)

The bolt was cropped in two places:

1. **Inside the SVGs.** `src/assets/pulse_bolt_frame{1..4}.svg` already draw the pulse (bolt group at 0.91 / 1.10 / 1.24 / 1.02, rings up to rx 610 / ry 670), and that art overflowed the files' own `viewBox="0 0 1122 1376"`. The browser clipped it before GIF Maker drew it, which left straight cut edges. All four now use `viewBox="-159 -112 1440 1600"`: same centre (561, 688), covering the largest measured extent (frame 3: ±699 × ±778 units, glow included) plus a 20-unit margin. The artwork itself is unchanged, and the shared box keeps the frames aligned. These SVGs are used only by this demo.
2. **On top of that, the preset zoomed in again** (0.95 / 1.08 / 1.22 / 1.02). Since the pulse lives in the art, the preset now uses one scale, `0.95`, for every frame, and keeps the tilts (0°, −4°, 4°, −1°).

**Verified** on the generated 600×600 GIF: all four frames are fully inside the canvas, with no cut edges. The smallest clearance is 19 px (frame 2, top). The pulse runs from the small frame 1 bolt to the large frame 3 bolt (about +36%), as drawn in the art. The other demos are unaffected.

## AI Studio lazy-loaded (after Pass 2)

Settles open question 4. `src/App.jsx` no longer imports `StudioLab` statically. It creates `lazy(() => import('./components/StudioLab'))` only when `ENABLE_AI_STUDIO` is on, and renders it inside `Suspense` within the existing error boundary.

- **Flag off (live):** AI Studio's model list and copy are gone from `index-*.js`, which shrinks by about 0.75 kB. The rest of the component was already tree-shaken. The page loads only `index-*.js` and never requests the AI Studio chunk. `#ai-studio` still redirects to `#profile-pic`. Zero console errors.
- ~~**Note:** the bundler still writes `StudioLab-*.js` to `dist/assets/`.~~ Fixed: the flag is now build-time, so no AI Studio chunk is built while it is off (see below).
- **Flag on (checked in a scratch build, flag restored):** the page fetches `StudioLab-*.js` on load, and AI Studio renders with its nav link and no errors.
- `BeforeAfterSlider` stays in the main bundle because Convert uses it. "Deluxe" in the main bundle comes from the account context (`upgradeToDeluxe`, commerce), not AI Studio.

## AI Studio flag is build-time (after Pass 2)

`ENABLE_AI_STUDIO` is no longer edited in code. `vite.config.js` reads `ENABLE_AI_STUDIO` from `.env` or the build environment (`loadEnv`) and `define`s `__ENABLE_AI_STUDIO__` as a literal `true`/`false`. Only that boolean is injected; no other env values reach the app.

- **To turn AI Studio on:** set `ENABLE_AI_STUDIO=true` in `.env` locally, or in the hosting provider's build environment variables, then rebuild (or restart `npm run dev`). Unset or anything else means off. Documented in `.env.example`.
- `src/config/features.js` still exports `ENABLE_AI_STUDIO` (now `= __ENABLE_AI_STUDIO__`), so Navbar, Footer, Hero, search and the redirect map are unchanged. The lazy-import line in `src/App.jsx` reads `__ENABLE_AI_STUDIO__` directly: the bundler only removes the dynamic import when the condition is a literal in the same file, and an imported `const` isn't folded.
- ESLint knows the global (`eslint.config.js`). `npm run lint` passes.
- **Flag off (default):** `dist/` has no `StudioLab` chunk and no AI Studio text. `index-*.js` is 584.96 kB (was 585.58 kB). The page loads only `index-*.js`, `#ai-studio` redirects to `#profile-pic`, and there are zero console errors. The dev server works the same way.
- **Flag on (`ENABLE_AI_STUDIO=true`, scratch build):** `StudioLab-*.js` is built and fetched on load, and AI Studio renders with its nav link. Zero console errors.

## Vector section (standalone vector tool)

A new `#vector` section between Convert and GIF Maker brings back vector tracing on its own, without AI Studio. It runs entirely in the browser. Nav, footer, search (`vector`, `vectorize`, `png to svg`…) and the hero copy link to it; the old `#vectorine` anchor redirects there.

- `src/components/VectorTool.jsx`: the section. Two engines, Sharp trace (default) and Classic; six styles; per-engine fine-tune sliders; Auto-pick (traces with both, scores each against the source, keeps the winner); Vector / Compare / Original / SVG code views; zoom 50–400% with drag-to-pan; C flips engines in Compare; a colour panel to recolour or remove each colour layer; editable SVG code with a restore; copy SVG, download SVG, download PNG (2048 px).
- `src/utils/sharpTrace.js` and `src/utils/scoreSvg.js`: ported unchanged (types removed) from Vectorine (`~/proj/vectorine/src/lib`, live at vectorine.rynell.org). Sharp trace gives one smooth path per colour: the sample bolt traces to 5 paths and 47 KB, against about 1,100 paths and 260 KB with Classic.
- `src/utils/vectorize.js` (Classic, also used by Convert's "SVG (trace)" output): adds a `viewBox` so traced SVGs scale; snaps semi-transparent pixels to opaque or transparent, which stopped an orange logo on transparency tracing as brown; Black & white uses a fixed transparent/black/white palette, so black shapes are no longer 28% opaque.
- Convert's "SVG (trace)" output (and SVGZ from a raster, which traces first) now uses Sharp trace too, via `executeConversion` in `src/utils/converterEngine.js`. Its style chips map to the Sharp presets of the same name. The sample bolt PNG traces to 5 paths / 47 KB in Flat. Classic (`vectorize.js`) remains for the Vector section's Classic engine and AI Studio.

---

# Pass 3 (trim-3.md): Pro unlock, payments and SEO

Work log, filled in step by step. The summary, Lighthouse results and acceptance checklist are at the end of this section.

## Stack report (before any code)

- **Framework:** React 19 + Vite 8, plain JSX, no router. Until this pass, `index.html` had an empty `<div id="root">` and `src/main.jsx` rendered everything in the browser (client-only SPA).
- **Build and hosting:** `vite build` → `dist/`, deployed by Cloudflare Pages (project `rynell-studio`, Git-connected: every push to `main` deploys studio.rynell.org). The API worker `rynell-ai-gateway` (CMS, contact form) is deployed separately with `wrangler deploy`.
- **Rendering today:** client-only. The server sent an empty shell titled "Rynell Studio" with no description; unknown URLs returned the home page with status 200 (SPA fallback). `http` → `https` already redirects; there is no `www.studio.rynell.org`.
- **SEO rendering method chosen:** build-time pre-rendering with Vite's SSR build. After `vite build`, `scripts/prerender.mjs` renders every route with React `renderToString` and writes one static HTML file per page (title, description, canonical, OG/Twitter, JSON-LD, H1, copy, FAQ and links in the initial response). In the browser React renders the same page and then mounts the tool. A root `404.html` gives unknown URLs a real 404.
- **License check:** a Cloudflare Pages Function at `/api/license` (same project and origin as the site, deploys with every push, settings from the Pages environment).

## A1. Payment provider

- *Replaced by Polar on 2026-12-18; see "Payment provider switched to Polar" below.* Default provider: **Lemon Squeezy** (merchant of record, handles EU VAT). Paddle stays the alternative; `PAYMENT_PROVIDER` records the choice. Only Lemon Squeezy is wired up in code (license API); switching to Paddle would need a Paddle branch in `functions/api/license.js`.
- Product: one product, "Rynell Studio Pro", one-time payment, license keys on, activation limit set in the provider (suggest 3).
- Public settings live in `src/config/publicConfig.js` and are read from environment variables at build time (`vite.config.js` injects them as `__SITE_CONFIG__`): `PRO_PRICE_DISPLAY` (shows `TBD` until set), `PRO_CHECKOUT_URL`, `TIP_URL`, `ANALYTICS_*`, verification tags. Test → live is a change of `PRO_CHECKOUT_URL` (and of the store/product IDs if they differ), not code.
- All names are in `.env.example`; no values are committed.

## A2. How the unlock works

- **Checkout:** "Get Pro" is a link to the provider's hosted checkout (`PRO_CHECKOUT_URL`), opened in a new tab. No payment form on the site, no card data. While the URL is empty the button reads "checkout opens soon" and is disabled.
- **Key entry:** "I have a key" form in the Pro panel and on `/pro`; "Restore Pro" in the footer opens the panel at the key field (reads "Pro active" once unlocked).
- **Server check** *(now Polar, see below)*: `functions/api/license.js` (Cloudflare Pages Function, `POST /api/license`) calls Lemon Squeezy's License API (`activate`, `validate`, `deactivate`) and accepts a key only if it belongs to `LEMONSQUEEZY_STORE_ID` + `LEMONSQUEEZY_PRODUCT_ID`. It returns `valid` plus a reason code (`invalid`, `limit`, `unavailable`, `not-configured`) so the client can tell a definitive "no" from a network problem. A key for a different product is deactivated again at once, so it doesn't use up a slot.
- **On the device:** `src/pro/` (`ProContext`, `licenseStore`, `ProKeyForm`, `ProDialog`). The key and device ID are kept in `localStorage` (try/catch everywhere). Re-checked at most once every 7 days; only a definitive "invalid" removes Pro, so a network or server error never locks out a paying user.
- **Device limit:** the provider's activation limit is respected. When it's reached the user sees "This key is already active on the maximum number of devices…", and the Pro panel has "Remove Pro from this device", which frees the slot.
- **Tested** with `wrangler pages dev` against a local mock of the provider API (valid, unknown, malformed, other-product, limit-reached and provider-down keys; validate; deactivate), and in the browser: wrong key error, unlock, Pro survives reload, Pro survives an unreachable 7-day re-check, remove. The real API was also checked with a made-up key (`license_key not found.`). A purchase with a real test-mode key needs Thomas's store.

## A3. Pro features (Profile Pic only)

All five are built and working; nothing is marked "Coming soon".

| Feature | What it does | Where |
|---|---|---|
| Premium frames | Halftone burst, comic panel, neon outline, split two-tone. They use the existing colour pickers; halftone, comic and split also get an accent/second colour | `src/pro/premiumFrames.jsx` (`drawPremiumFrame`), called from `renderFrameToCanvas` |
| Premium badge fonts | Bangers, Anton, Bungee, Archivo Black. Self-hosted latin-subset WOFF2 files (14–24 KB each), loaded with `FontFace` only when someone picks one | `public/fonts/pro/` |
| Animated export | GIF (480 px, 30 frames, 60 ms, loops) using GIF Maker's `encodeFramesToAnimatedGif`. Video (720 px, about 6 s) via `MediaRecorder`: MP4 where the browser records it (Chrome, Safari), otherwise WebM. Motion: Pulse or Spin; only the frame moves, never the photo | `src/pro/animatedExport.js` |
| Batch export | Every uploaded photo (up to 6) × all 10 sizes in one ZIP, in `photo-N/` folders. Uses the existing `createZipArchive` | `exportBatchZip` in `LinkedInProfileMaker.jsx` |
| Saved presets | Named presets (frame, font, badge text, colours, sizes, border) in `localStorage`, at most 12 | `src/pro/presetStore.js` |

- **Font licences:** all four are SIL Open Font License 1.1, which allows embedding and self-hosting. The full licence texts ship next to the files in `public/fonts/pro/LICENSES.txt`.
- **Gating:** Pro looks pass through `frameSettings`, which falls back to the free frame and font when Pro isn't active. So a free export can never contain a Pro frame, even if Pro is removed mid-session. Pro controls stay visible with a PRO mark; for free users they open the Pro panel and change nothing.
- **Helpers:** the drawing helpers (`ensureHashtag`, `hexToRgba`, `drawCurvedText`, `drawRoundedRectPath`) moved unchanged to `src/utils/frameDrawing.js`. `drawCurvedText` gained optional font, outline and glow settings. Free frames render exactly as before.
- **Tested in Chrome:** each frame and font renders; a free user's click opens the panel and leaves the frame unchanged; a preset saves and applies. Exports: GIF 2.7 MB, 30 frames, loops; MP4 1.7 MB; batch ZIP of 20 PNGs for 2 photos. No console errors.

## A4. Free stays free

- **Free features:** every free feature is unchanged, at the same sizes and quality. The renderer still draws free frames with the same code (verified side by side before and after A3).
- **No watermark on any live tool.** The only watermark in the codebase is in AI Studio (`StudioLab.jsx`, "QWEN AI EDITED // ZERO EGRESS"), which isn't in the production build (`ENABLE_AI_STUDIO` is off, so the chunk isn't emitted).
- **Credit option:** "Add a small 'made with studio.rynell.org' credit" sits in Profile Pic's export bar. It's off by default and works the same for free and Pro. It's drawn as a small pill at the top of the ring, where every frame is solid colour, and it shows in the preview so people see what they'll get. It's Profile Pic only: the other tools output files (SVG, PDF, CSV, GIF) where adding text would change the user's content.
- **Pro visibility:** Pro features are visible with a small PRO mark (frame tabs, font chips, Saved presets, Pro exports). For free users, clicking one opens the Pro panel, which names the feature, lists what Pro includes, and shows the price, Get Pro and "I have a key". The control itself doesn't change.
- **No other upsell:** nothing opens on load, there are no timers, and nothing appears after an export. The panel opens only from a PRO-marked control or from "Restore Pro".
- **Old "Deluxe" commerce code:** `AuthContext`, `PricingTable`, `AccountDrawer` and the AI-model "0/5 • Upgrade" lock are all behind `ENABLE_COMMERCE = false` and unreachable. Left as is.

## A5. Pro and legal pages

- **Pages:** `/pro`, `/terms`, `/privacy` and `/refunds` are real URLs (route table in `src/site/routes.js`, pages in `src/pages/`), linked from the footer's new "Pro · Terms · Privacy · Refunds" row. All four carry the yellow **DRAFT — Thomas to review before going live** banner. Every fact only Thomas can supply is in visible [square brackets]: business name and address, VAT number, governing law, analytics provider, review date, what happens to keys if Pro ends, and confirmation of the 14-day window.
- **`/pro`:** what Pro adds, the price (`PRO_PRICE_DISPLAY`, now "Price TBD"), the free promise, Get Pro, "I have a key", a 6-question FAQ, and links to the legal pages. When Pro is active it shows the status and "Manage Pro" instead.
- **Privacy draft:** written against what the code actually does:
  - Local processing in all four tools, including GIF Maker's `blob:` URL handling from Pass 2.
  - Cloudflare hosting.
  - The contact form: fields, IP, 90-day KV copy, 1-hour rate-limit counter.
  - Lemon Squeezy as merchant of record, plus exactly what the license check sends (key plus device label, at most weekly).
  - Analytics: cookieless, provider TBD, and nothing collected until one is chosen.
  - What's in local storage, and no cookies.
  - It also says fonts are self-hosted. That's true after B6; until then the home page still loads Google Fonts.
- **Refunds draft:** 14 days, full refund, no reason needed, as suggested. Request by replying to the Lemon Squeezy receipt or via "Let's talk"; a refund disables the key.
- **Routing:** `App` now takes the path and renders the home page, a content page or a 404 page. Nav, hero and footer links point to `/#section`, so they work from any page and are still in-page jumps on the home page. The logo is now a real link home. The old hash redirects still run on the home page.

## A6. Tip link

- Reads `TIP_URL` at build time. While it's empty, nothing renders: no link and no empty space.
- When set, it shows "Buy me a coffee ↗" as a quiet text link after "Let's talk" in the About strip, and "Tip jar ↗" in the footer's Pro/legal row. Both open in a new tab.
- Verified with two builds: an empty `TIP_URL` renders no link; `TIP_URL=https://example.com/tip` shows both. The label is generic so it fits Ko-fi, Buy Me a Coffee, Stripe or PayPal; Thomas picks the service.

## B1. Real HTML before JavaScript

- **How:** `npm run build` now runs three steps:
  1. `vite build` (the browser bundle, as before);
  2. `vite build --ssr src/entry-server.jsx --outDir dist-ssr` (a renderer for Node);
  3. `node scripts/prerender.mjs`, which renders every route in `src/site/routes.js` with React's `renderToString` and writes `dist/<path>.html`, plus `dist/404.html`.
- **What's in each file:** its own `<title>`, meta description, canonical link, H1 and all page copy, inside `<div id="root" data-route="…">`. Cloudflare Pages serves `/pro` from `pro.html`, redirects `/pro/` and `/pro.html` to `/pro` (308), and serves `404.html` with a real 404 status for unknown paths. That also turns off the old "every URL returns the home page with 200" fallback.
- **Hydration:** the browser hydrates the pre-rendered HTML (`hydrateRoot`) when the page's `data-route` matches the URL; otherwise it renders fresh (for example in `npm run dev`). Anything that depends on the device renders the same as on the server during hydration and switches right after, with no mismatch:
  - the Pro state: a `useSyncExternalStore` license store whose server snapshot is "free";
  - the tools: `useIsClient`;
  - the footer year: `suppressHydrationWarning`.
  Uppercase paths are sent to the lowercase URL.
- **Tools:** tools run only in the browser. Each one is its own lazy chunk mounted through `ToolSlot`. The pre-rendered HTML has a placeholder that keeps the section id, so `/#convert` links work. Once a tool mounts, `settleHash` re-aligns a `/#section` target until the visitor scrolls. A Convert mode request made before Convert loads (old `#pdf-compressor`-style links) is kept by `utils/convertModeBus.js` and applied on mount.
- **Tested with `wrangler pages dev dist`** (same routing as Pages):
  - every route is 200 with its own H1;
  - `/nope` is a real 404;
  - `/pro/` and `/pro.html` give a 308 to `/pro`;
  - `/PRO` is forwarded to `/pro`;
  - no hydration warnings, including with Pro stored;
  - `/#pdf-compressor` opens Convert in PDF mode at the right scroll position.
- **Pages build:** confirmed on the live site after the 2026-12-18 deploy. Cloudflare Pages runs `npm run build` (output `dist`): the pre-rendered pages, sitemap and real 404 are served.

## B2. SEO pages

16 tool pages, each pre-rendered with its own title (39–56 characters), description (122–155 characters), one H1, and 175–285 words of original copy: an intro, three steps, "Good to know" notes and a visible FAQ. Each loads its tool in the right mode and links to 3–4 related pages plus home.

| Page | Tool and preset |
|---|---|
| `/profile-picture-maker`, `/linkedin-profile-picture-frame`, `/profile-picture-size`, `/remove-background-profile-picture` | Profile Pic |
| `/open-to-work-frame` | Profile Pic with the #OPEN TO WORK preset |
| `/hiring-frame` | Profile Pic with the #HIRING preset |
| `/convert` | Convert, image mode |
| `/svg-to-png`, `/webp-to-png` | Convert, PNG output |
| `/image-to-favicon` | Convert, ICO output |
| `/compress-image` | Convert, compression on |
| `/compress-pdf` | Convert, PDF mode |
| `/json-to-csv` | Convert, data mode |
| `/png-to-svg` | Vector, Flat colour style |
| `/jpg-to-svg` | Vector, Poster style |
| `/gif-maker` | GIF Maker |

Plus `/pro`, `/terms`, `/privacy` and `/refunds` (A5).

- **Uniqueness:** the highest word-triplet overlap between any two tool pages is 9% (png-to-svg vs jpg-to-svg; mostly shared headings). Each page targets a different job: logos vs photos, job seekers vs recruiters, guide vs maker.
- **Dropped `/images-to-gif`:** it would load the same tool, in the same mode, for the same intent as `/gif-maker` ("turn images into a GIF" is already that page's H1 and title). It couldn't have genuinely distinct copy, so a second page would compete with the first.
- **Kept `/webp-to-png`:** WebP is supported. Convert reads WebP (every current browser decodes it) and writes PNG.
- **`/png-to-svg` and `/jpg-to-svg` use Vector, not Convert:** trim-3 lists them under Convert, but Convert's SVG trace and Vector now use the same Sharp trace engine (pass 3 pre-work). Vector adds what those searchers need: style presets, Auto-pick, palette editing and a code view. Vector had no page of its own, so these two are its pages.
- **Guide page (`/profile-picture-size`):** the table lists what the tool really does for each app (crop shape, export size, frame scale). I could only find official numbers for Slack (512–1024 px, Slack's help centre); the rest come from third-party guides that disagree, so the page doesn't quote per-app upload limits.
- **Fixes made while writing true copy:**
  - Slack's export was 1080 × 1080, above Slack's documented 1024 × 1024 maximum. It's now 1024 × 1024; the other nine stay 1080. The ZIP is renamed `rynell-all-10-socials.zip`.
  - The "Remove background" button carried an "AI" label, but it's edge-colour sampling, so the label is removed. The page explains what the tool can and can't do.
- **Tool header on tool pages:** each tool's own home-page header (its big H2 and badge) is hidden there, so the page keeps one H1. Placeholders reserve each tool's measured height so nothing jumps when it mounts.
- **"Send to Convert":** GIF Maker hides the button on `/gif-maker`, because Convert isn't on that page.
- **Home anchors:** all old home anchors still work (B1).

## B3. Copy rules

- **True claims only:** audited the visible copy of the hero, the four tools, footer, nav and About strip for claims.
  - "Runs in your browser" (Convert, Vector, GIF Maker badges; Profile Pic kicker), "Your photos never leave this device" and the footer's "your files never leave your device" are all true: no tool sends files anywhere. Pro sends only the license key, and the copy says so.
  - Removed "AI" from Profile Pic's background removal (B2). It's edge-colour sampling.
  - Profile Pic no longer says "Upload" for adding photos (subtitle, add-photo button, its tooltip and two screen-reader labels), because nothing is uploaded. Pass 2 did the same in GIF Maker.
  - The "AI workflows" / "AI creative tooling" text in the phone mock-ups is sample bio text for the preview, not a claim about the tool.
- **Tone:**
  - New pages are written for the person's task first ("Got a logo only as a PNG?"). Keywords appear naturally in the title, H1 and first line, without stuffing.
  - Headings keep the brand voice (Bebas caps via CSS); body copy is sentence case.
  - UI labels inside the tools stay in their existing caps style.
- **Home H1:** "FREE CREATIVE TOOLS. LOUD BY DESIGN." stays. The keyword-led line is the home `<title>`, and each tool now has a keyword H1 on its own page.

## B4. Technical SEO

- **Canonical:** every indexable page has a self-referencing canonical (`https://studio.rynell.org/<path>`, with `/` for home). The 404 page has `noindex` and no canonical.
- **Sitemap:** `dist/sitemap.xml` is written at build time with 21 URLs (home, 16 tool pages, /pro and the three legal pages). `<lastmod>` is the date of the last git commit that touched that page's sources, falling back to the build date where git history isn't available. robots.txt allows everything except `/api/` and points to the sitemap.
- **Share images and tags:** each page has Open Graph and Twitter tags (`summary_large_image`) and its own 1200 × 630 share image at `/og/<page>.png`. The images are drawn at build time with `@resvg/resvg-js` (new dev dependency): bolt, page name in Bebas Neue, the studio's black card with a white border and orange offset shadow. Bebas Neue's TTF (OFL) and its licence are in `scripts/assets/`. About 90 KB per image.
- **`lang="en"`:** on every page.
- **404:** brand page with links to the four tools and home, served with a real 404 status (B1).
- **URLs:** lowercase and hyphenated. One style, no trailing slash: Cloudflare Pages answers `/pro/` and `/pro.html` with a 308 to `/pro`. Uppercase paths are forwarded to lowercase in the browser.
- **https and host:** http → https is already a 301 on the live site (Cloudflare "Always Use HTTPS"). Host is non-www: `www.studio.rynell.org` has no DNS record, so there's nothing to redirect. If Thomas ever adds one, it needs a redirect rule to the bare host.
- **Tested** under `wrangler pages dev`: sitemap.xml (`application/xml`), robots.txt and the share images return 200; tags verified in the HTML.

## B5. Structured data (JSON-LD)

- Built in `src/site/structuredData.js` and written into each pre-rendered page's `<head>` (`buildHead`). Only facts that are visible on the page.

| Page | JSON-LD |
|---|---|
| Home | `WebApplication` (MultimediaApplication, `operatingSystem: Any`, offer price 0) + `WebSite` |
| 16 tool pages | `WebApplication` (`DeveloperApplication` for `/json-to-csv`, otherwise MultimediaApplication; offer price 0) + `BreadcrumbList` + `FAQPage` (each page shows its FAQ visibly) |
| `/pro` | `Product` "Rynell Studio Pro" with an `Offer` + `BreadcrumbList` + `FAQPage` (the visible Pro FAQ) |
| `/terms`, `/privacy`, `/refunds` | `BreadcrumbList` |
| 404 | none |

- **Pro price:** the `Offer` gets a `price` only when `PRO_PRICE_AMOUNT` is set; until then it has the currency and no price, rather than a made-up price. No ratings or reviews anywhere.
- **Validated locally:** every block parses as JSON, the types per page match the table above, and the required fields are present. **Google's Rich Results Test can only be run against the live URLs** (it needs Google's own crawler). Thomas runs it after the next deploy: home, one tool page and `/pro`. Expected warning: `/pro`'s `Offer` has no `price` until `PRO_PRICE_AMOUNT` is set.

## B6. Speed and Core Web Vitals

- **Lazy tool code:** each tool is its own chunk (B1), loaded only on the pages that show it. On the home page a tool now **mounts when its section nears the screen** (`ToolSlot whenVisible`), and its chunk is prefetched while the browser is idle. Before, all four tools mounted at load, and Profile Pic alone cost about 4 s of main-thread time on a throttled phone. Any jump to a section mounts every tool first (`src/utils/toolMount.js`): a `/#hash` on load, a nav link or a search result. After that jump, `settleHash` re-aligns the target as the tools above it mount.
- **Images:** the hero is WebP with set width and height. Phones get a new 828 px version (51 KB instead of 203 KB) through `srcset`. The dark hero (the default theme) has `fetchpriority="high"`. The light hero only shows after the theme toggle, so it's `loading="lazy"` and isn't downloaded unless needed. Nothing else above the fold is lazy. Footer and hero bolt icons have width and height.
- **No layout shift:** the hero's "glint" shine animated `left`, which re-ran layout on every frame and caused all of the home page's CLS of 0.63. It now animates `transform` and looks the same.
- **Fonts:** Bebas Neue, Inter and Permanent Marker are self-hosted (`public/fonts/brand/`, latin and latin-ext subsets, `font-display: swap`), and Bebas Neue is preloaded. Google Fonts is gone. The Phosphor icon font CSS no longer blocks rendering: icons only appear inside the tools.
- **Accessibility fixes found by Lighthouse:**
  - names on the icon-only buttons (mobile menu open/close, drawer close buttons, GIF frame move/delete);
  - labels on the border-width slider, the GIF frame delay inputs and the preview scrubber;
  - `role="listitem"` around Profile Pic's "add photo" button;
  - 24 px minimum targets (photo remove, GIF frame buttons);
  - `inert` on the closed search drawer and mobile menu;
  - empty alt on decorative menu images;
  - on tool pages, Convert's and GIF Maker's H2 stay for screen readers, so the heading order stays valid under the page H1.
- **Bug fixed along the way:** the mobile menu links called `document.querySelector('/#convert')`, which throws. The jump still happened, but the menu stayed open over the page. The links are now native anchors that close the menu.

### Lighthouse (mobile, Lighthouse 12, local `wrangler pages dev dist`)

Before = the state at `523f78b` (after B4–B8, before these fixes). After = `f63bf21`. Local runs, simulated throttling; the live site will differ a little.

| Page | Performance | Accessibility | Best practices | SEO |
|---|---|---|---|---|
| `/` | 19 → **88** | 85 → **100** | 100 → 100 | 100 → 100 |
| `/profile-picture-maker` | 65 → **89** | 81 → **100** | 100 → 100 | 100 → 100 |
| `/convert` | 91 → **91** | 90 → **100** | 100 → 100 | 100 → 100 |
| `/gif-maker` | 91 → **91** | 78 → **100** | 100 → 100 | 100 → 100 |

Home: LCP 6.4 s → 3.8 s, TBT 2,860 ms → 0 ms, CLS 0.63 → 0. All targets (performance ≥ 85, accessibility ≥ 95, SEO 100, best practices ≥ 95) are met on all four pages.

## B7. Measurement

- **Analytics:** cookieless, and the provider is Thomas's choice. `ANALYTICS_PROVIDER` (`plausible`, `umami` or `cloudflare`) + `ANALYTICS_ID` add the provider's script to every pre-rendered page at build time. Nothing loads while they're empty, so there's no cookie banner and nothing to consent to.
- **Events** (`src/utils/analytics.js`, sent to Plausible or Umami; Cloudflare Web Analytics has page views only):
  - `Tool used` (once per tool per page view, on its first export);
  - `Export clicked` (tool + format: Profile Pic PNG, ZIP, GIF, video and batch; Convert image, PDF, PDF ZIP and CSV; Vector SVG and PNG; GIF Maker);
  - `Get Pro clicked` (with where it was clicked);
  - `License activated`.
  - Photo Editor: `tool_start` (first photo or project of a visit), `editor_layers` (`how`: all | pick, once each per photo) and `tool_export` (png | jpg | webp | project).
  Every event is also pushed to `window.__rsEvents`, so you can check them in the console before a provider is set.
- **Search Console / Bing:** `GOOGLE_SITE_VERIFICATION` and `BING_SITE_VERIFICATION` add the `google-site-verification` and `msvalidate.01` meta tags to every page. DNS verification also works and needs no code: add the TXT record each tool gives in Cloudflare DNS.
- **IndexNow:** with `INDEXNOW_KEY` set at build time, the build writes `/<key>.txt`. After a deploy, `npm run indexnow` submits the URLs changed by the latest commit (the newest `lastmod` in the sitemap) to `api.indexnow.org`; add `-- --all` to submit everything. Cloudflare Pages has no post-deploy hook for Git deploys, so it's a command to run (or a later GitHub Action), not automatic.

## B8. Internal links

- **Home:** a quiet link row under each tool section: Profile Pic (6 pages), Convert (7), Vector (PNG to SVG, JPG to SVG) and GIF Maker.
- **Footer** on every page: tool pages grouped as plain links under Profile Pic, Convert (including PNG/JPG to SVG, as trim-3 groups them) and GIF Maker, plus the Pro · Terms · Privacy · Refunds row.
- **Sub-pages:** each one links home (logo, breadcrumb, footer) and to 3–4 related pages (B2).

## B9. Later (ideas, not built)

- Swedish and Polish versions of the top pages (`/sv/…`, `/pl/…`) with `hreflang`. Profile Pic and the LinkedIn frames are the best candidates: less competition, and Thomas can write the copy. The route table and pre-render already support more routes; each language would need its own titles, descriptions and copy, not machine translation.
- One or two guides (for example "How to make your LinkedIn photo stand out"), only if Thomas wants to write them. They'd link to `/linkedin-profile-picture-frame` and `/profile-picture-size`.

## Payment provider switched to Polar (2026-12-18)

- **Why:** Lemon Squeezy closed new store sign-ups on 2026-11-16 and stops processing payments on 2027-03-31 ([announcement](https://www.lemonsqueezy.com/blog/saying-goodbye-to-lemon-squeezy)). No store had been created, so nothing to migrate. Its successor, Stripe Managed Payments, has no license keys. Paddle showed no built-in license keys either.
- **Polar** (polar.sh) is a merchant of record that handles EU VAT, pays out to sellers in Sweden (via Stripe), and has built-in license keys with activation limits. Thomas sells from **Sweden**.
- **Code:** `functions/api/license.js` now uses Polar's customer-portal license endpoints (`/v1/customer-portal/license-keys/validate|activate|deactivate`, no access token).
  - Activate first validates the key against `POLAR_BENEFIT_ID`, so a key for another product is rejected before it uses a device slot.
  - The device's Polar activation ID is stored as `instanceId`, so the client (`src/pro/`) is unchanged.
  - Same reason codes as before: `invalid`, `limit`, `unavailable`, `not-configured`. A 403 from Polar without "limit" (benefit has no activation limit) is reported as `not-configured`.
- **Settings:** `LEMONSQUEEZY_*` are gone; `POLAR_ORGANIZATION_ID`, `POLAR_BENEFIT_ID` and `POLAR_API_BASE` (sandbox) replace them. `PAYMENT_PROVIDER` defaults to `polar`. Going live is a settings change (Polar's sandbox is a separate environment).
- **Copy:** `/pro`, `/terms`, `/privacy` and `/refunds` name Polar. The legal drafts now assume a Swedish seller: Swedish law [to confirm], IMY as the data protection authority, and a Swedish organisation number in brackets. The DRAFT banners stay.
- **Tested** with `wrangler pages dev` against a local mock of Polar's API:
  - valid key, then validate, deactivate, and validate after removal;
  - unknown, other-product, revoked and malformed keys;
  - limit reached, benefit without a limit, and Polar down (validate and activate);
  - cross-origin call.

  In Chrome on `/pro`: a wrong key shows the error, a good key unlocks, Pro survives a reload, and "Remove Pro from this device" frees the slot. No console errors. A real sandbox purchase is in TODO-THOMAS.md.
- **About strip and site search:** now "Digital designer in Stockholm."

## Profile Pic: background removal with a person model (2026-12-18)

- **Why:** the old cut-out sampled the colours along the photo's edges and erased matching pixels. Hair or skin close to the wall colour was erased too (blotches in grey hair against a light wall).
- **Now:** Google's MediaPipe Selfie Segmenter (Apache 2.0, the 250 KB float16 model) finds the person. It runs in the browser.
  - The runtime is in `public/vendor/mediapipe/`, copied from `node_modules` by `scripts/copy-vendor.mjs` before every build and dev start, and not in git.
  - The model is `public/models/selfie_segmenter.tflite`, with its source, SHA-256 and licence in `public/models/README.txt`.
  - Both are served from studio.rynell.org and only fetched when someone first removes a background: about 4 MB over the network, then cached. The photo never leaves the device.
- **Code:** `src/utils/personSegmenter.js` builds the mask once per photo (cached), so the new **Edge softness** slider (0–100, replaces "Edge cutout sensitivity") only re-feathers the edge.
  - The edge sits at 68% confidence rather than 50%, which removes the thin halo of old background without clipping ears or hair.
  - If the model can't load or run, the old edge-colour method is used as a fallback.
- **Copy:** `/remove-background-profile-picture` now describes the model and its limits (one person works best; very fine flyaway hair gets a slightly soft edge).
- **Tested** on the production build (`wrangler pages dev`):
  - Chrome: the model loads only after the click, every request goes to our own site, removal takes 0.7 s, and the slider works.
  - WebKit at iPhone 14 size: the model runs (not the fallback), taking 4.7 s on the first, uncached run.
  - No console errors. Lighthouse on `/profile-picture-maker` is unchanged (89 / 100 / 100 / 100).

## Pass 3 summary and acceptance checklist

**Built:** Pro unlock with license keys (Lemon Squeezy, then switched to Polar) and a Pages Function check (A1–A2); five Pro features in Profile Pic, all working (A3); free stays free, with an optional credit (A4); `/pro` and three draft legal pages (A5); a tip link (A6); pre-rendered HTML for 21 indexable pages plus a real 404 (B1–B2); technical SEO, JSON-LD, speed work, analytics, verification, IndexNow and internal links (B3–B8).

**Pro and payments**
- [ ] Checkout opens the provider's hosted page in test mode; a test purchase issues a key. *Built; needs Thomas's test store.*
- [x] Pasting a valid test key unlocks Pro; an invalid key shows a clear error; "Restore Pro" works. *Tested against a mock of the provider API; a real test key needs the store.*
- [x] No secrets in client code or in the repo; `.env.example` lists the variable names.
- [x] Every Pro feature is working (none marked "Coming soon").
- [x] All features that were free before this pass still work free, at the same quality, with no watermark.
- [x] No upsell pop-ups on load or after export.
- [x] `/pro`, `/terms`, `/privacy` and `/refunds` exist, linked from the footer; drafts marked for Thomas's review.
- [x] The tip link is hidden while `TIP_URL` is empty.

**SEO**
- [x] Every B2 page (minus `/images-to-gif`, dropped and logged) exists with a unique title, description, H1 and copy, all in the HTML before JavaScript runs. *Checked by script over `dist/`: 21 unique titles and descriptions, one H1 each, canonical, `lang="en"`.*
- [x] Each tool page loads the tool in the right mode and it works there.
- [x] Canonicals, `sitemap.xml`, `robots.txt`, OG images, the 404 page and the redirects are in place.
- [ ] Structured data passes the Rich Results Test with no errors. *Valid locally; the live test is Thomas's.*
- [x] Lighthouse targets in B6 are met (table above).
- [x] Analytics events fire (`window.__rsEvents`); the Search Console and Bing verification slots are ready.
- [x] Zero console errors on every page. *All 22 routes loaded in headless Chrome: no errors and no hydration warnings. The only log line is the browser reporting the 404 status on the 404 page itself.*
- [x] `TRIM-NOTES.md` has the Pass 3 section.
