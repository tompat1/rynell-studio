# SEO step 3: studio.rynell.org

Brief for the coding agent. Step 2 (seo_step2.md) is live. A check on 24 December 2026 found three things to fix, plus two new jobs:

1. Confirm or add the JSON-LD structured data.
2. Add Google Search Console verification.
3. Correct one line on the About page, once Thomas confirms the wording.
4. Add privacy-friendly analytics.
5. Make Pro visible on the homepage and inside the tools.

Section 6 lists off-site tasks for Thomas; the agent does not do those.

---

## Prompt to give the agent

```
Read seo_step3.md in full before changing anything. seo_step2.md is the earlier brief. Use it as a reference for anything this file refers back to.

1. Work on a new branch, section by section in the order of this file, and commit after each section.
2. Never invent features, prices or claims. Resolve every [VERIFY] against the code, or delete the sentence.
3. Don't change how any tool works, apart from the small UI additions in §5. Smoke-test every tool page at the end.
4. Leave placeholders ({{...}}) as they are unless the value is already in the repo.
5. Don't deploy, merge or push to production. Stop when the branch is ready.
6. Skip §6. That part is for Thomas.

When you're done, run the §7 checklist and give me a handover note with:
- what you found for JSON-LD (present, partly there or missing) and what you changed
- every claim you changed or deleted
- the event names you implemented
- open placeholders
- anything you couldn't do or disagreed with
```

---

## 0. Rules

- Same rules as seo_step2.md §0: no invented features, `[VERIFY]` means check in the code or delete, copy goes in the static HTML, and keep the brand voice and British spelling.
- **The privacy promise comes first.** The site promises that files never leave the browser. Nothing in this step may send file contents, file names, image data or form text to any third party, analytics included.

---

## 1. Structured data: confirm, then fix

A text-based fetch found no JSON-LD on `/`, `/about`, `/guides`, `/png-to-svg` or `/image-to-vector`. That tool can miss `<script>` tags, so check first.

1. Look at the built HTML (view-source or `curl`) for `/`, `/png-to-svg`, `/about` and `/guides/png-vs-svg`, and search for `application/ld+json`.
2. **If it's present:** validate every page type with validator.schema.org and Google's Rich Results Test. Fix any errors. Make sure FAQPage entries match the visible FAQs exactly.
3. **If it's missing or partial:** implement seo_step2.md §2 in full:
   - WebSite and Person on the homepage
   - WebApplication, BreadcrumbList and FAQPage on every tool page
   - two offers on /pro (free and €7)
   - Article and BreadcrumbList on each guide
   - CollectionPage and BreadcrumbList on /guides
   - AboutPage on /about, with `mainEntity` pointing to the Person
4. Generate the JSON-LD server-side, from the same data that renders the page (title, description, FAQs, breadcrumb), so the two can't drift apart.

**Done when:**
- `curl -s https://studio.rynell.org/png-to-svg | grep -c 'application/ld+json'` returns ≥ 1.
- The Rich Results Test detects Breadcrumb on tool pages and Article on guides, with 0 errors.

---

## 2. Google Search Console verification

The homepage has the Bing tag (`msvalidate.01`) but no Google tag.

- Add `<meta name="google-site-verification" content="{{GSC_TOKEN}}">` next to the Bing tag, on the homepage only.
- If Thomas says he verified through DNS instead, skip this and note it in the handover.

**Done when:** the tag is in view-source of `/`, with the placeholder if no token has been supplied.

---

## 3. About page: location line

The About page currently describes Thomas as "a digital designer in Stockholm". He is Swedish-born and based in the Tricity area of Poland. Thomas confirms the wording before this goes live.

- **Default replacement** (use it unless Thomas gives another):
  > Rynell Studio is a small, loud set of creative tools made by **Thomas Rynell**, a Swedish digital designer based in Poland.
- Leave the rest of the page as it is.
- Check that the Person JSON-LD (§1) doesn't claim a location. Leave `address`/`homeLocation` out.

`[VERIFY with Thomas]` Before merging, list this change in the handover note so he can approve it or give his own wording.

