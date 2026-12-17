# TRIM-NOTES.md — Rynell Studio Cleanup Log

## Lighthouse Scores (Before vs. After)

Measured against local production build (`npm run build && npm run preview` at `http://127.0.0.1:4173/`) using headless Chrome Lighthouse CLI.

| Metric / Category | Before Trim | After Trim | Delta |
|---|---:|---:|---:|
| **Performance** | **42** | _TBD_ | _TBD_ |
| **Accessibility** | **76** | _TBD_ | _TBD_ |
| **Best Practices** | **96** | _TBD_ | _TBD_ |
| First Contentful Paint (FCP) | 1.5 s | _TBD_ | _TBD_ |
| Largest Contentful Paint (LCP) | 14.7 s | _TBD_ | _TBD_ |
| Total Blocking Time (TBT) | 6,910 ms | _TBD_ | _TBD_ |
| Cumulative Layout Shift (CLS) | 0.056 | _TBD_ | _TBD_ |
| Console Errors on Load | 2 | _TBD_ | _TBD_ |

### Baseline Console Errors (Before Trim)
1. `Error synthesizing speech: Error: ElevenLabs API error: 401 - This request exceeds your quota...` — triggered automatically on load by audio/preloader narration.
2. `Failed to load resource: the server responded with a status of 401 ()` — network failure from the same ElevenLabs autoplay call.

---

## Planned Files & Sections Per Phase

- **Phase 0 (Security & broken things):** `src/contexts/AuthContext.jsx`, `src/contexts/CmsContext.jsx`, `src/App.jsx`, `src/components/Navbar.jsx`, `src/components/AccountDrawer.jsx`, `src/components/StudioLab.jsx`, `src/components/StudioModelSelector.jsx`, `src/components/Footer.jsx`, `src/services/elevenLabs.js` (prevent unprompted 401 console error), remove `AdminCmsDrawer` & `AdminFloatingBar` from public bundle, check business card image (`service_branding.png` / `collection_*`).
- **Phase 1 (Remove friction):** `src/App.jsx`, `src/contexts/AudioContext.jsx`, `src/config/features.js` (`ENABLE_COMMERCE = false`), `src/components/Navbar.jsx`, `src/components/StudioLab.jsx`, `src/components/StudioModelSelector.jsx`.
- **Phase 2 (New structure & moved content):** `/_moved-to-rynell-org/` (assets + copy + README), `src/App.jsx`, `src/components/Navbar.jsx`, `src/components/MadeByStrip.jsx`, `src/contexts/CmsContext.jsx`, `src/data/searchCatalog.js`, anchor redirect handler in `src/App.jsx`.
- **Phase 3 (Merge into "Convert anything"):** `src/components/ConvertAnything.jsx` (unified Image · PDF · Data modes reusing `converterEngine.js`, `imageCompressor.js`, `pdfCompressor.js`, `JsonTransformer` logic).
- **Phase 4 (Copy cleanup):** `src/components/Hero.jsx`, `src/components/LinkedInProfileMaker.jsx`, `src/components/StudioLab.jsx`, `src/components/StudioModelSelector.jsx`, `src/components/ConvertAnything.jsx`, `src/components/AnimatedGifMaker.jsx`, `src/components/MadeByStrip.jsx`.
- **Phase 5 (Slimmed footer):** `src/components/Footer.jsx`.

---

## Removed

_(Populated as phases complete)_

## Moved to `/_moved-to-rynell-org/`

_(Populated in Phase 2)_

## Not Done / Deferred

_(Populated if anything cannot be completed safely)_

## Open Questions for Thomas

_(Populated if anything in `trim.md` is ambiguous or needs real details)_
