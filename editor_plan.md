# Moving the Editor into the site

Written 27 December 2026. The editor works as a local prototype in `prototypes/editor`. Nothing on the site has changed yet.

## Recommendation

Launch in two steps:

1. **The free editor first, without AI fill.** Everything in it runs on the visitor's device, so every privacy promise on the site stays true.
2. **AI fill second, as a Pro extra.** This is the first feature that sends part of a photo anywhere, so it needs new wording, a lower limit and its own release.

## Decisions for you

| # | Question | Recommendation |
|---|---|---|
| 1 | What is free? | Everything except AI fill and the Pro extras below |
| 2 | How many AI fills does Pro include? | 100 a month per key |
| 3 | When do the AI models download? | Only after the visitor says yes |
| 4 | What about phones? | Let them in, but promise computers only until it is tested |
| 5 | Name and address? | "Photo Editor" at `/photo-editor` |

### 1. Free and Pro

**Free:** automatic layers, Pick object, move, group and merge, erase and restore, the local fill, text, crop, zoom, PNG/JPG/WebP and project files.

**Pro, possible extras:**

- AI fill (built)
- Full-size photos: today every photo is scaled down to 2048 pixels (not built)
- One design saved in every post shape as a ZIP (not built)
- The four Pro badge fonts in the Text tool (not built here; Profile Pic has them)

Automatic layers should be free. It is what makes this editor different, and it costs you nothing per use.

Project files should be free too. Nobody should have to pay to get their own work back.

### 2. The AI fill limit

Pro is one payment of €7, but every AI fill costs you money for as long as the key works.

| | Fills | Cost to you |
|---|---|---|
| One fill (makes three versions) | 1 | about $0.004 |
| Limit in the live gateway now, per key | 50 a day | up to $6 a month |
| **Suggested limit, per key** | **100 a month** | **up to $0.41 a month** |
| Limit for everyone together (keep it) | 300 a day | up to about $34 a month |

- With today's limit, one very busy customer could cost more than they paid within about five weeks.
- Cloudflare's free allowance covers about 26 fills a day and is already counted in the last row. On its free Workers plan, AI stops when that is used up. On the paid plan, you are charged for the rest. **Check which plan you have.**
- The Pro page should state the limit, so nobody buys it expecting unlimited AI.

### 3. The download

The first use needs about 121 MB of models, plus the program that runs them: about 7 MB compressed, 29 MB if not. After that, the browser keeps the models.

- Open the editor straight away. Text, crop, zoom and adding images need no models.
- Before the first automatic layers, ask: "Find the objects in your photo? This downloads about 130 MB, once."
- Without the models, the photo opens as one background. Erase on the background and Pick object ask the same question.

**Hosting:** Cloudflare Pages takes files up to 25 MB. Three of the models and the program are bigger, so they need Cloudflare's file storage (R2). Downloads from R2 are free, and these files fit well within its free storage. `storage.rynell.org`, which the gateway's settings mention, is not set up yet.

### 4. Phones and other browsers

Everything so far was tested in Chrome on your Mac. Not tested: Safari, Firefox, Windows, real phones, and computers without a usable graphics chip, where finding layers will be much slower.

### 5. Name and address

"Photo Editor" says what it is, to people and to search engines. The studio style can carry the rest.

## Step 1: the free editor

1. **Storage.** Create the R2 bucket, connect an address to it and upload the models. *Needs your OK: it is a new service on your account.*
2. **Move the code** from `prototypes/editor` to `src`, loaded only on its own page so other pages stay as fast as now. Its styles need to be kept apart from the site's.
3. **Leave AI fill out** of this version.
4. **Ask before the download,** with progress and a cancel button.
5. **Test** on Safari, Firefox, Windows and a phone. Show a clear message where it can't work.
6. **Hidden page first.** Put it live without links and closed to search engines, so you can try it for real.
7. **Launch.** Add the page text, menu, search, home page and sitemap. The Free Tools list in the terms and "Your files" on the privacy page name each tool, so add the editor there. Include the licence texts for the models (Apache 2.0 and MIT).

**Ready when:** a photo opens into layers on the live hidden page, all eight browser checks that don’t involve AI fill pass against it, and other pages load no extra files.

## Step 2: AI fill for Pro

1. **Lower the limit** in the gateway to the monthly number you choose. It only counts per day now.
2. **Connect** the editor to the live gateway with the visitor's Pro key, and show how many fills are left.
3. **Test with a real Pro key.** That has not been done yet.
4. **Change the wording** (below) in the same release, never after it.
5. **Update every Pro list:** `proFeatures.js`, the Pro note, `/pro`, and the product text in Polar.

### Wording that stops being true with AI fill

| Where | It says now |
|---|---|
| Footer, on every page | "All tools run locally in your browser — your files never leave your device." |
| Pro page, top | "your files still never leave your device" |
| Pro page, before buying | "Pro runs in your browser too, so your files stay on your device." |
| Pro questions | "Do my photos leave my device with Pro? No." |
| About page | "Photos, PDFs and data are processed on your device and never uploaded." |
| Privacy page | "the tools run in your browser, so your photos … stay on your device" |
| Terms | "The files you add stay on your device and are not uploaded to us." |
| Home page | "Why the tools run in your browser" and the text under it |
| Page descriptions for search (home, Pro, privacy) | "No uploads", "your files stay on your device" |
| Product text in Polar | "Your files never leave your device." |

Suggested new line for the footer:

> Everything runs in your browser, and your files stay on your device. The one exception is AI fill in the Photo Editor, which asks first.

Suggested answer for the Pro questions:

> Only if you use AI fill in the Photo Editor. It sends the part of the photo around the spot you are filling to Cloudflare, which fills it in and doesn't keep it. The editor asks before the first time. Everything else in Pro runs in your browser.

Cloudflare's documentation says it doesn't keep these pictures or train AI on them, with an exception for legal obligations. The privacy page should also say that the gateway keeps a daily count per key, stored in a scrambled form.

The pages for the other tools can stay as they are: their promises remain true.

## Risks

- **The download puts people off.** Asking first helps. The hidden page will show how long it really takes.
- **Automatic layers miss things** in busy photos. Pick object is the backup, so the page text should not promise perfect layers.
- **AI fill sometimes invents things,** like the gravel strip under the van. Undo and "another version" cover it.
- **Pushing to `main` updates the live site.** The commits waiting on your Mac don't change the site's pages, but every step above will.
