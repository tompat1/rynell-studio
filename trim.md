# trim.md — Rynell Studio cleanup

Instructions for the agent working on **studio.rynell.org**. Read the whole file before you change anything. Work through the phases in order and commit after each one.

## Goal

The site grew from a brand POC into a mix of an agency site, a tools hub and a shop. Make it **one thing: a free creative-tools hub with a loud pop-art brand.** Agency and portfolio content moves to rynell.org.

**One-line positioning:** Free creative tools, loud by design. Most of them run right in your browser.

## Do not change

- The visual identity: the bolt mark, the halftone and splatter textures, the orange, blue and black palette, the condensed display type and the comic-badge section labels.
- The working logic of Profile Pic, AI Studio, the converters, the compressor, PDF Press and GIF Maker. This is a restructure and trim, not a rewrite.
- The fact that processing happens in the browser wherever it already does.

If a change would alter the look, stop and leave a note in `TRIM-NOTES.md` instead.

---

## Phase 0 — Security and broken things (do first)

1. **Admin/CMS panel.** The live page renders a CMS modal ("Restricted to admins") with an **"Instant 1-click root login"** button and a passkey field, all in the client bundle.
   - Remove the 1-click root login completely.
   - Make sure no admin credential, passkey or bypass is in client-side code. Search the repo for `root`, `passkey`, `admin`, `isAdmin` and any hard-coded secret.
   - If the CMS is needed, put it behind real server-side authentication on a separate route (for example `/admin`) and don't ship it in the public bundle. If you can't do that safely, remove it from the public build and write down what you removed in `TRIM-NOTES.md`.
2. **Console errors.** Load the page, list every console error and warning, and fix them or explain them in `TRIM-NOTES.md`.
3. **Placeholder content.** Remove or replace:
   - The business-card mockup with "Los Angeles, CA", "123.456.7890" and "hello@rynellstudio.com". Either regenerate it with real details (ask Thomas) or drop that image from the set.
   - Social links that point to `#instagram`, `#x` or `#contact` anchors. Link to the real profiles or remove them.
   - Any lorem ipsum or invented journal entries.

## Phase 1 — Remove friction

1. **Preloader.** Remove the full-screen preloader and its "NEXT" gate. If asset loading needs it, lazy-load the images instead. The internal file names it shows ("PRELOADING: …PNG") must never be visible to users.
2. **Voice/audio.** No sound plays unless the user starts it. Default the voice toggle to off and remember the choice in `localStorage` (wrap it in try/catch).
3. **Paid features.** Hide the **Shop, cart, checkout, account sign-up nudge and "Deluxe plans (149 SEK)"** behind a single feature flag, `ENABLE_COMMERCE = false`. Don't delete the code. Free-use limits on AI Studio stay, but the copy must not promise paid plans while commerce is off.

## Phase 2 — New structure

### Sitemap (single page, anchor sections)

| Order | Section id | Nav label | Source |
|---|---|---|---|
| 1 | `#top` | (logo) | New hero (replaces "Campaign System" intro) |
| 2 | `#profile-pic` | Profile Pic | Existing `#profile-photo-maker` |
| 3 | `#ai-studio` | AI Studio | Existing `#studio-lab` |
| 4 | `#convert` | Convert | **Merged ("Convert anything"):** `#converter-tools` + `#image-compressor` + `#pdf-compressor` + `#json-lab` |
| 5 | `#gif` | GIF Maker | Existing `#gif-maker` |
| 6 | `#made-by` | About | **New**, small strip replacing About, Services, Collections, Ads and Journal |
| — | footer | — | Slimmed |

Keep redirects for the old anchors: on load, map `#studio-lab` → `#ai-studio`, `#profile-photo-maker` → `#profile-pic`, and `#converter-tools`, `#image-compressor`, `#pdf-compressor` → `#convert` (open the right tab), and `#json-lab` → `#convert` with the Data mode open. Map every removed anchor (`#collections`, `#shop`, `#ads`, `#about`, `#journal`) to `#made-by`.

### Remove from this site

- **Collections, Ads, About ("We don't follow trends…"), Services, Journal, "Full catalog" and "Full archive" drawers:** remove them from studio.rynell.org. Before deleting anything, export the images and copy to `/_moved-to-rynell-org/` with a short README listing them, so Thomas can reuse them on rynell.org.

### Navigation

- Top nav: **Profile Pic · AI Studio · Convert · GIF Maker · About**, plus one CTA button: **Let's talk** (opens the existing contact modal).
- Icons on the right: theme toggle and search only. Remove account and cart while `ENABLE_COMMERCE` is false. Remove the voice toggle from the nav (put it inside AI Studio if the voice feature stays).
- The nav must fit on one line from 1024 px up with no wrapping labels and no clipped buttons. Below that, use the existing drawer menu, listing the same five items.
- The nav must not change its item count after load.

## Phase 3 — Merge the converters ("Convert anything")

