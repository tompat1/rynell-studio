# SEO step 2: studio.rynell.org

Brief for the coding agent. It covers the technical fixes, structured data, homepage changes, new copy for every existing tool page, new landing pages, a guides section, internal linking, the sitemap and a QA checklist. Section 10 lists off-site tasks for Thomas; the agent does not do those.

Audit baseline (December 2026):
- **In good shape:** unique titles, meta descriptions, canonicals, OG/Twitter tags, robots.txt and a sitemap.
- **Gaps:** no JSON-LD, thin tool pages (about 200–250 words of main copy and 2 FAQs each), a slogan-only H1 on the homepage, a duplicate H3 on the homepage, no Google Search Console verification, no page for the vector tool, no About page and no content that could earn links.

---

## 0. Rules for this job

1. **Don't invent features.** Every claim in the copy below comes from what the live pages say today. Before publishing, check each claim against what the tool actually does. If a claim is false, rewrite or delete it. Never add a feature to make the copy true.
2. **`[VERIFY]` markers** flag claims the agent must check in the code or UI first. Remove the marker once it's confirmed. If a claim can't be confirmed, delete the sentence.
3. **Keep the brand voice.** The site is loud and short. Keep sentences short and plain, use British spelling (colour, vectorise) and sentence-case headings, apart from the homepage hero, which stays in its existing all-caps style.
4. **Keep the page shell.** New pages reuse the existing tool-page template: H1 → tool widget → "How it works" → new sections → "Good to know" → "Questions" → "Related tools".
5. **Copy is server-rendered.** All new copy must be in the static HTML (visible in view-source), not injected by JavaScript.
6. **No keyword stuffing.** Use each page's main phrase in the title, H1, first sentence and one H2. Nowhere else needs it.
7. **Keep what's there.** Existing FAQs, "How it works" steps and "Good to know" notes stay unless this brief says otherwise. The new copy adds to them.

### Conflict to resolve before writing copy
- `/profile-picture-maker` says the free tool exports "all 10 at once in one ZIP".
- `/pro` lists "batch export of all 10 sizes" as a Pro extra.
- Check which is true in the code and make both pages say the same thing. Copy below that mentions the ZIP export is marked `[VERIFY]`.

---

## 1. Technical fixes

| # | Task | Done when |
|---|---|---|
| T1 | `<html lang="en">` on every page | Present in view-source of every route |
| T2 | Homepage H1: keep the slogan visually, but make the H1 descriptive (see §3) | H1 text contains "profile picture", "image" and "GIF tools" |
| T3 | Homepage has two H3s called "GIF Maker". Keep one and delete the other or turn it into a non-heading label | One H3 "GIF Maker" |
| T4 | Hero background images are decorative: set `alt=""` (now "Rynell Studio Background" / "…Light"). Keep the empty alt on the stickers | No decorative image has alt text |
| T5 | Add a `<noscript>` block inside each tool widget, with one sentence about what the tool does and that it runs in the browser and needs JavaScript. Keep the existing notice; just make sure it's in the static HTML | Visible with JS disabled |
| T6 | Add the Google Search Console verification meta (`google-site-verification`) next to the existing `msvalidate.01`. Thomas supplies the token (see §10) | Tag present; placeholder `{{GSC_TOKEN}}` until supplied |
| T7 | Sitemap: add every new URL from §5 and §6 and a `<lastmod>` on every URL (date of last real content change). Keep /terms, /privacy and /refunds | `sitemap.xml` validates, all 200 URLs |
| T8 | Add IndexNow (Bing/Yandex): host `/{{INDEXNOW_KEY}}.txt` and ping on deploy for changed URLs | Key file returns 200 |
| T9 | One canonical host: `http→https`, `www→non-www`, consistent trailing-slash policy (no slash, matching the current canonicals) with 301s | `curl -I` on the variants shows a single 301 hop |
| T10 | Per-page OG images: `/og/<slug>.png` at 1200×630, generated in the existing brand style (tool name and short claim). Fall back to `/og/home.png` | Every page has its own `og:image` |
| T11 | Performance: load each tool's JS only on interaction or when it scrolls into view. Preload the display font. Set width and height on all images. Lazy-load the MediaPipe model (~4 MB) only when Remove background is used (check that it already does) | Lighthouse mobile ≥ 90 Performance, ≥ 95 SEO and Accessibility on `/`, `/png-to-svg` and `/profile-picture-maker` |
| T12 | Custom 404 that links to the homepage and the top 6 tools and returns status 404 | `curl -I /nope` → 404 |
| T13 | Breadcrumb UI ("Studio › Convert › PNG to SVG") above the H1 on all tool pages, new pages and guides, matching the BreadcrumbList JSON-LD | Visible and in static HTML |
| T14 | Home `/#vector` anchor and the nav item "Image to Vector": link to the new `/image-to-vector` page | No internal link points only to `/#vector` |

---

## 2. Structured data (JSON-LD)

Put one `<script type="application/ld+json">` per page in `<head>`, using `@graph`. Validate with validator.schema.org and Google's Rich Results Test.

Note: Google now shows FAQ rich results only for a small set of authoritative sites, and has dropped HowTo rich results. Add FAQPage anyway: it costs nothing, Bing and AI answer engines use it, and it describes the page accurately. Skip HowTo.

### 2.1 Site-wide entities (homepage only, referenced by `@id` elsewhere)

```json
{
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": "https://studio.rynell.org/#website",
      "url": "https://studio.rynell.org/",
      "name": "Rynell Studio",
      "description": "Free browser tools for profile pictures, image conversion, vector tracing, PDF compression and GIFs.",
      "inLanguage": "en",
      "publisher": { "@id": "https://studio.rynell.org/#person" }
    },
    {
      "@type": "Person",
      "@id": "https://studio.rynell.org/#person",
      "name": "Thomas Rynell",
      "url": "https://rynell.org/",
      "jobTitle": "Digital Designer",
      "sameAs": ["https://rynell.org/", "{{LINKEDIN_URL}}"]
    }
  ]
}
```

If the site search has a query URL, add a `potentialAction` SearchAction to WebSite. If it doesn't, leave it out.

### 2.2 Tool page template

