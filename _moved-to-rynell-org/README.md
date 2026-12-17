# Content Moved from `studio.rynell.org` → `rynell.org`

During the Rynell Studio trim (`trim.md` Phase 2), agency, portfolio, and editorial sections were removed from `studio.rynell.org` so the site focuses purely on being a free creative-tools hub. All assets and copy are preserved here for reuse on **rynell.org**.

## Moved Asset Folders (`_moved-to-rynell-org/assets/`)

- `collection/` — 6 visual archive plates (`collection_01.webp`, `collection_02.webp`, `collection_03.webp`, `collection_05.webp`, `collection_08.webp`, `collection_09.webp`)
- `campaigns/` — 6 commercial campaign plates (`campaign_01.webp` – `campaign_06.webp`)
- `services/` — 4 service showcase images (`service_ai.png`, `service_branding.png`, `service_campaign.png`, `service_content.png`) *(Note: `service_branding.png` contains placeholder business card details — regenerate with real details before publishing on rynell.org.)*
- `journal/` — 3 editorial header images (`ai_fashion.png`, `brutalist_typography.png`, `neon_nights.png`)
- `design_that_hits_clean.webp` & `design_that_hits_clean_light.webp` — Services section dark/light backgrounds
- `studio_portrait.jpg` — Studio portrait photo (also still used locally as the sample portrait in Profile Pic)

## Exported Copy

### About ("The Studio" Manifesto)
- **Label:** `ABOUT`
- **Headline:** `WE DON'T FOLLOW TRENDS. WE BUILD THEM.`
- **Subhead:** `THE STUDIO`
- **Body:**
  > Rynell Studio is a multi-disciplinary creative force specializing in aggressive, high-impact visual design. From conceptual branding to explosive campaign visuals and AI-driven asset generation, we deliver work that doesn't just look good—it hits hard. We operate at the bleeding edge of visual culture, blending raw human creativity with state-of-the-art AI tooling to deliver uncompromising aesthetics.

### Services
- **Label:** `SERVICES`
- **Headline:** `DESIGN THAT HITS`
- **Intro:** `Bold identity, campaign visuals and AI-powered assets — human taste.`
- **Component source:** `src/components/Services.jsx` (preserved in repo, unmounted from `App.jsx`)

### Collections
- **Label:** `COLLECTIONS`
- **Title:** `COLLECTIONS`
- **Description:** `Curated aesthetic archives. A rotating selection of our latest visual experiments and structural explorations.`
- **Component source:** `src/components/Collections.jsx` (preserved in repo, unmounted from `App.jsx`)

### Ads / Campaigns
- **Label:** `CAMPAIGN`
- **Title:** `ADS`
- **Description:** `Visual campaigns that break through the noise. Bold imagery, aggressive typography, and uncompromising art direction.`
- **Component source:** `src/components/Ads.jsx` (preserved in repo, unmounted from `App.jsx`)

### Journal
- **Label:** `JOURNAL`
- **Title:** `LATEST DISPATCHES`
- **Description:** `Transmissions from the bleeding edge of design culture. Thoughts on AI, brutalist architecture, and the future of merch.`
- **Component source:** `src/components/Journal.jsx` (preserved in repo, unmounted from `App.jsx`)

### Commerce / Shop (Feature-Flagged, Not Deleted)
- `Shop.jsx`, `CartDrawer.jsx`, `CheckoutDrawer.jsx`, `AccountDrawer.jsx`, `PricingTable.jsx`, and `src/assets/merch/` remain in the repo behind `ENABLE_COMMERCE = false` (`src/config/features.js`).