---

## 4. Privacy-friendly analytics

**Goal:** find out which tools get used, which pages bring visitors, and how many reach /pro and buy, without cookies, without a consent banner and without breaking the "your files stay on your device" promise.

### 4.1 Tool choice
- Use **Plausible** (hosted, EU) or **Umami** (self-hosted, or Umami Cloud), whichever fits the hosting. Both are cookieless and collect no personal data.
- Load the script with `defer`, on every page, from the provider's domain or a first-party proxy path (`/js/a.js` → provider) so ad blockers don't hide most of the data. `[VERIFY: proxy support on the current host]`
- Config placeholders: `{{ANALYTICS_PROVIDER}}`, `{{ANALYTICS_DOMAIN}}` and `{{ANALYTICS_SCRIPT_URL}}`.

### 4.2 Events

Send events with **no file data** of any kind: no names, sizes, dimensions, text the user typed, or colours. Only the properties listed below.

| Event | When | Properties (allowed values only) |
|---|---|---|
| `tool_start` | A user adds a first file or starts editing in a tool | `tool`: profile-pic \| convert \| vector \| gif \| remove-bg \| compress-pdf \| json-csv |
| `tool_export` | A user downloads a result | `tool` (as above), `format`: png \| jpg \| webp \| avif \| svg \| ico \| gif \| pdf \| csv \| zip |
| `pro_hint_click` | A user clicks a Pro hint inside a tool (§5.2) | `tool`, `feature` (slug from the Pro feature list) |
| `pro_cta_click` | A user clicks any "Go Pro" link | `location`: nav \| home \| tool \| footer \| about \| guide |
| `pro_checkout_start` | A user leaves for the Polar checkout | none |
| `pro_unlock` | A licence key is accepted | none |
| `tip_click` | A user clicks the tip jar | none |
| `guide_cta_click` | A user clicks the "Try it" block in a guide | `guide` (slug) |

- Fire `tool_start` at most once per tool per page view.
- If the provider supports revenue goals, put the €7 on `pro_unlock` only. `[VERIFY]` Polar returns to the site after payment. If it doesn't, rely on Polar's own sales numbers and leave revenue out.
- Set up goals in the dashboard for `pro_checkout_start`, `pro_unlock` and `tool_export`.
- Wrap all tracking calls so a blocked or failed script never throws or breaks a tool: `window.plausible?.(...)` or a no-op stub.

### 4.3 Privacy page and copy
- Update /privacy with a short section, filling in the provider:
  > **Analytics.** We use {{provider}}, a privacy-friendly analytics service, to count page visits and which tools are used. It sets no cookies and collects no personal data. Your files, and anything you type into the tools, are never sent to it or anywhere else.
- Check every "nothing leaves your browser" claim across the site. They're true for **files and tool input**. If a sentence says or implies that *nothing at all* is sent (e.g. "no data ever leaves your device"), reword it to be about your files. List each change in the handover.

**Done when:**
- The dashboard shows page views and test events from a local or staging run.
- No event payload contains anything beyond the properties in §4.2. Check this in the network tab.
- With the analytics script blocked, every tool still works and the console shows no errors.

---

## 5. Make Pro visible

Right now the homepage shows no price, and the Pro extras only appear on /pro. People are most ready to pay when they hit a limit, so show Pro where that happens, without nagging.

**Rules:**
- No pop-ups, no modals that interrupt a task, no countdowns.
- Never hide or weaken a free feature to make Pro look better.
- Use only the facts on /pro: €7, paid once, no subscription, no account, a licence key by email, 24 extras across four tools, a 14-day refund, Polar as merchant of record.

### 5.1 Homepage Pro strip
Add a compact section after the tool sections and before "Made by Thomas Rynell", in the existing brand style:

> **GO PRO. €7, ONCE.**
> 24 extras across Profile Pic, GIF Maker, Convert and Vector: premium frames, batch export, video to GIF, colour layers and more. No subscription, no account. 14-day refund.
> [See what's in Pro →](/pro)

Link → /pro, event `pro_cta_click` (`location: home`).

`[VERIFY]` Each example feature is on the /pro list. Batch export depends on how the seo_step2 ZIP conflict was resolved. If that ended up free, replace it with another Pro feature.

### 5.2 In-tool Pro hints
In each of the four tools, show the Pro features in the place they'd naturally sit (e.g. the "Batch" toggle in Convert, "Colour layers" in Vector, "Video export" in GIF Maker, premium frames in the Profile Pic frame picker):

- Show them **visibly locked**: the normal control in a muted state with a small "PRO" pill.
- On click or tap, show a short inline note under the control, not a modal:
  > **{Feature}** is part of Pro. €7 once, unlocks every Pro extra in this browser. [Get Pro →](/pro#{feature-slug}) · [I have a key](#)
- The "I have a key" link opens the existing licence-key entry.
- Event `pro_hint_click` (`tool`, `feature`). The "Get Pro" link also fires `pro_cta_click` (`location: tool`).
- Hide all hints once Pro is unlocked.
- Add an `id` to each feature on /pro so `/pro#{feature-slug}` scrolls to it, and highlight the target briefly.

`[VERIFY]` Some locked controls may already exist. If so, restyle them to match this pattern instead of adding duplicates. List which features got hints in the handover.

### 5.3 After a free export
Under the download button, after a successful export, show one quiet line:

> Made something good? [Tip the studio](buy.polar.sh link) or [go Pro for €7](/pro).

Show it once per session, never more. Events `tip_click` and `pro_cta_click` (`location: tool`).

### 5.4 Nav label
Rename "Let's go Pro" to **"Pro · €7"**, keeping the brand style. If the style needs a longer label, use "Go Pro · €7".

**Done when:**
- The price is visible on the homepage and in the nav.
- Every tool shows at least one Pro hint, and the hints disappear once Pro is unlocked.
- Every free feature still works exactly as before.

---

## 6. Not for the agent: Thomas's tasks

1. **Search Console:**
   - Verify the property, by meta tag (§2) or DNS.
   - Submit `https://studio.rynell.org/sitemap.xml`.
   - Request indexing for `/`, `/profile-picture-maker`, `/linkedin-profile-picture-frame`, `/open-to-work-frame`, `/image-to-vector` and `/compress-pdf`.
2. **Bing Webmaster Tools:** submit the sitemap and turn on IndexNow.
3. **About page:** approve the location line in §3, or send your own wording.
4. **Links from your own sites:** a Rynell Studio project entry and footer link on rynell.org, plus footer links on Motkarta, record.rynell.app and picker.rynell.app ("Tools by Rynell Studio").
5. **Listings:**
   - AlternativeTo: list against Canva, Adobe Express, TinyPNG, iLovePDF and Vectorizer.
   - Product Hunt launch.
   - Two or three free-tool directories.
6. **LinkedIn:** a post showing the open-to-work and hiring frames, with a before and after of your own photo.
7. **Dribbble or Behance:** a case study of the Studio brand that links to the site.
8. **Around early February 2027:** export the Search Console Performance report (queries and pages) and the analytics data on tool use and Pro conversion, and bring both back for step 4.

---

## 7. QA checklist (agent)

- [ ] JSON-LD present on all page types, validated with 0 errors (§1).
- [ ] Google verification tag present, or DNS noted (§2).
- [ ] About line changed and flagged for Thomas's approval (§3).
- [ ] Analytics loads, test events arrive, payloads contain only the allowed properties, and tools work with analytics blocked (§4).
- [ ] /privacy updated, and every "nothing leaves your browser" claim checked and reworded where needed (§4.3).
- [ ] Homepage Pro strip, nav label, in-tool hints and post-export line in place. No modals. Free features unchanged (§5).
- [ ] `/pro#{feature}` anchors work.
- [ ] Lighthouse mobile still ≥ 90 Performance and ≥ 95 SEO and Accessibility on `/`, `/png-to-svg` and `/profile-picture-maker`.
- [ ] Every tool smoke-tested once.
- [ ] Handover note written (see the prompt at the top).