```json
{
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebApplication",
      "@id": "https://studio.rynell.org/{{slug}}#app",
      "name": "{{Tool name}}",
      "url": "https://studio.rynell.org/{{slug}}",
      "description": "{{meta description}}",
      "applicationCategory": "{{MultimediaApplication | DesignApplication | UtilitiesApplication}}",
      "operatingSystem": "Any (runs in the browser)",
      "browserRequirements": "Requires JavaScript",
      "isAccessibleForFree": true,
      "offers": { "@type": "Offer", "price": "0", "priceCurrency": "EUR" },
      "creator": { "@id": "https://studio.rynell.org/#person" },
      "isPartOf": { "@id": "https://studio.rynell.org/#website" }
    },
    {
      "@type": "BreadcrumbList",
      "itemListElement": [
        { "@type": "ListItem", "position": 1, "name": "Studio", "item": "https://studio.rynell.org/" },
        { "@type": "ListItem", "position": 2, "name": "{{Section}}", "item": "https://studio.rynell.org/{{section-slug}}" },
        { "@type": "ListItem", "position": 3, "name": "{{Tool name}}" }
      ]
    },
    {
      "@type": "FAQPage",
      "mainEntity": [
        { "@type": "Question", "name": "{{Q}}", "acceptedAnswer": { "@type": "Answer", "text": "{{A}}" } }
      ]
    }
  ]
}
```

- **FAQPage:** generate it from the same source as the visible FAQ so the two never drift apart. Only include questions that are visible on the page.
- **Category per tool:**
  - Profile tools → `DesignApplication`
  - Convert and compress → `UtilitiesApplication`
  - Vector → `DesignApplication`
  - GIF → `MultimediaApplication`
- **Section per tool:**
  - Profile tools → "Profile pictures" → `/profile-picture-maker`
  - Converters → "Convert" → `/convert`
  - Vector → "Vector" → `/image-to-vector`
  - GIF → none (2-level breadcrumb)

### 2.3 /pro

Use the WebApplication template with two offers: free (`price 0`) and Pro (`"price": "7", "priceCurrency": "EUR", "name": "Rynell Studio Pro, one-time"`). Don't add Product, Review or AggregateRating markup.

### 2.4 Guides (§6)

Use `Article`: `headline`, `description`, `author` → `#person`, `datePublished`, `dateModified`, `image` (the OG image), `mainEntityOfPage`, and a BreadcrumbList (Studio › Guides › Title).

---

## 3. Homepage

**Title:** keep "Rynell Studio · Free profile picture, image and GIF tools".

**Meta description (≤155):**
> Free browser tools by Thomas Rynell: profile picture frames for 10 apps, image and PDF converters, a vector tracer and a GIF maker. No uploads, no sign-up.

**H1 (T2).** Keep the loud slogan as a visual line, but put a descriptive H1 in the markup. For example:

```html
<p class="hero-slogan" aria-hidden="true">FREE CREATIVE TOOLS. LOUD BY DESIGN.</p>
<h1>Free profile picture, image and GIF tools</h1>
```

If the design can only fit one line, use this H1 instead, styled like the slogan: **FREE PROFILE PICTURE, IMAGE & GIF TOOLS. LOUD BY DESIGN.**

**Intro paragraph (under the H1, ~60 words):**
> Rynell Studio is a set of free creative tools that run in your browser. Frame a profile picture for LinkedIn and nine other apps, convert images, PDFs and data, trace a logo into an SVG, or turn a folder of images into a GIF. Your files stay on your device. No account, no watermark, no daily limit.

`[VERIFY]` "no daily limit" applies to every tool (the Convert page confirms it for Convert).

**New H2 section near the bottom, "Why the tools run in your browser" (~90 words):**
> Most free online tools upload your files to a server. These don't. The work happens on your own device, in the browser tab, and closing the tab clears it. That makes them quick, means there's no file-size cap from a server, and keeps private photos and documents private. The only thing that loads from the site is the tool itself, plus, for background removal, a small AI model the first time you use it.

**Existing "Made by Thomas Rynell" section:** add one link: "More about the studio →" `/about`.

---

## 4. Existing tool pages: new copy

For every page:
- Add an **intro paragraph** directly under the H1 (above the tool, or directly below it if the tool must come first visually).
- Add the **new H2 sections** between "How it works" and "Good to know".
- Add the **new FAQs** after the existing two, so each page has 5–6.
- Update the **meta description** where a new one is given.

### 4.1 /profile-picture-maker

**Intro:**
> Make a profile picture with a frame, a badge and your own colours, then export it at the right size for LinkedIn, Instagram, TikTok, Slack and six more apps. It's free, there's no watermark, and your photo never leaves your browser.

**H2: What you can make**
> - **A clean professional headshot** with a thin ring in your brand colour.
> - **A badge picture** with short text like "Hiring", "Speaker" or "Available".
> - **A campaign or event frame**, using a gradient or arc in your team's colours.
> - **One look across every profile.** Export a matched version for every app so your face looks the same everywhere.

**H2: Tips for a better profile picture**
> Start with a square photo of at least 1080 × 1080 px and keep your face in the middle third. Nine of the ten apps crop to a circle, so keep text and frame details away from the corners. Plain or blurred backgrounds read best at small sizes. If yours is busy, [remove the background](/remove-background-profile-picture) first. Keep badge text to one or two words so it stays readable in a comment thread.

**New FAQs:**
> **Which apps does it export for?** LinkedIn, Instagram, TikTok, Slack, Facebook, X, Threads, Discord, WhatsApp and YouTube. See the [size guide](/profile-picture-size) for the crop and size each one uses.
>
> **Can I download every size at once?** `[VERIFY: free or Pro]` Yes, you can download a PNG for each app, or all ten in one ZIP.
>
> **Can I make an animated frame?** Animated frame export is part of [Rynell Studio Pro](/pro), alongside premium frames, extra badge fonts and a matching LinkedIn or X banner.
>
> **Will the frame look sharp?** Yes, if you start from at least 1080 px. The tool exports PNG, which keeps text and frame edges crisp.

### 4.2 /linkedin-profile-picture-frame

**Meta description (≤155):**
> Add a frame to your LinkedIn profile picture with your own words and colours. Preview it on a real profile, then download a sharp PNG. Free, no upload.

**Intro:**
> LinkedIn's built-in frames give you a few fixed phrases in one colour. This tool lets you write your own words, pick your own colours, and preview the result the way it appears next to a post and a comment before you download it.

**H2: Ideas for your frame text**
> Keep it short. The frame text sits on a small circle and has to survive being shown at thumbnail size. Some that work:
> - Open to work / Available now
> - Hiring / We're hiring
> - Speaker / Mentor / Freelance
> - Your company or campaign name
> - A launch: "New book", "Now live"
>
> One to three words reads best. Leave the full story for your headline and About section.

**H2: How to upload it to LinkedIn**
> 1. Download your PNG.
> 2. On LinkedIn, open your profile and tap your photo.
> 3. Choose to change or add a photo and pick the file.
> 4. Adjust the crop so the frame sits evenly, then save.
>
> If you already have a LinkedIn frame switched on, remove it first, or the two frames will stack.

`[VERIFY]` that the menu wording in step 3 matches LinkedIn's current UI. Keep the step generic if it's unsure.

