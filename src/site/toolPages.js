// SEO tool pages. Each loads one tool, in the right mode, with copy written for that one job.
// Claims must stay true to the code: every tool here runs in the browser and uploads nothing.
// /images-to-gif was dropped: same tool, same mode and same intent as /gif-maker (see TRIM-NOTES B2).

// Breadcrumb section per tool (see breadcrumbs.js); a page can override it.
const SECTION_BY_TOOL = { profile: 'profile', convert: 'convert', vector: 'vector', gif: 'gif' };
const page = (p) => ({ kind: 'tool', priority: 0.8, category: 'MultimediaApplication', section: SECTION_BY_TOOL[p.tool], ...p });

export const TOOL_PAGES = [
  // ---------- Profile Pic ----------
  page({
    path: '/profile-picture-maker',
    tool: 'profile',
    group: 'Profile Pic',
    title: 'Profile picture maker with frames · Free, no sign-up',
    description:
      'Make a framed profile picture for LinkedIn, Instagram, TikTok, Slack and 6 more apps. Add a badge, check how it looks, download PNGs. Free and private.',
    h1: 'Profile picture maker',
    crumb: 'Profile picture maker',
    appName: 'Profile Pic',
    lead: 'Put a frame and a short badge on your photo, see it at the size people will actually see it, and download a ready version for 10 apps. Your photo never leaves your browser.',
    steps: [
      'Add up to six photos and pick the one you like best. Drag to move it, zoom and rotate until your face sits in the middle.',
      'Choose a frame (arc, ring, badge or gradient), type your badge text and pick colours that match your brand.',
      'Pick an app to preview the crop, then download that PNG, or all 10 at once in one ZIP.'
    ],
    notes: [
      'Each app crops your picture differently. Most use a circle; Slack uses a rounded square. Profile Pic keeps the frame and text inside each app’s crop, so nothing is cut off at the edge.',
      'The “On a profile” preview shows your picture next to a post and a comment, at the tiny sizes where a busy frame stops being readable.'
    ],
    faq: [
      { q: 'Is it free?', a: 'Yes. Every frame, badge and app size shown here is free, without a watermark or an account.' },
      { q: 'Are my photos uploaded?', a: 'No. Everything happens in your browser, and closing the tab clears it.' }
    ],
    related: ['/linkedin-profile-picture-frame', '/open-to-work-frame', '/profile-picture-size', '/remove-background-profile-picture']
  }),
  page({
    path: '/linkedin-profile-picture-frame',
    tool: 'profile',
    group: 'Profile Pic',
    title: 'LinkedIn profile picture frame · Custom text and colours',
    description:
      'Add a custom frame to your LinkedIn profile picture: your own words, your colours, curved text. Preview it next to a post, then download a PNG.',
    h1: 'LinkedIn profile picture frame',
    crumb: 'LinkedIn frame',
    appName: 'Profile Pic',
    lead: 'LinkedIn’s built-in frames come in a few fixed phrases and colours. Here you write your own text, pick your own colours and bake the frame into the photo, ready to upload.',
    steps: [
      'Add your photo. LinkedIn is already selected, so the preview shows its circular crop.',
      'Pick a frame style, type your text (it starts with # automatically) and choose a frame colour and a text colour.',
      'Open “On a profile” to see it at post and comment size, then download the 1080 × 1080 PNG and upload it in LinkedIn.'
    ],
    notes: [
      'Short text reads best. On LinkedIn your picture is often shown at about the size of a fingertip, so two or three words in strong contrast beat a full sentence.',
      'Because the frame is part of the image, everyone who sees your photo sees it, on every device and in every LinkedIn view.'
    ],
    faq: [
      { q: 'Will this replace LinkedIn’s own frame?', a: 'Use one or the other. If you upload a framed picture, turn LinkedIn’s frame off so they don’t stack.' },
      { q: 'What size should I upload?', a: 'Use the 1080 × 1080 PNG this tool makes. LinkedIn scales it down and keeps it sharp.' }
    ],
    related: ['/open-to-work-frame', '/hiring-frame', '/profile-picture-maker']
  }),
  page({
    path: '/open-to-work-frame',
    tool: 'profile',
    toolProps: { initialPreset: 'open' },
    group: 'Profile Pic',
    title: '#OPEN TO WORK frame for your profile picture · Free',
    description:
      'Add an #OPEN TO WORK frame to your profile picture in your own colours and type, then use it on LinkedIn and 9 other apps. Free, private, no sign-up.',
    h1: '#OPEN TO WORK frame',
    crumb: 'Open to work frame',
    appName: 'Profile Pic',
    lead: 'Looking for your next role? Add an #OPEN TO WORK frame to your photo in a colour that fits you, and use the same picture on every app recruiters might find you on.',
    steps: [
      'Add a clear, well-lit photo. The #OPEN TO WORK text and a green frame are already set up.',
      'Change the green if you like, adjust the frame thickness and text size, or swap the arc for a ring or a badge.',
      'Download the LinkedIn version, or all 10 apps in one ZIP, so the message is the same everywhere.'
    ],
    notes: [
      'Want a more specific message? Replace the text with your field, for example #UX DESIGNER or #OPEN TO REMOTE. Up to 28 characters fit.',
      'Keep a copy without the frame. When you’ve found your job, you can switch back in a minute.'
    ],
    faq: [
      { q: 'Is this the same as LinkedIn’s Open to Work feature?', a: 'No. LinkedIn’s setting also tells recruiters through its own tools. This frame is only the visual, and it works on any app.' },
      { q: 'Can I hide the frame from my current employer?', a: 'No. The frame is part of the picture, so anyone who sees the photo sees it.' }
    ],
    related: ['/hiring-frame', '/linkedin-profile-picture-frame', '/profile-picture-size']
  }),
  page({
    path: '/hiring-frame',
    tool: 'profile',
    toolProps: { initialPreset: 'hiring' },
    group: 'Profile Pic',
    title: '#HIRING profile picture frame · Free and private',
    description:
      'Tell people you’re hiring with a #HIRING frame on your profile picture. Pick your brand colours, check it at small sizes and download it for 10 apps.',
    h1: '#HIRING frame',
    crumb: 'Hiring frame',
    appName: 'Profile Pic',
    lead: 'Recruiting? Your profile picture shows up next to every post and comment you write. A #HIRING frame turns each one into a small job ad, in your company colours.',
    steps: [
      'Add your photo. The #HIRING text and a purple frame are ready to go.',
      'Set the frame to your brand colour, check that the text colour has enough contrast, and pick arc, ring or badge.',
      'Download it for LinkedIn, or all 10 apps in one ZIP so your team pages, Slack and X match.'
    ],
    notes: [
      'Hiring for one role? Name it: #HIRING DESIGNERS or #HIRING IN BERLIN tells people at a glance whether to reach out.',
      'Several people on a team can use the same colours and frame style, so your posts look like they belong together.'
    ],
    faq: [
      { q: 'Does it work for a company logo?', a: 'Yes. Upload the logo instead of a photo and pick a background colour behind it.' },
      { q: 'Can I add our company font?', a: 'Not your own font, but Pro adds four bold display fonts for the badge text.' }
    ],
    related: ['/open-to-work-frame', '/linkedin-profile-picture-frame', '/profile-picture-maker']
  }),
  page({
    path: '/profile-picture-size',
    tool: 'profile',
    group: 'Profile Pic',
    title: 'Profile picture size for 10 apps · Crop shapes explained',
    description:
      'Which profile picture size and crop shape LinkedIn, Instagram, TikTok, Slack, X and 5 more apps use, and a free tool that makes the right file for each.',
    h1: 'Profile picture size guide',
    crumb: 'Profile picture size',
    appName: 'Profile Pic',
    sizeTable: true,
    lead: 'One square photo can work everywhere, as long as it’s big enough and nothing important sits in the corners. Here’s what each app does with your picture, and the file Profile Pic makes for it.',
    steps: [
      'Start from a square of at least 1080 × 1080 px, with your face in the middle third.',
      'Keep text and frames away from the corners: nine of these apps crop to a circle.',
      'Download each app’s version below; the frame is pulled in slightly where an app crops tighter.'
    ],
    notes: [
      'Slack is the exception: it shows a rounded square, and its help pages ask for 512 × 512 to 1024 × 1024 px, so Profile Pic exports 1024 px for Slack.',
      'Apps shrink your picture to a few dozen pixels next to posts and messages. Check the small preview before you upload: thin text and fine detail disappear first.'
    ],
    faq: [
      { q: 'Should I upload a PNG or a JPG?', a: 'Every app here accepts both. PNG keeps text and frame edges crisp, which is why Profile Pic exports PNG.' },
      { q: 'Why does my picture look blurry?', a: 'Usually the original was too small or was cropped from a larger photo. Start from at least 1080 px.' }
    ],
    related: ['/profile-picture-maker', '/linkedin-profile-picture-frame', '/remove-background-profile-picture']
  }),
  page({
    path: '/remove-background-profile-picture',
    tool: 'profile',
    group: 'Profile Pic',
    title: 'Remove a profile picture background · Free, in-browser',
    description:
      'Remove the background from your profile picture and replace it with a colour, right in your browser. Your photo is never uploaded. Free, no sign-up.',
    h1: 'Remove the background from a profile picture',
    crumb: 'Remove background',
    appName: 'Profile Pic',
    lead: 'Swap a messy wall or a grey studio backdrop for a clean colour that matches your frame. A person-detection model finds you in the photo, not just the colours around you, so your hair, glasses and shoulders come out clean, in a second or two. It all happens in your browser: your photo is never uploaded.',
    steps: [
      'Add a photo where your head and shoulders are clearly visible.',
      'Press “Remove background”. The first time, the tool loads its model (about 4 MB); after that it’s instant. Use “Edge softness” for a crisper or softer outline.',
      'Pick a background colour, add a frame if you want one, and download.'
    ],
    notes: [
      'How it works: a small person-segmentation model (Google’s MediaPipe Selfie Segmenter) finds you in the photo, and everything else is removed. The model runs in your browser and is loaded from this site, so your photo is never sent anywhere.',
      'It’s made for people: one person, head and shoulders, works best. Very fine flyaway hair gets a slightly soft edge, and objects you hold may be treated as background.'
    ],
    faq: [
      { q: 'The edge around my hair looks too sharp or too soft. What helps?', a: 'Move the “Edge softness” slider: lower gives a crisper outline, higher blends the edge into the new colour.' },
      { q: 'Can I keep a transparent background?', a: 'Yes. Pick the checkered “transparent” swatch; the PNG keeps the transparency.' }
    ],
    related: ['/profile-picture-maker', '/profile-picture-size', '/compress-image']
  }),

  // ---------- Convert ----------
  page({
    path: '/convert',
    tool: 'convert',
    toolProps: { preset: { mode: 'image' } },
    group: 'Convert',
    title: 'Convert images, PDFs and JSON online · Free, private',
    description:
      'Convert between PNG, JPG, WebP, AVIF, SVG and ICO, shrink PDFs and turn JSON into CSV. Everything runs in your browser: no uploads, no sign-up.',
    h1: 'Convert images, PDFs and data',
    crumb: 'Convert',
    appName: 'Convert',
    lead: 'One converter for the files you deal with every week: images, PDFs and JSON. Drop a file in and it’s handled on your own device.',
    steps: [
      'Drop in an image, an SVG, a PDF or a JSON file. Convert switches to the right mode.',
      'Pick the output: an image format and a compression level, a PDF preset, or a CSV separator.',
      'Download the result. You can see the before and after size first.'
    ],
    notes: [
      'Image formats: PNG, JPG, WebP, an SVG trace and a multi-size ICO, plus AVIF, GIF, APNG, JPEG XL and SVGZ under “More formats”. What your browser can open depends on the browser; every current one opens PNG, JPG, WebP, GIF and SVG.',
      'Nothing is uploaded, so there’s no file-size limit from a server, only your device’s memory.'
    ],
    faq: [
      { q: 'Is there a daily limit?', a: 'No. Convert as many files as you like; it’s your computer doing the work.' },
      { q: 'Does it keep transparency?', a: 'Yes, when the output format supports it: PNG, WebP, AVIF and ICO do; JPG fills the background with a colour you choose.' }
    ],
    related: ['/compress-image', '/compress-pdf', '/json-to-csv', '/png-to-svg']
  }),
  page({
    path: '/png-to-svg',
    tool: 'vector',
    toolProps: { initialStyle: 'flat' },
    group: 'Convert',
    title: 'PNG to SVG converter · Trace logos and icons free',
    description:
      'Turn a PNG logo, icon or illustration into a clean, scalable SVG. Two tracing engines, editable colours and an SVG code view. Free, in your browser.',
    h1: 'PNG to SVG',
    crumb: 'PNG to SVG',
    appName: 'Vector',
    lead: 'Got a logo only as a PNG? Trace it into a real SVG with shapes you can scale to any size, recolour and edit in Figma or Illustrator.',
    steps: [
      'Drop in the PNG. Flat colour is selected, which suits logos, icons and flat illustrations.',
      'Press Auto-pick to compare both tracing engines, or choose one and adjust the number of colours.',
      'Click a colour in the palette to change it, check the result in the code view, then download the SVG.'
    ],
    notes: [
      'Tracing works best on images with clear edges and a handful of flat colours. Transparent areas in your PNG stay transparent in the SVG.',
      'A bigger, sharper PNG gives smoother curves. If your logo is tiny, the trace will look rounder than the original.'
    ],
    faq: [
      { q: 'Is the SVG editable?', a: 'Yes. It’s made of filled paths you can open, recolour and edit in any vector editor.' },
      { q: 'Can it trace a photo?', a: 'It can, as a poster-style illustration. For photos, the JPG to SVG page explains the best settings.' }
    ],
    related: ['/jpg-to-svg', '/svg-to-png', '/image-to-favicon']
  }),
  page({
    path: '/jpg-to-svg',
    tool: 'vector',
    toolProps: { initialStyle: 'poster' },
    group: 'Convert',
    title: 'JPG to SVG · Turn photos into vector art, free',
    description:
      'Convert a JPG photo or scan into SVG vector art: poster, grayscale or line-art styles with a colour palette you control. Runs in your browser.',
    h1: 'JPG to SVG',
    crumb: 'JPG to SVG',
    appName: 'Vector',
    lead: 'A JPG photo can’t become a perfect vector, but it can become striking vector art: bold poster shapes, grayscale shading or clean line art you can scale to any size.',
    steps: [
      'Drop in the JPG. The Poster style is selected, which simplifies a photo into a few bold colour areas.',
      'Try Grayscale for tonal shading, Line art for drawings and scans, or Detailed for more colours.',
      'Adjust the palette until it looks right, then download the SVG or a PNG of the result.'
    ],
    notes: [
      'JPG compression leaves faint blocks and noise around edges. The tracer smooths those out, so start from the largest, least compressed version you have.',
      'Scanned drawings and signatures trace best in Line art or Black & white, which keep thin strokes and drop paper texture.'
    ],
    faq: [
      { q: 'Why is the SVG file big?', a: 'Photos have many small shapes. Fewer colours in the palette, or the Poster style, make the file much smaller.' },
      { q: 'Can I print it large?', a: 'Yes. Vector shapes stay sharp at any size, from a sticker to a poster.' }
    ],
    related: ['/png-to-svg', '/compress-image', '/convert']
  }),
  page({
    path: '/svg-to-png',
    tool: 'convert',
    toolProps: { preset: { mode: 'image', format: 'png' } },
    group: 'Convert',
    title: 'SVG to PNG converter · Sharp, transparent, free',
    description:
      'Convert an SVG to a crisp PNG with a transparent or solid background. No upload: the SVG is drawn and saved by your own browser.',
    h1: 'SVG to PNG',
    crumb: 'SVG to PNG',
    appName: 'Convert',
    lead: 'Need a logo or icon as a regular image for a slide, an email or an app that doesn’t take SVG? Turn it into a PNG in a few seconds.',
    steps: [
      'Drop in the SVG (or a compressed SVGZ). PNG is selected as the output.',
      'Keep the background transparent, or pick a solid colour.',
      'Download the PNG. Switch to WebP or JPG first if you need a smaller file.'
    ],
    notes: [
      'Your browser draws the SVG exactly as it would on a web page, so fonts and effects match what you see in a browser.',
      'SVGs that load fonts or images from other websites may look different, because those files aren’t fetched.'
    ],
    faq: [
      { q: 'Will the PNG be sharp?', a: 'Yes. The SVG is drawn at its own size, so straight lines and text edges stay crisp.' },
      { q: 'Can I make a favicon instead?', a: 'Yes. Pick ICO (favicon) as the output to get one file with six icon sizes.' }
    ],
    related: ['/image-to-favicon', '/png-to-svg', '/webp-to-png']
  }),
  page({
    path: '/image-to-favicon',
    tool: 'convert',
    toolProps: { preset: { mode: 'image', format: 'ico' } },
    group: 'Convert',
    title: 'Favicon generator · Image to favicon.ico, free',
    description:
      'Turn a logo or image into one favicon.ico with 16, 32, 48, 64, 128 and 256 px sizes inside, transparency kept. Made in your browser, nothing uploaded.',
    h1: 'Image to favicon',
    crumb: 'Image to favicon',
    appName: 'Convert',
    lead: 'Make the small icon that shows in browser tabs and bookmarks. You get one favicon.ico that holds every size browsers ask for.',
    steps: [
      'Drop in a square logo or icon: a PNG, SVG or WebP with a transparent background works best.',
      'ICO (favicon) is selected. Keep the background transparent or give it a solid colour.',
      'Download favicon.ico and put it in the root folder of your website.'
    ],
    notes: [
      'The file holds six sizes: 16, 32, 48, 64, 128 and 256 px. Browsers pick the one that fits, so the icon stays sharp in a tab and on a desktop shortcut.',
      'At 16 px only the boldest shapes survive. If your logo has a wordmark, use just the symbol for the favicon.'
    ],
    faq: [
      { q: 'How do I add it to my site?', a: 'Upload favicon.ico to the root of your site. Most browsers find it there; you can also link it in your page’s head.' },
      { q: 'My logo isn’t square. Is that a problem?', a: 'It still works, but it’s fitted into a square with space around it. Crop it square first for the biggest icon.' }
    ],
    related: ['/svg-to-png', '/png-to-svg', '/convert']
  }),
  page({
    path: '/webp-to-png',
    tool: 'convert',
    toolProps: { preset: { mode: 'image', format: 'png' } },
    group: 'Convert',
    title: 'WebP to PNG converter · Free, no upload',
    description:
      'Convert WebP images to PNG (or JPG) so they open in any app. Transparency is kept and the conversion runs in your browser.',
    h1: 'WebP to PNG',
    crumb: 'WebP to PNG',
    appName: 'Convert',
    lead: 'Saved an image from a website and it turned out to be a .webp your app won’t open? Turn it into a PNG that works everywhere.',
    steps: [
      'Drop in the WebP file. PNG is selected as the output.',
      'Turn compression off for an exact copy of the pixels, or leave it on for a smaller file.',
      'Download the PNG, or pick JPG if the image is a photo and you want it smaller.'
    ],
    notes: [
      'PNG keeps transparency, so a WebP with a see-through background stays see-through. JPG has no transparency and fills it with a colour.',
      'WebP files are usually smaller than PNG, so expect the PNG to be bigger. That’s the price of opening everywhere.'
    ],
    faq: [
      { q: 'Does it work with animated WebP?', a: 'It saves the first frame as a still image.' },
      { q: 'Is there a quality loss?', a: 'Not with compression off: PNG is lossless, so every pixel of the WebP is kept.' }
    ],
    related: ['/compress-image', '/svg-to-png', '/convert']
  }),
  page({
    path: '/compress-image',
    tool: 'convert',
    toolProps: { preset: { mode: 'image', compress: true } },
    group: 'Convert',
    title: 'Compress images online · Smaller JPG, PNG and WebP',
    description:
      'Make images smaller without visible quality loss: four compression levels, a before and after size, and WebP, AVIF, JPG or PNG output. In-browser and free.',
    h1: 'Compress images',
    crumb: 'Compress images',
    appName: 'Convert',
    lead: 'Shrink photos and graphics for a website, an email or a form with a file-size limit. You see the new size before you download.',
    steps: [
      'Drop in an image. Compression is on, set to “Visually lossless”.',
      'Pick a level: Lossless, Visually lossless, Balanced or Maximum squeeze. Then pick the format: WebP is usually smallest.',
      'Compare the before and after sizes, then download.'
    ],
    notes: [
      'Lossless removes hidden data such as camera details and tightens the file without changing a pixel. The other levels trade a little detail for a much smaller file.',
      'Removing camera data also removes the location your phone may have saved in the photo, which is worth doing before you share one.'
    ],
    faq: [
      { q: 'Which format gives the smallest file?', a: 'Usually WebP or AVIF. For an app that only takes JPG or PNG, keep the original format and pick a stronger level.' },
      { q: 'Can I compress a GIF?', a: 'Yes. GIF Maker can also shrink its own GIFs by using fewer colours.' }
    ],
    related: ['/compress-pdf', '/webp-to-png', '/convert', '/gif-maker']
  }),
  page({
    path: '/compress-pdf',
    tool: 'convert',
    toolProps: { preset: { mode: 'pdf' } },
    group: 'Convert',
    title: 'Compress PDF online · Free, private, no upload',
    description:
      'Shrink a PDF in your browser: recompress its images, lower the resolution or convert to grayscale, keep text selectable. Nothing is uploaded.',
    h1: 'Compress a PDF',
    crumb: 'Compress PDF',
    appName: 'Convert',
    lead: 'Make a PDF small enough to email or upload, without sending a contract, CV or invoice to someone else’s server.',
    steps: [
      'Drop in one PDF, or several to compress them in a batch.',
      'Pick a preset: Smart balanced keeps text and vectors sharp, Web & email goes smaller, Extreme squeeze is for heavy scans.',
      'Compare a page before and after, then download the PDF, or all of them as a ZIP.'
    ],
    notes: [
      'Most of a big PDF is usually its images. Smart balanced and Web & email shrink those and leave text as text, so you can still search and copy it.',
      'Extreme squeeze rebuilds each page as an image. It works wonders on scans and design exports, but text is no longer selectable afterwards.'
    ],
    faq: [
      { q: 'Is it safe for private documents?', a: 'Yes. The PDF is read and rebuilt by your browser and never leaves your device.' },
      { q: 'Why did my PDF hardly shrink?', a: 'It was probably mostly text already. Grayscale or a lower resolution can still help with pages full of images.' }
    ],
    related: ['/compress-image', '/json-to-csv', '/convert']
  }),
  page({
    path: '/json-to-csv',
    tool: 'convert',
    toolProps: { preset: { mode: 'data' } },
    group: 'Convert',
    category: 'DeveloperApplication',
    title: 'JSON to CSV converter · Flattens nested data, free',
    description:
      'Paste or drop JSON and get a CSV you can open in Excel or Google Sheets. Nested objects become columns; pick comma, semicolon, tab or pipe.',
    h1: 'JSON to CSV',
    crumb: 'JSON to CSV',
    appName: 'Convert',
    lead: 'Turn an API response or an export into a spreadsheet. Paste the JSON, check the table, and download a CSV.',
    steps: [
      'Paste JSON into the box or drop a .json file. A list of objects becomes one row per object.',
      'Keep “Flatten nested” on to turn nested objects into their own columns, and pick a separator.',
      'Check the table preview, then copy the CSV or download it.'
    ],
    notes: [
      'Nested objects become dotted column names, so {"address": {"city": "Gdańsk"}} becomes a column called address.city. Lists stay together in one cell, written as JSON.',
      'Excel in many European languages expects semicolons. If your CSV opens as one long column, download it again with the semicolon separator.'
    ],
    faq: [
      { q: 'What if my JSON is a single object?', a: 'It becomes a CSV with one row.' },
      { q: 'Are commas and quotes inside values handled?', a: 'Yes. Values with the separator, quotes or line breaks are quoted the standard way, so spreadsheets read them correctly.' }
    ],
    related: ['/compress-pdf', '/convert', '/compress-image']
  }),

  // ---------- GIF Maker ----------
  page({
    path: '/gif-maker',
    tool: 'gif',
    toolProps: { convertOnPage: false },
    group: 'GIF Maker',
    title: 'GIF maker · Turn images into an animated GIF, free',
    description:
      'Make an animated GIF from photos, frames or a ZIP of images. Set the timing, size and loop, add crossfades and download. Runs in your browser.',
    h1: 'GIF maker',
    crumb: 'GIF maker',
    appName: 'GIF Maker',
    lead: 'Turn a handful of images into an animation for a chat, a slide or a product page. Drop in photos or a whole ZIP of frames and you’re a few clicks from a GIF.',
    steps: [
      'Add images, or a ZIP or TAR of frames. Drag them into order, or reverse the whole sequence.',
      'Set how long each frame shows, the canvas size (square, landscape or a 9:16 reel), the fit and whether it loops.',
      'Add a crossfade if you want smooth transitions, generate the GIF, and download it.'
    ],
    notes: [
      'GIFs use at most 256 colours per frame, so photos can show banding. Graphics, screenshots and illustrations look best.',
      'Too big for a chat app? The quick compression buttons under the result cut the colours and the file size, without rebuilding the animation.'
    ],
    faq: [
      { q: 'How many images can I add?', a: 'As many as your device can handle, up to 200 MB of files in total.' },
      { q: 'Are my images uploaded?', a: 'No. The GIF is built in your browser, and nothing is kept after you close the page.' }
    ],
    related: ['/compress-image', '/convert', '/profile-picture-maker']
  })
];

export const TOOL_GROUPS = ['Profile Pic', 'Convert', 'GIF Maker'];
