// The guides (seo_step2.md §6): long-tail articles that link to the tools.
// Each one is a route of kind 'guide' with Article JSON-LD and a "Studio › Guides › …" breadcrumb.
// Body: sections of blocks, the same format as tool pages (see pages/RichText.jsx).

const guide = (g) => ({ kind: 'guide', page: 'guide', section: 'guides', priority: 0.6, published: '2026-12-21', ...g });

export const GUIDES = [
  guide({
    path: '/guides/linkedin-profile-picture',
    title: 'LinkedIn profile picture: size, crop and frame tips (2026)',
    description:
      'The right LinkedIn profile picture size, how the circle crop works, what makes a good headshot, and how to add a custom frame. Short and practical.',
    h1: 'The LinkedIn profile picture guide',
    crumb: 'LinkedIn profile picture',
    summary: 'The right size, the circle crop, what makes a good headshot and when to add a frame.',
    lead: 'Your LinkedIn photo is the first thing people see next to your name: in search results, comments, messages and recruiter lists. It shows up at thumbnail size most of the time, so small details matter more than you’d think.',
    sections: [
      { h: 'The right size', blocks: ['Upload a square image of at least 1080 × 1080 px. LinkedIn crops it to a circle and shrinks it, and starting large gives the platform enough detail to keep it sharp. Save as PNG if your picture has a frame or text, so the edges stay crisp. More apps are in the [profile picture size guide](/profile-picture-size).'] },
      { h: 'Design for the circle', blocks: ['The corners of your square are cut off. Keep your face in the middle third, roughly centred, with a little space above your head. Anything near the corners (text, logos, frame details) can disappear.'] },
      { h: 'What makes a good LinkedIn photo', blocks: [{ list: [
        '**Your face, recently.** People should recognise you on a video call.',
        '**Head and shoulders.** Full-body shots become tiny at thumbnail size.',
        '**Even light.** Face a window rather than standing with it behind you.',
        '**A quiet background.** Busy backgrounds compete with your face. A plain colour, or a [removed background](/remove-background-profile-picture) swapped for a brand colour, works well.',
        '**Look like you do at work.** Match how you’d show up to a meeting in your field.'
      ] }] },
      { h: 'Check it at thumbnail size', blocks: ['Before you upload, look at your picture at the size LinkedIn shows it next to a comment: roughly the size of a fingertip. Fine detail, thin text and busy backgrounds disappear first. The “On a profile” preview in the [profile picture maker](/profile-picture-maker) shows your picture next to a post and a comment, so you can see it the way others will.'] },
      { h: 'What to avoid', blocks: [{ list: ['Group photos, where people have to guess which face is yours.', 'Sunglasses, hats that shade your eyes, and heavy filters.', 'A logo instead of your face on a personal profile. Logos belong on company pages.', 'A photo that’s ten years old. Update it when your look changes.'] }] },
      { h: 'Should you add a frame?', blocks: ['A frame is a quick way to say something without words: you’re hiring, open to work, speaking at an event, or part of a campaign. LinkedIn has built-in frames, but they come in fixed wording. A custom frame lets you choose the words and the colours. [Make a LinkedIn profile picture frame](/linkedin-profile-picture-frame). Keep the text to one to three words so it survives thumbnail size.'] },
      { h: 'Your banner matters too', blocks: ['LinkedIn shows a wide banner behind your photo, and the two are seen together. A plain colour or simple pattern that matches your frame ties them into one look; a busy photo banner fights your face for attention. [Pro](/pro) makes a matching LinkedIn cover in your frame colours and font.'] },
      { h: 'Use the same photo everywhere', blocks: ['When your picture matches across LinkedIn, Slack, X and email, people recognise you faster. Export one version per app from the [profile picture maker](/profile-picture-maker). Each one is sized for that app’s crop.'] }
    ],
    tryIt: { href: '/linkedin-profile-picture-frame', label: 'LinkedIn profile picture frame' },
    related: ['/linkedin-profile-picture-frame', '/profile-picture-size', '/remove-background-profile-picture', '/profile-picture-maker']
  }),
  guide({
    path: '/guides/open-to-work-frame',
    title: '#OpenToWork frame: when to use it and how to customise it',
    description: 'What the open-to-work frame signals, when it helps, quieter alternatives, and how to make one in your own colours and words.',
    h1: 'The open-to-work frame, explained',
    crumb: 'Open-to-work frame',
    summary: 'What the green frame signals, when it helps, and quieter ways to say you’re looking.',
    lead: 'The green #OpenToWork frame is one of the most recognisable signals on LinkedIn. It tells recruiters and your network that you’re looking. Whether it helps depends on your field, your seniority and how you want to come across.',
    sections: [
      { h: 'What the frame does, and doesn’t do', blocks: ['The frame is a visual signal to people who see your photo. It doesn’t put you into recruiter searches on its own. That comes from switching on open-to-work in your LinkedIn job preferences, where you can choose to show it to recruiters only. Many people do both. Some only use the private setting.'] },
      { h: 'Reasons to use it', blocks: [{ list: [
        'Your network can’t help if it doesn’t know you’re looking.',
        'It invites messages from people who’d otherwise not reach out.',
        'In many fields it’s completely normal and carries no stigma.',
        'People scanning a long list of profiles spot it in a second.'
      ] }] },
      { h: 'Reasons to think twice', blocks: [{ list: [
        'You’re employed and don’t want your current employer to see it.',
        'In some senior or client-facing roles, people prefer a quieter signal.',
        'The bright green dominates your photo.'
      ] }] },
      { h: 'Quieter alternatives', blocks: ['You don’t have to choose between the loud green frame and nothing. A custom frame in a muted colour, or wording like “Open to new roles” or “Available for freelance”, sends the same message in your own tone. Some people match it to their brand colour so it looks deliberate rather than generic. Whatever you choose, keep the wording short enough to read at thumbnail size.'] },
      { h: 'How to make a custom one', blocks: [{ steps: [
        'Open the [#OPEN TO WORK frame tool](/open-to-work-frame).',
        'Add your photo and position it.',
        'Choose your colours and wording.',
        'Preview it next to a post and a comment.',
        'Download the PNG and upload it to LinkedIn. Remove LinkedIn’s own frame first so they don’t stack.'
      ] }] },
      { h: 'Tell your network, too', blocks: ['The frame says you’re looking. A short post says what for. Two or three sentences on the kind of role, the field and what you’re good at give people something they can forward. Pin it to your profile’s featured section if you can, so it’s there for anyone who clicks your photo.'] },
      { h: 'Match it across apps', blocks: ['Recruiters and old colleagues may find you on Slack communities, X or your own portfolio, not only on LinkedIn. Using the same frame everywhere repeats the message. The [profile picture maker](/profile-picture-maker) exports a version sized for each app.'] },
      { h: 'When you’ve landed the job', blocks: ['Swap back to your plain photo, or use the same tool to make a short-lived “Starting at…” frame to announce the new role. Then switch off open-to-work in your job preferences too.'] },
      { h: 'Wording ideas', blocks: ['Short wording survives thumbnail size best. Some that work:', { list: ['Open to work', 'Open to new roles', 'Available for freelance', 'Seeking: UX roles', 'Open to work · Stockholm'] }, 'Keep your story consistent. If the frame says “Open to new roles”, your headline and About section should say what kind.'] }
    ],
    tryIt: { href: '/open-to-work-frame', label: 'Make your open-to-work frame' },
    related: ['/open-to-work-frame', '/linkedin-profile-picture-frame', '/hiring-frame']
  }),
  guide({
    path: '/guides/png-vs-svg',
    title: 'PNG vs SVG: when to vectorise a logo (and when not to)',
    description: 'The difference between PNG and SVG, which to use for logos, icons and photos, and how to turn a PNG logo into a clean SVG.',
    h1: 'PNG vs SVG: which one, when',
    crumb: 'PNG vs SVG',
    summary: 'Pixels or shapes: which format suits logos, icons and photos, and how to trace a PNG.',
    lead: 'Ask a designer for “the logo” and you’ll often get both a PNG and an SVG. They look the same on screen, but they work in completely different ways.',
    sections: [
      { h: 'The short version', blocks: [{ list: [
        '**PNG** is pixels: a fixed grid of coloured squares. Great for screenshots, photos with transparency and anything that won’t be resized much.',
        '**SVG** is shapes: lines and curves described in code. It scales to any size without going blurry and is usually tiny for simple graphics.'
      ] }] },
      { h: 'Use SVG for', blocks: ['Logos, icons, simple illustrations, website graphics that must look sharp on every screen, and anything that goes from favicon to billboard. You can also change SVG colours with CSS and edit it in Figma, Illustrator or Inkscape. SVGs stay crisp on high-resolution phone and laptop screens without a 2× or 3× version.'] },
      { h: 'Use PNG for', blocks: ['Screenshots, photos that need a transparent background, complex artwork with textures and gradients, and places that don’t accept SVG: many email clients, social platforms and office apps. Need one from an SVG? [Convert SVG to PNG](/svg-to-png).'] },
      { h: 'Only have your logo as a PNG?', blocks: ['You can trace it. A vector tracer looks at the edges and colour areas in the image and redraws them as shapes. On a clean logo with a few flat colours, the result is often good enough to use straight away, and easy to tidy in a vector editor if not. [Trace a PNG to SVG](/png-to-svg), or start from a [JPG](/jpg-to-svg).'] },
      { h: 'What won’t trace well', blocks: ['Photos, soft shadows, gradients and textured artwork become thousands of tiny shapes. The file gets heavy and stops looking like the original. For those, keep a raster format and [compress it](/compress-image) or use [WebP](/png-to-webp) instead.'] },
      { h: 'Which file is smaller?', blocks: ['For a simple logo, an SVG is often just a few kilobytes, smaller than any PNG of it. A detailed trace of a photo goes the other way: thousands of shapes can add up to megabytes, more than the PNG it came from. If the SVG ends up heavier than the PNG, the image probably wasn’t a good fit for vector.'] },
      { h: 'Transparency and favicons', blocks: ['Both PNG and SVG support transparent backgrounds; JPG doesn’t. Browser tabs want a favicon as an ICO or PNG rather than a large SVG logo, so make one from your mark with the [favicon generator](/image-to-favicon).'] },
      { h: 'Editing an SVG', blocks: ['An SVG is a text file of shapes, so you can open it in Figma, Illustrator or Inkscape to tidy curves or change colours, or in a code editor to change a colour by hand. The [Vector](/image-to-vector) tool shows the SVG code and lets you recolour each colour layer before you download.'] },
      { h: 'A tip for cleaner traces', blocks: ['Start from the biggest, sharpest file you have, on a plain or transparent background, with as few colours as possible. Clean input means a clean SVG. Keep the PNG version too: some places will always ask for one.'] }
    ],
    tryIt: { href: '/image-to-vector', label: 'Image to vector' },
    related: ['/png-to-svg', '/jpg-to-svg', '/svg-to-png', '/image-to-vector']
  }),
  guide({
    path: '/guides/why-is-my-pdf-so-big',
    title: 'Why is my PDF so big? (And how to shrink it)',
    description: 'What makes PDFs large, why some barely compress, and how to get a PDF under an email or upload limit without ruining the text.',
    h1: 'Why is my PDF so big?',
    crumb: 'Why is my PDF so big?',
    summary: 'What makes a PDF heavy, why some barely shrink, and how to get one under a size limit.',
    lead: 'You exported a ten-page document and it’s 40 MB. Or a form you need to submit has a 5 MB limit. Here’s what’s going on, and what to do about it.',
    sections: [
      { h: 'It’s almost always the images', blocks: ['Text takes up very little space in a PDF. Images take up a lot: scanned pages, photos, and design exports that embed images at full print resolution. A single high-resolution photo can weigh more than a hundred pages of text.'] },
      { h: 'Common culprits', blocks: [{ list: [
        '**Scans:** every page is a full-page image.',
        '**Design exports:** “print quality” settings keep images at full resolution.',
        '**Phone photos dropped into a document** at their original size.',
        '**Embedded fonts**, a small contributor, mostly in large font families.'
      ] }] },
      { h: 'How compression helps', blocks: ['Compressing a PDF mainly means shrinking and recompressing those images: lowering their resolution to what a screen needs, re-encoding them more efficiently, or converting them to grayscale. Text stays as text, so it’s still sharp and searchable.'] },
      { h: 'Why some PDFs barely shrink', blocks: ['If your PDF is mostly text, there’s little to compress. It’s probably already small. Grayscale or lower resolution can still help if there are a few image-heavy pages. Squeezing a text-only PDF harder won’t change much, and Extreme squeeze would only make the text unsearchable.'] },
      { h: 'Check what’s inside first', blocks: ['Before you compress, think about what’s in the file. Count the pages with photos, scans or big illustrations: those pages carry the weight. A report with a photo on every page will shrink a lot. A contract that’s all text won’t, and doesn’t need to.'] },
      { h: 'Pick the right level', blocks: ['In the [PDF compressor](/compress-pdf):', { list: [
        '**Smart balanced** suits everyday documents.',
        '**Web & email** targets attachment and upload limits.',
        '**Extreme squeeze** turns each page into an image. It’s great for scans, but the text can no longer be selected or searched.'
      ] }] },
      { h: 'Email and upload limits', blocks: ['Many email services cap attachments at around 20 to 25 MB, and upload forms often ask for much less, sometimes 2 or 5 MB. Aim a little under the limit, because some services add overhead when they encode the file. If a PDF still won’t fit after compression, split it or send a link instead.'] },
      { h: 'Grayscale: when it’s worth it', blocks: ['Colour images take more space than grayscale ones. For scanned letters, forms and printed text, grayscale loses nothing you’ll miss and can cut the file noticeably. The [PDF compressor](/compress-pdf) has a grayscale option alongside its presets. Keep colour for photos, charts and anything where colour carries meaning.'] },
      { h: 'Prevent it next time', blocks: ['Resize photos before you place them ([compress images](/compress-image) helps), export with a “screen” or “web” preset instead of “print”, and avoid scanning at higher resolution than you need.'] },
      { h: 'Is it safe to compress private documents online?', blocks: ['It depends on the tool. Many upload your file to a server. This one runs in your browser: the PDF is read and rebuilt on your device and never uploaded.'] }
    ],
    tryIt: { href: '/compress-pdf', label: 'Compress a PDF' },
    related: ['/compress-pdf', '/compress-image', '/convert']
  })
];