**New FAQs:**
> **What colours work best?** High contrast with your photo. A bright frame on a neutral background stands out in a feed, and brand colours keep you recognisable.
>
> **Does it work for company pages?** For a personal profile photo, yes. Company page logos are usually square, so use the [profile picture maker](/profile-picture-maker) with a square-friendly design or the [image converter](/convert) instead.
>
> **Is it free?** Yes. No watermark and no account.

### 4.3 /open-to-work-frame

**Meta description (≤155):**
> Make an #OPEN TO WORK frame in any colour with your own words. Go beyond LinkedIn's green banner and download a sharp PNG. Free and private.

**Intro:**
> Looking for your next role? An open-to-work frame tells recruiters at a glance. This one isn't stuck in LinkedIn green: pick your colours, change the wording, and download a picture that still looks like you.

**H2: LinkedIn's frame or a custom one?**
> LinkedIn's own #OpenToWork frame is tied to its job-seeking settings and comes in one style. A custom frame is part of the image itself, so you control the colour, the wording and where else you use it: Slack, X, your CV site or a conference badge. Some people prefer a subtler colour that signals they're open without shouting it. Others want the loudest version possible. Both are one click here.

**H2: Wording that works**
> - Open to work
> - Open to new roles
> - Available for freelance
> - Seeking: UX roles (keep the role to one or two words)
> - Open to work · Stockholm

**New FAQs:**
> **Will recruiters still find me?** The frame is a visual signal only. To show up in recruiter searches, also switch on open-to-work in your LinkedIn job preferences. You can set it so only recruiters can see it.
>
> **Can I use it on other apps?** Yes. Export the matched versions for Instagram, X, Slack and more from the [profile picture maker](/profile-picture-maker).
>
> **How do I remove it later?** Upload your original photo again. Nothing about the frame is stored by LinkedIn or by this site.

### 4.4 /hiring-frame

**Meta description (≤155):**
> Make a #HIRING frame for your LinkedIn photo in your brand colours. Add the role or team, preview it, download a PNG. Free, no sign-up, nothing uploaded.

**Intro:**
> Hiring managers and founders: let candidates know before they read a word. Add a #HIRING frame in your company colours, with the role or team if you like, and download it ready for LinkedIn and nine other apps.

**H2: Make the whole team match**
> Hiring is easier when the whole team signals it. Set the colours and wording once, then share the link so colleagues can make the same frame with their own photo. Everyone's picture stays on their own device.

**H2: Wording that works**
> - Hiring
> - We're hiring
> - Hiring: designers
> - Join our team
> - Hiring · Remote

**New FAQs:**
> **Can I add a job title?** Yes, keep it to one or two words, like "Hiring: devs", so it stays readable at thumbnail size.
>
> **Can I use our brand colours?** Yes. Enter any colour for the frame and text.
>
> **Is it the same as LinkedIn's #Hiring frame?** It looks similar, but this one is part of the image, so you control the colour and wording. LinkedIn's own frame is tied to posting a job on LinkedIn.

`[VERIFY]` "set it once and share the link": only keep that sentence if the tool's settings really can be shared via URL. If not, change it to "Agree on the colours and wording, then everyone makes their own."

### 4.5 /profile-picture-size

Keep the size table. Add:

**Intro:**
> What size should a profile picture be? Start from a square of at least 1080 × 1080 px and you're covered almost everywhere. The table below shows the crop shape and export size for ten apps, and why Slack is the odd one out.

**H2: The one rule that fixes most blurry photos**
> Apps shrink your picture down to a small circle, and they also compress it. If the original is small, the result looks soft. Starting at 1080 px or larger gives the app enough detail to throw away. Export as PNG to keep text and frame edges crisp, especially if your picture has a badge or frame.

**H2: Circle vs rounded square**
> Nine of these apps show your picture as a circle, which cuts off the corners of the square. Slack uses a rounded square, so it shows more of the corners. Design for the circle, keeping faces, text and logos in the centre, and your picture works everywhere.

**New FAQs:**
> **What's the best size for a LinkedIn profile picture?** Upload a square of at least 1080 × 1080 px. LinkedIn crops it to a circle, so keep your face centred.
>
> **What's the maximum file size?** Each app has its own limit, and they change. A 1080 px PNG of a photo is usually well under them. If yours is too big, [compress it](/compress-image).
>
> **Can I make all the sizes at once?** Yes. The [profile picture maker](/profile-picture-maker) exports a version for each app. `[VERIFY: free or Pro, see §0]`

### 4.6 /remove-background-profile-picture

**Intro:**
> Remove the background from your profile picture in seconds, then swap in a solid colour or keep it transparent. An AI model finds the person, not just nearby colours, and it all runs in your browser. Your photo is never uploaded.

**H2: Best results**
> - One person, head and shoulders in the frame.
> - Good light and a background that's different from your hair and clothes.
> - Use the Edge softness slider if the edge looks too sharp or too soft.
> - Fine flyaway hair gets a slightly soft edge, which usually looks natural at profile-picture size.
> - Things you're holding may be treated as background. Crop them out first if they matter.

**H2: What to do next**
> A solid backdrop in your brand colour is the quickest way to look consistent across apps. Pick one here, then add a frame in the [profile picture maker](/profile-picture-maker). If you need a transparent file for a website or slide, choose the transparent swatch and download a PNG.

