# trim-2.md — Rynell Studio, second pass

Follow-up to trim.md. The structure is done. This pass fixes copy that contradicts the site's promise and cleans up leftovers. Same rules as before: keep the visual identity, change copy and UI only, commit after each step, and log anything unclear in `TRIM-NOTES.md` under "Open questions".

## 1. GIF Maker: tell the truth about where files go (do first)

The hero says "Everything runs right in your browser", but GIF Maker shows "200MB upload capacity", "Ephemeral zero-retention vault" and a one-hour deletion countdown.

1. Check the code: does GIF Maker send files to a server, or does it all happen in the browser?
2. **If it is fully local:** remove the "upload capacity", "vault" and countdown copy. Replace it with the same "Runs in your browser" badge the Convert section uses. Keep the file-size limit only if it is a real limit, worded as "Works with files up to X MB".
3. **If files are uploaded:**
   - Change the hero subline to say **"Most tools run right in your browser"** (not "Everything").
   - In GIF Maker, state plainly: "Your files are uploaded to our server to build the GIF and deleted after 1 hour."
   - Remove the words "zero-retention", since files are kept for an hour.
   - Don't show the "Runs in your browser" badge on GIF Maker.
4. Write what you found and which option you applied in `TRIM-NOTES.md`.

## 2. Remove the leftover "engine" copy

Use the same voice as the Convert section: plain, sentence case, no `//`, no "engine".

**Profile Pic**
- "PROFILE FRAME ENGINE // MULTI-SOCIAL STUDIO" → remove it, or replace with "Preview for 10 apps".
- "ACTIVE TARGET: LINKEDIN (1080 × 1080 PX)" → "Exporting for LinkedIn · 1080 × 1080 px".
- "READY // 100% LOCAL BROWSER ENGINE" → "Ready · runs in your browser".
- "STUDIO SAMPLE 01 // UPLOAD UP TO 6 PHOTOS" → "Upload up to 6 photos to compare".
- Control labels (FRAME STYLE, PHOTO ZOOM, etc.) may stay in caps if that is the shared label style across the site. Body text and helper lines go to sentence case.

**GIF Maker**
- Remove the emoji labels (🎞️ ⚡ 🛡️) and the long "supported formats & archives" list.
- Replace them with one line: "Works with JPG, PNG, WebP, GIF and more. You can also drop in a ZIP of frames." Only list archive formats that really work.
- "LOAD READY-TO-TEST DEMO SEQUENCE:" → "Try a demo:".
- "⇄ REVERSE ORDER", "+ ADD MORE IMAGES / ARCHIVE", "🗑️ CLEAR ALL" → "Reverse order", "Add images", "Clear all".

## 3. Replace the merch demo frames

The GIF demos use shop merch (hoodie, cap, tee, tote, case, sticker), but there is no shop any more. Replace the "Studio merch drop" demo with a sequence built from the bolt mark or the existing studio sample portraits. Keep the other two demos if they don't reference merch. Rename any demo whose name mentions merch or campaigns.

## 4. Hero subline

The subline is set in all caps with wide letter spacing, which makes three lines hard to read. Change it to **sentence case with normal letter spacing**, in the body font, at a comfortable size (about 18–20 px on desktop). Keep the headline exactly as it is.

## 5. "See all tools" button

It jumps to Convert, so the label overpromises. Change the label to **"Convert a file"** and keep the `#convert` target.

## 6. AI Studio

AI Studio is gone from the page and the nav. **Don't restore it** unless Thomas says so. If its code is still in the repo, leave it in place, unused, and say so in `TRIM-NOTES.md`.

---

## Acceptance checklist

- [ ] The hero claim and the GIF Maker copy agree on where files are processed.
- [ ] No "engine", "vault", "zero-retention" or `//` in visible copy.
- [ ] No emoji labels in GIF Maker.
- [ ] No merch images in any demo.
- [ ] The hero subline is sentence case and easy to read at 1024, 1280 and 1440 px and on mobile.
- [ ] The secondary hero button says "Convert a file".
- [ ] GIF Maker still works end to end with each demo and with an uploaded file.
- [ ] Zero console errors on load.
- [ ] `TRIM-NOTES.md` updated with this pass.