Motto for this section: **Convert anything.** Replace the 15-card converter grid, the compressor section, PDF Press and JSON Lab with **one tool** that has three modes: **Image · PDF · Data**.

1. One drop zone that accepts an image, SVG, PDF, `.json` or pasted JSON text. Detect the input type and switch to the matching mode automatically. The mode tabs stay visible so the user can switch by hand.
2. **Image mode:** show only the outputs that make sense, as buttons. The main outputs are **PNG, JPG, WebP, SVG (trace) and ICO (favicon)**. A "More formats" disclosure, closed by default, holds AVIF, GIF, APNG, JXL and SVGZ. A **Compress** toggle offers the existing quality presets and the before/after view for every image output.
3. **PDF mode:** Compress, using the existing PDF Press logic.
4. **Data mode:** the existing JSON Lab, JSON to CSV. Keep its behaviour (arrays become rows, nested objects become dot-notated columns, values escaped for spreadsheets). Restyle it to match the Image and PDF modes so it reads as part of the same tool.
5. Keep the "runs in your browser" badge across all modes.

Reuse the existing conversion functions. Only the UI changes.

## Phase 4 — Copy

Rules for all copy:
- Say what the tool does for the person, not how it is built. **Remove vendor and model names** from the UI: Cloudflare Workers AI, RunPod, Pruna, ESRGAN, FLUX, SDXL, Phoenix, MozJPEG, pngquant. Technical detail can go in a small "How it works" tooltip if needed.
- Use sentence case for body text and buttons. Keep ALL CAPS only for the display headings and badge labels that are part of the brand.
- Drop "Engine", "Pro", "Lab" and "//" from subheads.

### Hero (replaces "Rynell Studio — Campaign System")

- **Eyebrow:** Rynell Studio
- **Headline:** FREE CREATIVE TOOLS. LOUD BY DESIGN.
- **Subline:** Make a profile picture that stands out, generate images, and convert or compress files. Most of it runs right in your browser, with no sign-up.
- **Primary button:** Make a profile pic → `#profile-pic`
- **Secondary button:** See all tools → `#ai-studio`
- Keep the bolt artwork and the right-hand logo visual.

Alternative headlines for Thomas to choose from (leave them as a comment in the code):
- MAKE IT LOUDER.
- TOOLS WITH A BOLT IN THEM.

### Section heads

| Section | Heading | Intro line |
|---|---|---|
| Profile Pic | MAKE YOUR PROFILE HIT HARDER. | Upload a portrait, add a badge, and export the right size for 10 apps. Your photo never leaves your browser. |
| AI Studio | AI IMAGE STUDIO | Describe an image and get it in seconds. Add your own photo to edit it, upscale it to 4K, or turn it into a vector. |
| Convert | CONVERT ANYTHING. | Drop in an image, a PDF or some JSON. Pick a format, shrink the file, done. |
| GIF Maker | GIF MAKER | Turn frames into an animated GIF or WebP. Set the timing, add transitions, preview as you go. |
| About strip | MADE BY THOMAS RYNELL | Digital designer in Tricity, Poland. These tools started as a brand experiment and kept growing. See more work at rynell.org. |

### About strip (`#made-by`)

One short row: the bolt mark, the heading and intro line above, and two buttons, **See my work** (→ https://rynell.org) and **Let's talk** (contact modal). No image galleries.

## Phase 5 — Footer

Logo, the four tool links, the rynell.org link, real social links (only ones that exist), a privacy note ("Most tools run locally in your browser; files you upload to AI Studio are processed on our servers"), and the copyright line. Remove everything else.

---

## Acceptance checklist

- [ ] No 1-click root login, passkey or admin bypass anywhere in the public bundle.
- [ ] No preloader. The first meaningful paint shows the hero.
- [ ] No sound plays without user action.
- [ ] Nav shows exactly 5 items plus "Let's talk", on one line at 1024 px, 1280 px and 1440 px, with nothing clipped.
- [ ] The mobile drawer lists the same items.
- [ ] Shop, cart, checkout, account and paid-plan UI are hidden when `ENABLE_COMMERCE = false`.
- [ ] Collections, Ads, About, Services and Journal are gone from the page. Their assets are saved in `/_moved-to-rynell-org/`.
- [ ] One "Convert anything" tool with Image, PDF and Data modes replaces the four old sections, and every old conversion, JSON to CSV included, still works.
- [ ] Old anchors redirect as described.
- [ ] No vendor or model names in visible UI copy.
- [ ] No placeholder contact details, numbers or dead `#` social links.
- [ ] Zero console errors on load.
- [ ] Lighthouse: performance and accessibility scores no lower than before the trim. Record both before and after in `TRIM-NOTES.md`.
- [ ] Profile Pic, AI Studio, Convert and GIF each work end to end with a sample file.

## When you're done

Write `TRIM-NOTES.md` with what you removed, what you moved, anything you couldn't do, open questions for Thomas, and the before/after Lighthouse scores.