**New FAQs:**
> **How does it work?** It uses an AI person-segmentation model (Google's MediaPipe Selfie Segmenter). The model is about 4 MB and loads from this site the first time you use the tool, then runs on your device.
>
> **Does it work on product photos or pets?** It's trained to find people, so other subjects are hit and miss.
>
> **Is it free?** Yes, with no watermark and no sign-up.

### 4.7 /convert

**Intro:**
> Convert images, PDFs and data in your browser: PNG, JPG, WebP, AVIF, GIF, ICO and more, plus PDF shrinking and JSON to CSV. Files stay on your device, so there's no upload, no server file-size cap and no daily limit.

**H2: Popular conversions**
> Link list (one line each):
> - [PNG to JPG](/png-to-jpg): smaller files for photos
> - [JPG to PNG](/jpg-to-png): lossless copies for editing
> - [PNG to WebP](/png-to-webp): lighter images for websites
> - [WebP to JPG](/webp-to-jpg): open WebP files anywhere
> - [WebP to PNG](/webp-to-png)
> - [PNG to SVG](/png-to-svg) and [JPG to SVG](/jpg-to-svg): trace to vector
> - [SVG to PNG](/svg-to-png)
> - [Image to favicon](/image-to-favicon)
> - [Compress images](/compress-image) and [compress a PDF](/compress-pdf)
> - [JSON to CSV](/json-to-csv)

**H2: Which format should I pick?**
> - **JPG:** photos, when small size matters more than perfect detail. No transparency.
> - **PNG:** screenshots, graphics, text and anything with transparency. Lossless, larger.
> - **WebP / AVIF:** modern formats for the web. Smaller than JPG or PNG at similar quality, and they support transparency.
> - **SVG:** logos and icons that need to scale to any size.
> - **ICO:** favicons, with several sizes in one file.

**New FAQs:**
> **Which browsers does it work in?** Any current browser. All of them open PNG, JPG, WebP, GIF and SVG. Newer formats like AVIF and JPEG XL depend on your browser.
>
> **Can I convert lots of files at once?** The free version converts one image at a time. Batch conversion, resizing on export and target file sizes are in [Pro](/pro).
>
> **Is it safe for private files?** Yes. Nothing is uploaded. Your browser does the work.

### 4.8 /png-to-svg

**Intro:**
> Turn a PNG logo, icon or drawing into a scalable SVG. The tracer redraws your image as vector shapes, so it stays sharp at any size, from a favicon to a billboard. It runs in your browser and nothing is uploaded.

**H2: What traces well**
> Tracing works best on images with clear edges and a few flat colours: logos, icons, signatures, line art, stamps and simple illustrations. Photos and soft gradients turn into thousands of small shapes, which makes a heavy file that rarely looks good. For a photo, keep it as a [PNG](/compress-image) or [WebP](/png-to-webp) instead.

**H2: Get a cleaner trace**
> - Start from the largest, sharpest version of the PNG you have.
> - Remove noise, shadows and textures first.
> - A transparent or plain white background gives the cleanest outline.
> - Fewer colours make a smaller, cleaner SVG.

**New FAQs:**
> **Why convert a PNG to SVG?** SVGs scale without going blurry, are usually tiny for simple logos, and can be edited in Figma, Illustrator or Inkscape, or styled with CSS.
>
> **Is the result perfect?** Tracing makes a very good approximation. For a final brand logo, you may want to tidy curves in a vector editor.
>
> **Can I trace in colour layers?** Colour layers, outline mode, batch tracing and smaller SVG output are in [Pro](/pro).

### 4.9 /jpg-to-svg

**Intro:**
> Convert a JPG into a scalable SVG by tracing it into vector shapes. Ideal for a logo you only have as a JPG, a scanned signature or a hand-drawn sketch. Free, and it runs entirely in your browser.

**H2: JPG files need a little extra care**
> JPG compression adds faint blocky noise around edges, and the tracer can pick that up as extra shapes. Use the highest-quality JPG you have and, if it's small, don't upscale it first: the tracer copes better with the original than with a blurry enlargement. A plain background helps a lot.

**H2: Good candidates**
> Logos saved as JPG, scanned signatures and stamps, black-and-white line drawings, and simple flat illustrations. Photos usually aren't worth tracing.

**New FAQs:**
> **Will the SVG have a white background?** JPG has no transparency, so the background is part of the image. `[VERIFY: whether the tracer drops white/background colour]` If you need it gone, remove it after tracing in a vector editor, or start from a PNG with transparency.
>
> **Can I edit the SVG?** Yes, in any vector editor.
>
> **Is my file uploaded?** No. It's traced on your device.

### 4.10 /svg-to-png

**Intro:**
> Convert an SVG into a PNG at any size: a crisp image you can drop into slides, documents, social posts or apps that don't accept SVG. Transparency is kept and nothing is uploaded.

**H2: Pick the right size**
> SVGs have no fixed resolution, so choose the size you need when you export. For social images, 1080 px wide is a safe start. For slides, 1920 px. For print, go larger. Exporting bigger than you need costs nothing in quality. You can always [compress it](/compress-image) afterwards.

**H2: When to use PNG instead of SVG**
> Use PNG when the destination doesn't support SVG (many email clients, social platforms and older office apps), or when you need a fixed image that looks identical everywhere.

**New FAQs:**
> **Is the background transparent?** Yes, if the SVG is. PNG keeps transparency.
>
> **Why does my PNG look different from the SVG?** Usually a font in the SVG isn't installed on your device. Convert text to outlines in your vector editor before exporting.
>
> **Can I also get JPG or WebP?** Yes, choose the output format in the [converter](/convert).

### 4.11 /webp-to-png

**Intro:**
> Convert WebP images to PNG so they open in any app. Transparency is kept, the conversion is lossless from the WebP you have, and it all happens in your browser.

**H2: Why WebP files cause trouble**
> Websites use WebP because it's small and sharp. But when you save one, some older apps, editors and upload forms won't accept it. Converting to PNG gives you a file that opens everywhere and keeps any transparent background.

**New FAQs:**
> **PNG or JPG?** Choose PNG for graphics, screenshots and anything transparent. Choose [JPG](/webp-to-jpg) for photos where a smaller file matters.
>
> **Will it improve quality?** No. Converting keeps the quality of the WebP you have. It won't restore detail.
>
> **Why is the PNG bigger?** PNG is lossless, so it stores more data. [Compress it](/compress-image) if size matters.

### 4.12 /image-to-favicon

**Intro:**
> Turn a logo or image into a favicon: a multi-size ICO file ready for your website's browser tab. It's created in your browser from a PNG, JPG, WebP or SVG.

**H2: Design tips for a favicon**
> Favicons are tiny, often 16 or 32 pixels. Use a simple mark, not your full logo with text. Bold shapes and strong contrast read best. Square images work best. If your logo is wide, use just the symbol or initial.

**H2: Add it to your site**
> Put the file at your site root and add this to your `<head>`:
>
> ```html
> <link rel="icon" href="/favicon.ico" sizes="any">
> ```
>
> Many sites also add a 180 × 180 PNG for Apple devices:
>
> ```html
> <link rel="apple-touch-icon" href="/apple-touch-icon.png">
> ```

`[VERIFY]` which sizes the ICO contains, and mention them in the copy ("Includes 16, 32 and 48 px" or whatever is true).

**New FAQs:**
> **Which image should I start from?** A square SVG or PNG of at least 512 px. A transparent background usually looks best.
>
> **Can I make the Apple touch icon here too?** Export a 180 × 180 PNG with the [converter](/convert). `[VERIFY: resize on export is Pro, so if it's not possible free, delete this FAQ]`
>
> **Is it free?** Yes.

### 4.13 /compress-image

**Intro:**
> Compress images to make them smaller for websites, email and uploads, without visible loss of quality. Works with JPG, PNG and WebP, and nothing is uploaded: your browser does the work.

`[VERIFY]` the formats and options. Describe the real controls (quality slider, format switch and so on) in "How it works".

**H2: How to get the smallest file**
> - **Change format:** a photo saved as PNG is often several times larger than the same photo as JPG or WebP.
> - **Resize:** if an image is displayed at 1200 px wide, there's no need to store it at 4000 px.
> - **Lower quality a little:** most photos look the same at slightly lower quality settings.
> - **Keep PNG for graphics:** screenshots, text and transparency compress best as PNG or WebP.

**New FAQs:**
> **Will it reduce quality?** Lossy compression throws away detail you're unlikely to notice. Compare before and after, then pick the setting you're happy with.
>
> **Why are smaller images better for websites?** They load faster, which visitors and search engines both prefer.
>
> **Is there a file-size limit?** No server limit. It depends on your device's memory.

### 4.14 /compress-pdf

**Intro:**
> Compress a PDF so it's small enough to email or upload. Choose Smart balanced, Web & email or Extreme squeeze, compare a page before and after, and download. The file never leaves your device.

**H2: Which preset should I use?**
> - **Smart balanced:** everyday documents. Shrinks images, keeps text sharp and selectable.
> - **Web & email:** when you need it under an attachment or upload limit.
> - **Extreme squeeze:** scans and design exports. Turns each page into an image, so text can no longer be selected or searched.

**H2: Why some PDFs are huge**
> Images make up most of the size of a large PDF: scans, photos, and design exports with full-resolution images. Text barely takes up any space. That's why an image-heavy PDF can shrink dramatically while a text-only one hardly changes.

**New FAQs:**
> **Can I compress several PDFs at once?** Yes. Drop in more than one and download them as a ZIP.
>
> **Will links and text survive?** With Smart balanced and Web & email, text stays text. Extreme squeeze turns pages into images. `[VERIFY: whether links survive in the first two presets]`
>
> **Can I merge images into a PDF or split a PDF into images?** Both are in [Pro](/pro) as part of Convert.

### 4.15 /json-to-csv

**Intro:**
> Convert JSON to CSV in your browser, ready to open in Excel, Google Sheets or Numbers. Choose your separator, preview the result and download. Your data is never uploaded.

**H2: How nested JSON is handled**
> `[VERIFY and describe the actual behaviour]` For example: nested objects are flattened into dotted column names (`address.city`), and arrays are joined into one cell. Write whatever the tool really does.

**H2: Comma or semicolon?**
> Use commas for most apps. Use semicolons if you're in a region where Excel uses a comma as the decimal separator (much of Europe, including Sweden and Poland), or numbers will land in the wrong columns.

**New FAQs:**
> **What JSON does it accept?** An array of objects works best, with one object per row. `[VERIFY other shapes]`
>
> **Is it safe for customer data?** Yes. The conversion happens on your device and nothing is sent anywhere.
>
> **Can it go the other way, CSV to JSON?** `[VERIFY]` If not, say: "Not yet."

### 4.16 /gif-maker

**Intro:**
> Turn images into an animated GIF in your browser. Add photos or frames, or a ZIP of frames, set the timing, size and loop, reorder by dragging, and download. Nothing is uploaded.

**H2: Make it look good**
> - Square works for most feeds; 9:16 for stories and reels; landscape for slides and docs.
> - About 0.1 s per frame feels like motion. 1–2 s per frame feels like a slideshow.
> - Crossfades smooth out photo slideshows.
> - GIF has 256 colours per frame, so flat graphics look cleaner than photos. Banding in photos is normal.
> - Use the quick compression buttons under the result if the file is too big for where it's going.

**H2: Where GIFs still work best**
> Email newsletters (where video often won't play), Slack and Teams, README files, product demos and quick reactions. For social platforms that prefer video, [Pro](/pro) adds video export, video-to-GIF, captions and animated WebP/APNG.

**New FAQs:**
> **How big can it be?** Up to 200 MB of images in total, and as many frames as your device can handle.
>
> **Can I make a GIF from a video?** Video-to-GIF is part of [Pro](/pro).
>
> **How do I make the GIF smaller?** Fewer frames, a smaller canvas, or the compression buttons under the result.

---

## 5. New pages

All use the tool-page shell, JSON-LD from §2.2, the breadcrumb (T13) and an OG image (T10). Each loads an existing tool with the right preset. No new tool functionality.

**Before building any page in §5.2**, confirm that the conversion pair works in the current converter. If it doesn't, skip that page.

### 5.1 /image-to-vector (vector tool hub; fixes T14)

- **Title:** Image to vector converter · Trace PNG and JPG to SVG free
- **Meta (≤155):** Convert any image to vector: trace logos, icons and drawings into a clean, scalable SVG in your browser. Free, private, no sign-up.
- **H1:** Image to vector
- **Breadcrumb:** Studio › Vector

**Intro:**
> Vectorise an image in your browser. The tracer redraws a PNG or JPG as vector shapes and gives you an SVG that stays sharp at any size. Use it for logos, icons, signatures and line art. Nothing is uploaded.

**H2: How it works**
> 1. Drop in a PNG or JPG.
> 2. The tracer finds the edges and colour areas and redraws them as paths.
> 3. Adjust the settings until the preview looks right. `[VERIFY the actual controls]`
> 4. Download the SVG, or a PNG up to 2048 px.

**H2: Raster vs vector in one minute**
> A raster image (PNG, JPG) is a grid of pixels: zoom in and it goes blocky. A vector image (SVG) is a set of shapes described by maths: zoom in and it stays sharp. Logos, icons and illustrations belong in vector. Photos belong in raster.

**H2: What traces well**
> Logos, icons, signatures, stamps, line art and flat illustrations with clear edges. Photos and gradients make heavy, messy files.

**H2: Pick your starting format**
> - [PNG to SVG](/png-to-svg): best for logos with transparent backgrounds
> - [JPG to SVG](/jpg-to-svg): for logos and scans you only have as JPG
> - [SVG to PNG](/svg-to-png): going the other way

**Good to know:**
> The free version exports PNGs up to 2048 px. [Pro](/pro) adds colour layers, outline mode, batch tracing, large PNG export and smaller SVG output.

**FAQs:**
> **Is it free?** Yes, with no watermark or account.
>
> **What's the best image to start from?** The largest, sharpest version you have, ideally with a plain or transparent background.
>
> **Can I edit the SVG?** Yes, in Figma, Illustrator, Inkscape or any code editor.
>
> **Can it vectorise a photo?** It will try, but the result is usually a heavy file that doesn't look like a photo any more. Tracing suits graphics.
>
> **Are my images uploaded?** No. Tracing happens on your device.

**Related:** PNG to SVG, JPG to SVG, Image to favicon, SVG to PNG.

### 5.2 Converter pair pages

All four use the shell plus: intro, "How it works" (3 steps: drop file → check preview/options → download), one explainer H2, 4–5 FAQs, related tools. Breadcrumb: Studio › Convert › {name}. The tool loads with the pair preselected.

#### /png-to-jpg
- **Title:** PNG to JPG converter · Smaller files, free and private
- **Meta:** Convert PNG to JPG in your browser. Pick a background colour for transparent areas and a quality level, then download. No upload, no limit.
- **H1:** PNG to JPG

**Intro:**
> Convert PNG images to JPG for smaller files that upload and email easily. Transparent areas are filled with a background colour you choose. Free, and it all runs in your browser.

**H2: When to convert PNG to JPG**
> PNG is perfect for graphics but heavy for photos. If your PNG is a photo, converting it to JPG often makes it several times smaller with no visible difference. Keep PNG for screenshots, text and anything that needs transparency.

**FAQs:**
> **What happens to transparency?** JPG can't be transparent, so transparent areas are filled with the colour you choose.
>
> **Will I lose quality?** JPG is lossy, but at high quality settings the difference is hard to see in photos. Text and sharp graphics can show soft edges, so keep those as PNG.
>
> **Is there a limit?** No daily limit and no server file-size cap.
>
> **Is my file uploaded?** No.

**Related:** JPG to PNG, Compress images, PNG to WebP, Convert.

#### /jpg-to-png
- **Title:** JPG to PNG converter · Lossless copies, free and private
- **Meta:** Convert JPG to PNG in your browser for a lossless copy you can edit without further quality loss. Free, no upload, no sign-up.
- **H1:** JPG to PNG

**Intro:**
> Convert a JPG into a PNG: a lossless copy that won't lose any more quality each time you edit and save it. Runs in your browser, free.

**H2: What PNG can and can't do for a JPG**
> Converting stops further quality loss, which is useful if you're going to edit the image several times. It can't restore detail the JPG already lost, and it won't make the background transparent on its own. For that, use [remove background](/remove-background-profile-picture) (people) or edit it in a design tool.

**FAQs:**
> **Why is the PNG bigger?** PNG is lossless and stores every pixel exactly.
>
> **Will it make the background transparent?** No, the background stays as it was.
>
> **Does it improve quality?** No, it keeps the quality you have.
>
> **Is my file uploaded?** No.

**Related:** PNG to JPG, JPG to SVG, Compress images, Convert.

#### /png-to-webp
- **Title:** PNG to WebP converter · Lighter images for the web
- **Meta:** Convert PNG to WebP in your browser for smaller, sharp website images that keep transparency. Free, private, no daily limit.
- **H1:** PNG to WebP

**Intro:**
> Convert PNG to WebP for website images that load faster and keep their transparency. Free and private: the conversion happens in your browser.

**H2: Why WebP for websites**
> WebP files are usually much smaller than PNG at similar visual quality, and they support transparency. Smaller images mean faster pages, which visitors and search engines both notice. Every current browser supports WebP.

**FAQs:**
> **Does WebP keep transparency?** Yes.
>
> **Will every app open it?** Browsers do. Some older desktop apps and upload forms don't, so keep the PNG as a backup or convert back with [WebP to PNG](/webp-to-png).
>
> **What about AVIF?** AVIF can be even smaller. It's under "More formats" in the [converter](/convert).
>
> **Is my file uploaded?** No.

**Related:** WebP to PNG, Compress images, PNG to JPG, Convert.

#### /webp-to-jpg
- **Title:** WebP to JPG converter · Open WebP images anywhere
- **Meta:** Convert WebP to JPG in your browser so images open in any app. Choose a background colour for transparent areas. Free, no upload.
- **H1:** WebP to JPG

**Intro:**
> Saved an image from a website and it's a WebP? Convert it to JPG so it opens in any app, editor or upload form. Free, private, and done in your browser.

**H2: JPG or PNG?**
> Choose JPG for photos when you want a small, universally supported file. Choose [PNG](/webp-to-png) if the image has transparency, text or sharp graphics.

**FAQs:**
> **What happens to a transparent WebP?** Transparent areas are filled with the background colour you choose.
>
> **Is quality lost?** A little, because JPG is lossy, but at high quality it's hard to see.
>
> **Can I convert many at once?** One at a time free. Batch conversion is in [Pro](/pro).
>
> **Is my file uploaded?** No.

**Related:** WebP to PNG, PNG to JPG, Compress images, Convert.

### 5.3 /instagram-profile-picture-frame

- **Title:** Instagram profile picture frame · Custom ring, text and colours
- **Meta:** Add a ring, badge or gradient frame to your Instagram profile picture in your own colours. Sized for Instagram's circle crop. Free, no upload.
- **H1:** Instagram profile picture frame
- **Breadcrumb:** Studio › Profile pictures › Instagram frame
- **Tool preset:** Instagram crop preview

**Intro:**
> Give your Instagram profile picture a ring, badge or gradient frame in your own colours. The export is sized for Instagram's circle crop, so nothing important gets cut off. Your photo stays in your browser.

**H2: Frame ideas for Instagram**
> - A thin ring in your brand colour, for creators and small businesses.
> - A gradient ring to stand out in a grid of faces.
> - A short badge: "Shop open", "New drop", "Booking".
> - A seasonal or campaign frame you swap back after an event.

**H2: Sizing for Instagram**
> Instagram shows your picture as a small circle. The tool exports a 1080 × 1080 px PNG with the frame pulled in slightly (96%) so it sits evenly inside Instagram's crop. See every app in the [size guide](/profile-picture-size).

**FAQs:**
> **Will it look like a Stories ring?** It's part of your picture, not Instagram's live ring, so pick a style that still looks good when Instagram adds its own ring around active stories.
>
> **Can I use it on TikTok and Threads too?** Yes. Export matched versions from the [profile picture maker](/profile-picture-maker).
>
> **Is it free?** Yes, with no watermark.
>
> **Is my photo uploaded?** No.

**Related:** Profile picture maker, Remove background, Profile picture size, LinkedIn frame.

### 5.4 /about

- **Title:** About Rynell Studio · Free browser tools by Thomas Rynell
- **Meta:** Rynell Studio is a set of free, private creative tools by digital designer Thomas Rynell. Why they run in your browser and how Pro keeps them free.
- **H1:** About Rynell Studio
- **JSON-LD:** `AboutPage` with `mainEntity` → `#person`

**Copy:**
> Rynell Studio is a small, loud set of creative tools made by **Thomas Rynell**, a Swedish digital designer with more than 30 years in design, IT and marketing. It started as a test bed for a new brand and grew into the tools people kept coming back for: profile picture frames, converters, a vector tracer and a GIF maker.
>
> **Three rules shape every tool.**
>
> **Your files stay yours.** Everything runs in your browser. Photos, PDFs and data are processed on your device and never uploaded. Close the tab and it's gone.
>
> **Free means free.** No account, no watermark, no daily limit on the free tools, and no reduced-quality export.
>
> **Designed, not generated.** The tools are meant to look and feel good to use, not like one more grey online converter.
>
> **How it stays free.** [Rynell Studio Pro](/pro) is a one-time €7 unlock that adds extras to four tools, such as batch conversion, premium frames and video export. It pays for keeping the free tools free. There's also a tip jar if you just want to say thanks.
>
> **Get in touch.** Ideas, bugs or a tool you wish existed: {{CONTACT_LINK, same as the "Let's talk" footer}}. See more of Thomas's work at [rynell.org](https://rynell.org).

`[VERIFY]` the career claim matches rynell.org. Thomas approves this page before it goes live.

### 5.5 /guides (guides hub)

- **Title:** Guides · Profile pictures, image formats and file sizes
- **Meta:** Short, practical guides from Rynell Studio: profile picture sizes, open-to-work frames, when to vectorise a logo and why PDFs get so big.
- **H1:** Guides
- **Intro:** Short answers to the questions behind the tools.
- **Body:** a card list of the four guides in §6 (title, one-line summary, link).
- **Footer:** link "Guides" in the site footer and in the search overlay.

---

## 6. Guides

These are long-tail pages that can earn links. Each one:
- runs 500–700 words;
- links to 2–3 tools in the body;
- ends with a "Try it" block linking to the main tool;
- uses Article JSON-LD and a breadcrumb (Studio › Guides › Title);
- shows a "By Thomas Rynell" byline and the publish date.

### 6.1 /guides/linkedin-profile-picture

- **Title:** LinkedIn profile picture: size, crop and frame tips (2026)
- **Meta:** The right LinkedIn profile picture size, how the circle crop works, what makes a good headshot, and how to add a custom frame. Short and practical.
- **H1:** The LinkedIn profile picture guide

> Your LinkedIn photo is the first thing people see next to your name: in search results, comments, messages and recruiter lists. It shows up at thumbnail size most of the time, so small details matter more than you'd think.
>
> **H2: The right size**
> Upload a square image of at least 1080 × 1080 px. LinkedIn crops it to a circle and shrinks it, and starting large gives the platform enough detail to keep it sharp. Save as PNG if your picture has a frame or text, so the edges stay crisp. More apps are in the [profile picture size guide](/profile-picture-size).
>
> **H2: Design for the circle**
> The corners of your square are cut off. Keep your face in the middle third, roughly centred, with a little space above your head. Anything near the corners (text, logos, frame details) can disappear.
>
> **H2: What makes a good LinkedIn photo**
> - **Your face, recently.** People should recognise you on a video call.
> - **Head and shoulders.** Full-body shots become tiny at thumbnail size.
> - **Even light.** Face a window rather than standing with it behind you.
> - **A quiet background.** Busy backgrounds compete with your face. A plain colour, or a [removed background](/remove-background-profile-picture) swapped for a brand colour, works well.
> - **Look like you do at work.** Match how you'd show up to a meeting in your field.
>
> **H2: Should you add a frame?**
> A frame is a quick way to say something without words: you're hiring, open to work, speaking at an event, or part of a campaign. LinkedIn has built-in frames, but they come in fixed wording and colours. A custom frame lets you choose both. [Make one here](/linkedin-profile-picture-frame). Keep the text to one to three words so it survives thumbnail size.
>
> **H2: Use the same photo everywhere**
> When your picture matches across LinkedIn, Slack, X and email, people recognise you faster. Export one version per app from the [profile picture maker](/profile-picture-maker). Each one is sized for that app's crop.
>
> **Try it:** [LinkedIn profile picture frame →](/linkedin-profile-picture-frame)

### 6.2 /guides/open-to-work-frame

- **Title:** #OpenToWork frame: should you use it, and how to customise it
- **Meta:** What the open-to-work frame signals, when it helps, quieter alternatives, and how to make one in your own colours and words.
- **H1:** The open-to-work frame, explained

> The green #OpenToWork frame is one of the most recognisable signals on LinkedIn. It tells recruiters and your network that you're looking. Whether it helps depends on your field, your seniority and how you want to come across.
>
> **H2: What the frame does, and doesn't do**
> The frame is a visual signal to people who see your photo. It doesn't put you into recruiter searches on its own. That comes from switching on open-to-work in your LinkedIn job preferences, where you can choose to show it to recruiters only. Many people do both. Some only use the private setting.
>
> **H2: Reasons to use it**
> - Your network can't help if it doesn't know you're looking.
> - It invites messages from people who'd otherwise not reach out.
> - In many fields it's completely normal and carries no stigma.
>
> **H2: Reasons to think twice**
> - You're employed and don't want your current employer to see it.
> - In some senior or client-facing roles, people prefer a quieter signal.
> - The bright green dominates your photo.
>
> **H2: Quieter alternatives**
> You don't have to choose between the loud green frame and nothing. A custom frame in a muted colour, or wording like "Open to new roles" or "Available for freelance", sends the same message in your own tone. Some people match it to their brand colour so it looks deliberate rather than generic.
>
> **H2: How to make a custom one**
> 1. Open the [#OPEN TO WORK frame tool](/open-to-work-frame).
> 2. Add your photo and position it.
> 3. Choose your colours and wording.
> 4. Preview it next to a post and comment.
> 5. Download the PNG and upload it to LinkedIn. Remove LinkedIn's own frame first so they don't stack.
>
> **H2: When you've landed the job**
> Swap back to your plain photo, or use the same tool to make a short-lived "Starting at…" frame to announce the new role.
>
> **Try it:** [Make your open-to-work frame →](/open-to-work-frame)

### 6.3 /guides/png-vs-svg

- **Title:** PNG vs SVG: when to vectorise a logo (and when not to)
- **Meta:** The difference between PNG and SVG, which to use for logos, icons and photos, and how to turn a PNG logo into a clean SVG.
- **H1:** PNG vs SVG: which one, when

> Ask a designer for "the logo" and you'll often get both a PNG and an SVG. They look the same on screen, but they work in completely different ways.
>
> **H2: The short version**
> - **PNG** is pixels: a fixed grid of coloured squares. Great for screenshots, photos with transparency and anything that won't be resized much.
> - **SVG** is shapes: lines and curves described in code. It scales to any size without going blurry and is usually tiny for simple graphics.
>
> **H2: Use SVG for**
> Logos, icons, simple illustrations, website graphics that must look sharp on every screen, and anything that goes from favicon to billboard. You can also change SVG colours with CSS and edit it in Figma, Illustrator or Inkscape.
>
> **H2: Use PNG for**
> Screenshots, photos that need a transparent background, complex artwork with textures and gradients, and places that don't accept SVG: many email clients, social platforms and office apps. Need one from an SVG? [Convert SVG to PNG](/svg-to-png).
>
> **H2: Only have your logo as a PNG?**
> You can trace it. A vector tracer looks at the edges and colour areas in the image and redraws them as shapes. On a clean logo with a few flat colours, the result is often good enough to use straight away, and easy to tidy in a vector editor if not. [Trace a PNG to SVG](/png-to-svg), or start from a [JPG](/jpg-to-svg).
>
> **H2: What won't trace well**
> Photos, soft shadows, gradients and textured artwork become thousands of tiny shapes. The file gets heavy and stops looking like the original. For those, keep a raster format and [compress it](/compress-image) or use [WebP](/png-to-webp) instead.
>
> **H2: A tip for cleaner traces**
> Start from the biggest, sharpest file you have, on a plain or transparent background, with as few colours as possible. Clean input means a clean SVG.
>
> **Try it:** [Image to vector →](/image-to-vector)

### 6.4 /guides/why-is-my-pdf-so-big

- **Title:** Why is my PDF so big? (And how to shrink it)
- **Meta:** What makes PDFs large, why some barely compress, and how to get a PDF under an email or upload limit without ruining the text.
- **H1:** Why is my PDF so big?

> You exported a ten-page document and it's 40 MB. Or a form you need to submit has a 5 MB limit. Here's what's going on, and what to do about it.
>
> **H2: It's almost always the images**
> Text takes up very little space in a PDF. Images take up a lot: scanned pages, photos, and design exports that embed images at full print resolution. A single high-resolution photo can weigh more than a hundred pages of text.
>
> **H2: Common culprits**
> - **Scans:** every page is a full-page image.
> - **Design exports:** "print quality" settings keep images at full resolution.
> - **Phone photos dropped into a document** at their original size.
> - **Embedded fonts**, a small contributor, mostly in large font families.
>
> **H2: How compression helps**
> Compressing a PDF mainly means shrinking and recompressing those images: lowering their resolution to what a screen needs, re-encoding them more efficiently, or converting them to grayscale. Text stays as text, so it's still sharp and searchable.
>
> **H2: Why some PDFs barely shrink**
> If your PDF is mostly text, there's little to compress. It's probably already small. Grayscale or lower resolution can still help if there are a few image-heavy pages.
>
> **H2: Pick the right level**
> In the [PDF compressor](/compress-pdf):
> - **Smart balanced** suits everyday documents.
> - **Web & email** targets attachment and upload limits.
> - **Extreme squeeze** turns each page into an image. It's great for scans, but the text can no longer be selected or searched.
>
> **H2: Prevent it next time**
> Resize photos before you place them ([compress images](/compress-image) helps), export with a "screen" or "web" preset instead of "print", and avoid scanning at higher resolution than you need.
>
> **H2: Is it safe to compress private documents online?**
> It depends on the tool. Many upload your file to a server. This one runs in your browser: the PDF is read and rebuilt on your device and never uploaded.
>
> **Try it:** [Compress a PDF →](/compress-pdf)

---

## 7. Internal linking map

- **Nav and footer:** add "Image to vector" (→ /image-to-vector), "Guides" and "About".
- **Homepage:**
  - Each tool section links to its hub page.
  - The Convert section lists the popular conversions from §4.7.
  - Add a "Guides" strip with the 4 guides.
- **Related tools (3–4 per page, no more):**
  - Profile cluster: maker ↔ LinkedIn frame ↔ open to work ↔ hiring ↔ Instagram frame ↔ size ↔ remove background
  - Vector cluster: image-to-vector ↔ png-to-svg ↔ jpg-to-svg ↔ svg-to-png ↔ favicon
  - Convert cluster: convert ↔ png-to-jpg ↔ jpg-to-png ↔ png-to-webp ↔ webp-to-jpg ↔ webp-to-png ↔ compress-image
  - Docs and data: compress-pdf ↔ json-to-csv ↔ convert
- **Guides → tools:**
  - 6.1 → LinkedIn frame, size, remove background, maker
  - 6.2 → open-to-work frame
  - 6.3 → png-to-svg, jpg-to-svg, svg-to-png, image-to-vector
  - 6.4 → compress-pdf, compress-image
- **Tools → guides:** add a "Read the guide" line under "Good to know" on:
  - LinkedIn frame and size → 6.1
  - Open to work → 6.2
  - PNG/JPG to SVG and image-to-vector → 6.3
  - Compress PDF → 6.4
- **Anchor text:** use the descriptive tool name ("compress a PDF"), never "click here".

---

## 8. Sitemap after this step

Add these to the existing 21 URLs (all with `<lastmod>`):

```
/image-to-vector
/png-to-jpg
/jpg-to-png
/png-to-webp
/webp-to-jpg
/instagram-profile-picture-frame
/about
/guides
/guides/linkedin-profile-picture
/guides/open-to-work-frame
/guides/png-vs-svg
/guides/why-is-my-pdf-so-big
```

That's 33 URLs in total. Leave out any converter page skipped in §5.2.

---

## 9. QA checklist (agent runs before handing back)

- [ ] Every `[VERIFY]` resolved or its sentence deleted; no `{{placeholder}}` left except `{{GSC_TOKEN}}`, `{{INDEXNOW_KEY}}`, `{{LINKEDIN_URL}}` and `{{CONTACT_LINK}}` if Thomas hasn't supplied them (list these in the handover).
- [ ] Free vs Pro ZIP conflict (§0) resolved and consistent on /profile-picture-maker, /profile-picture-size and /pro.
- [ ] View-source of each page shows the H1, intro, all sections and FAQs as static HTML.
- [ ] Each page has exactly one H1 and a unique title (≤60 chars, where possible) and meta description (≤155).
- [ ] JSON-LD validates in validator.schema.org with no errors; visible FAQs = FAQPage entries.
- [ ] Rich Results Test: Breadcrumb detected on tool pages, Article on guides.
- [ ] All new URLs return 200, are in the sitemap, have a self-canonical, and are linked from at least two internal pages.
- [ ] No internal 404s (run a link crawler over the site).
- [ ] Redirect checks from T9 pass.
- [ ] Lighthouse thresholds from T11 met on mobile.
- [ ] Each tool still works with the new copy around it. Smoke-test every tool page once.
- [ ] Handover note listing: pages added, pages skipped and why, claims deleted, open placeholders.

---

## 10. Not for the agent: off-site tasks for Thomas

These build authority, which the site can't do by itself.

1. **Google Search Console:**
   - Add the `studio.rynell.org` property and get the verification token (T6).
   - Submit the sitemap once it's live.
   - Request indexing for the homepage and the top 5 tool pages.
2. **Bing Webmaster Tools:** already verified. Submit the sitemap and turn on IndexNow.
3. **Link from your own sites:** rynell.org (portfolio project entry plus footer link), Motkarta, record.rynell.app and picker.rynell.app footers ("Tools by Rynell Studio").
4. **Directories:**
   - AlternativeTo: list against Canva, Adobe Express, TinyPNG, iLovePDF and Vectorizer.
   - Product Hunt launch.
   - Two or three "free online tools" directories.
5. **LinkedIn:** post the open-to-work and hiring frames with a before/after of your own photo. This is the exact audience for those pages.
6. **Dribbble/Behance:** a case study of the Studio brand that links to the site.
7. **After 4–6 weeks:** export the Search Console Performance report (queries and pages) and bring it back for step 3: find pages with impressions but low clicks, rewrite their titles, and decide which converter pages to add next.
