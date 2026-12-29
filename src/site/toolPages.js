// SEO tool pages. Each loads one tool, in the right mode, with copy written for that one job.
// Claims must stay true to the code: every tool here runs in the browser and uploads nothing, except AI fill
// and AI styles in the Photo Editor (Pro), which send a photo or part of it to the gateway.
// /images-to-gif was dropped: same tool, same mode and same intent as /gif-maker (see TRIM-NOTES B2).

// Breadcrumb section per tool (see breadcrumbs.js); a page can override it.
const SECTION_BY_TOOL = { profile: 'profile', convert: 'convert', vector: 'vector', gif: 'gif', editor: 'editor', products: 'editor' };
const page = (p) => ({ kind: 'tool', priority: 0.8, section: SECTION_BY_TOOL[p.tool], ...p });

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
    lead: 'Make a profile picture with a frame, a badge and your own colours, then export it at the right size for LinkedIn, Instagram, TikTok, Slack and six more apps. It’s free, there’s no watermark, and your photo never leaves your browser.',
    steps: [
      'Add up to six photos and pick the one you like best. Drag to move it, zoom and rotate until your face sits in the middle.',
      'Choose a frame (arc, ring, badge or gradient), type your badge text and pick colours that match your brand.',
      'Pick an app to preview the crop, then download that PNG, or all 10 at once in one ZIP.'
    ],
    sections: [
      { h: 'What you can make', blocks: [
        { list: ['**A clean professional headshot** with a thin ring in your brand colour.', '**A badge picture** with short text like “Hiring”, “Speaker” or “Available”.', '**A campaign or event frame**, using a gradient or arc in your team’s colours.', '**One look across every profile.** Export a matched version for every app so your face looks the same everywhere.'] }
      ] },
      { h: 'Tips for a better profile picture', blocks: [
        'Start with a square photo of at least 1080 × 1080 px and keep your face in the middle third. Nine of the ten apps crop to a circle, so keep text and frame details away from the corners. Plain or blurred backgrounds read best at small sizes. If yours is busy, [remove the background](/remove-background-profile-picture) first. Keep badge text to one or two words so it stays readable in a comment thread.'
      ] }
    ],
    notes: [
      'Each app crops your picture differently. Most use a circle; Slack uses a rounded square. Profile Pic keeps the frame and text inside each app’s crop, so nothing is cut off at the edge.',
      'The “On a profile” preview shows your picture next to a post and a comment, at the tiny sizes where a busy frame stops being readable.'
    ],
    faq: [
      { q: 'Is it free?', a: 'Yes. Every frame, badge and app size shown here is free, without a watermark or an account.' },
      { q: 'Are my photos uploaded?', a: 'No. Everything happens in your browser, and closing the tab clears it.' },
      { q: 'Which apps does it export for?', a: 'LinkedIn, Instagram, TikTok, Slack, Facebook, X, Threads, Discord, WhatsApp and YouTube. See the [size guide](/profile-picture-size) for the crop and size each one uses.' },
      { q: 'Can I download every size at once?', a: 'Yes. Download a PNG for one app, or all ten sizes of your photo in one ZIP, free. If you add several photos, [Pro](/pro) packs all ten sizes for every photo into one ZIP.' },
      { q: 'Can I make an animated frame?', a: 'Animated frame export is part of [Rynell Studio Pro](/pro), alongside premium frames, extra badge fonts and a matching LinkedIn or X banner.' },
      { q: 'Will the frame look sharp?', a: 'Yes, if you start from at least 1080 px. The tool exports PNG, which keeps text and frame edges crisp.' }
    ],
    related: ['/linkedin-profile-picture-frame', '/instagram-profile-picture-frame', '/profile-picture-size', '/remove-background-profile-picture']
  }),
  page({
    path: '/linkedin-profile-picture-frame',
    tool: 'profile',
    group: 'Profile Pic',
    title: 'LinkedIn profile picture frame · Custom text and colours',
    description:
      'Add a frame to your LinkedIn profile picture with your own words and colours. Preview it next to a post, then download a sharp PNG. Free, no upload.',
    h1: 'LinkedIn profile picture frame',
    crumb: 'LinkedIn frame',
    appName: 'Profile Pic',
    lead: 'Make a LinkedIn profile picture frame with your own words and colours. LinkedIn’s built-in frames give you a few fixed phrases; here you write your own text, pick the colours, and preview the result next to a post and a comment before you download it.',
    steps: [
      'Add your photo. LinkedIn is already selected, so the preview shows its circular crop.',
      'Pick a frame style, type your text (it starts with # automatically) and choose a frame colour and a text colour.',
      'Open “On a profile” to see it at post and comment size, then download the 1080 × 1080 PNG and upload it in LinkedIn.'
    ],
    sections: [
      { h: 'Ideas for your frame text', blocks: [
        'Keep it short. The frame text sits on a small circle and has to survive being shown at thumbnail size. Some that work:',
        { list: ['Open to work / Available now', 'Hiring / We’re hiring', 'Speaker / Mentor / Freelance', 'Your company or campaign name', 'A launch: “New book”, “Now live”'] },
        'One to three words reads best. Leave the full story for your headline and About section.'
      ] },
      { h: 'How to upload it to LinkedIn', blocks: [
        { steps: ['Download your PNG.', 'On LinkedIn, open your profile and select your profile photo.', 'Choose to change the photo and pick the file you downloaded.', 'Adjust the crop so the frame sits evenly, then save.'] },
        'If you already have a LinkedIn frame switched on, remove it first, or the two frames will stack.'
      ] }
    ],
    notes: [
      'Short text reads best. On LinkedIn your picture is often shown at about the size of a fingertip, so two or three words in strong contrast beat a full sentence.',
      'Because the frame is part of the image, everyone who sees your photo sees it, on every device and in every LinkedIn view.'
    ],
    guide: '/guides/linkedin-profile-picture',
    faq: [
      { q: 'Will this replace LinkedIn’s own frame?', a: 'Use one or the other. If you upload a framed picture, turn LinkedIn’s frame off so they don’t stack.' },
      { q: 'What size should I upload?', a: 'Use the 1080 × 1080 PNG this tool makes. LinkedIn scales it down and keeps it sharp.' },
      { q: 'What colours work best?', a: 'High contrast with your photo. A bright frame on a neutral background stands out in a feed, and brand colours keep you recognisable.' },
      { q: 'Does it work for company pages?', a: 'It’s made for personal profile photos, which LinkedIn crops to a circle. A company page logo is shown as a square, so a circular frame doesn’t suit it.' },
      { q: 'Is it free?', a: 'Yes. No watermark and no account.' }
    ],
    related: ['/open-to-work-frame', '/hiring-frame', '/instagram-profile-picture-frame', '/profile-picture-maker']
  }),
  page({
    path: '/open-to-work-frame',
    tool: 'profile',
    toolProps: { initialPreset: 'open' },
    group: 'Profile Pic',
    title: '#OPEN TO WORK frame for your profile picture · Free',
    description:
      'Make an #OPEN TO WORK frame in any colour with your own words. Go beyond LinkedIn’s green banner and download a sharp PNG. Free and private.',
    h1: '#OPEN TO WORK frame',
    crumb: 'Open to work frame',
    appName: 'Profile Pic',
    lead: 'An #OPEN TO WORK frame tells recruiters at a glance that you’re looking for your next role. This one isn’t stuck in LinkedIn green: pick your colours, change the wording, and download a picture that still looks like you.',
    steps: [
      'Add a clear, well-lit photo. The #OPEN TO WORK text and a green frame are already set up.',
      'Change the green if you like, adjust the frame thickness and text size, or swap the arc for a ring or a badge.',
      'Download the LinkedIn version, or all 10 apps in one ZIP, so the message is the same everywhere.'
    ],
    sections: [
      { h: 'LinkedIn’s frame or a custom one?', blocks: [
        'LinkedIn’s own #OpenToWork frame is tied to its job-seeking settings and comes in one style. A custom frame is part of the image itself, so you control the colour, the wording and where else you use it: Slack, X, your CV site or a conference badge. Some people prefer a subtler colour that signals they’re open without shouting it. Others want the loudest version possible. You can make either here.'
      ] },
      { h: 'Wording that works', blocks: [
        { list: ['Open to work', 'Open to new roles', 'Available for freelance', 'Seeking: UX roles (keep the role to one or two words)', 'Open to work · Stockholm'] }
      ] }
    ],
    notes: [
      'Want a more specific message? Replace the text with your field, for example #UX DESIGNER or #OPEN TO REMOTE. Up to 28 characters fit.',
      'Keep a copy without the frame. When you’ve found your job, you can switch back in a minute.'
    ],
    guide: '/guides/open-to-work-frame',
    faq: [
      { q: 'Is this the same as LinkedIn’s Open to Work feature?', a: 'No. LinkedIn’s setting also tells recruiters through its own tools. This frame is only the visual, and it works on any app.' },
      { q: 'Can I hide the frame from my current employer?', a: 'No. The frame is part of the picture, so anyone who sees the photo sees it.' },
      { q: 'Will recruiters still find me?', a: 'The frame is a visual signal only. To show up in recruiter searches, also switch on open-to-work in your LinkedIn job preferences. You can set it so only recruiters can see it.' },
      { q: 'Can I use it on other apps?', a: 'Yes. Export the matched versions for Instagram, X, Slack and more from the [profile picture maker](/profile-picture-maker).' },
      { q: 'How do I remove it later?', a: 'Upload your original photo again. The frame is part of the picture, so swapping the photo removes it. This site keeps nothing.' }
    ],
    related: ['/hiring-frame', '/linkedin-profile-picture-frame', '/profile-picture-maker', '/profile-picture-size']
  }),
  page({
    path: '/hiring-frame',
    tool: 'profile',
    toolProps: { initialPreset: 'hiring' },
    group: 'Profile Pic',
    title: '#HIRING profile picture frame · Free and private',
    description:
      'Make a #HIRING frame for your LinkedIn photo in your brand colours. Add the role or team, preview it, download a PNG. Free, no sign-up, nothing uploaded.',
    h1: '#HIRING frame',
    crumb: 'Hiring frame',
    appName: 'Profile Pic',
    lead: 'Add a #HIRING frame to your profile picture and let candidates know before they read a word. Pick your company colours, add the role or team if you like, and download it ready for LinkedIn and nine other apps.',
    steps: [
      'Add your photo. The #HIRING text and a purple frame are ready to go.',
      'Set the frame to your brand colour, check that the text colour has enough contrast, and pick arc, ring or badge.',
      'Download it for LinkedIn, or all 10 apps in one ZIP so your team pages, Slack and X match.'
    ],
    sections: [
      { h: 'Make the whole team match', blocks: [
        'Hiring is easier when the whole team signals it. Agree on the colours and wording, then everyone makes their own frame with their own photo. Everyone’s picture stays on their own device.'
      ] },
      { h: 'Wording that works', blocks: [
        { list: ['Hiring', 'We’re hiring', 'Hiring: designers', 'Join our team', 'Hiring · Remote'] }
      ] }
    ],
    notes: [
      'Hiring for one role? Name it: #HIRING DESIGNERS or #HIRING IN BERLIN tells people at a glance whether to reach out.',
      'Several people on a team can use the same colours and frame style, so your posts look like they belong together.'
    ],
    faq: [
      { q: 'Does it work for a company logo?', a: 'Yes. Upload the logo instead of a photo and pick a background colour behind it.' },
      { q: 'Can I add our company font?', a: 'Not your own font, but Pro adds four bold display fonts for the badge text.' },
      { q: 'Can I add a job title?', a: 'Yes. Keep it to one or two words, like “Hiring: devs”, so it stays readable at thumbnail size.' },
      { q: 'Can I use our brand colours?', a: 'Yes. Pick any colour for the frame and the text.' },
      { q: 'Is it the same as LinkedIn’s #Hiring frame?', a: 'It looks similar, but this one is part of the image, so you control the colour and wording. LinkedIn’s own frame is tied to posting a job on LinkedIn.' }
    ],
    related: ['/open-to-work-frame', '/linkedin-profile-picture-frame', '/instagram-profile-picture-frame', '/profile-picture-maker']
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
    lead: 'What size should a profile picture be? Start from a square of at least 1080 × 1080 px and you’re covered almost everywhere. The table below shows the crop shape and export size for ten apps, and why Slack is the odd one out.',
    steps: [
      'Start from a square of at least 1080 × 1080 px, with your face in the middle third.',
      'Keep text and frames away from the corners: nine of these apps crop to a circle.',
      'Download each app’s version below; the frame is pulled in slightly where an app crops tighter.'
    ],
    sections: [
      { h: 'The one rule that fixes most blurry photos', blocks: [
        'Apps shrink your picture down to a small circle, and they also compress it. If the original is small, the result looks soft. Starting at 1080 px or larger gives the app enough detail to throw away. Export as PNG to keep text and frame edges crisp, especially if your picture has a badge or frame.'
      ] },
      { h: 'Circle vs rounded square', blocks: [
        'Nine of these apps show your picture as a circle, which cuts off the corners of the square. Slack uses a rounded square, so it shows more of the corners. Design for the circle, keeping faces, text and logos in the centre, and your picture works everywhere.'
      ] }
    ],
    notes: [
      'Slack is the exception: it shows a rounded square, and its help pages ask for 512 × 512 to 1024 × 1024 px, so Profile Pic exports 1024 px for Slack.',
      'Apps shrink your picture to a few dozen pixels next to posts and messages. Check the small preview before you upload: thin text and fine detail disappear first.'
    ],
    guide: '/guides/linkedin-profile-picture',
    faq: [
      { q: 'Should I upload a PNG or a JPG?', a: 'Every app here accepts both. PNG keeps text and frame edges crisp, which is why Profile Pic exports PNG.' },
      { q: 'Why does my picture look blurry?', a: 'Usually the original was too small or was cropped from a larger photo. Start from at least 1080 px.' },
      { q: 'What’s the best size for a LinkedIn profile picture?', a: 'Upload a square of at least 1080 × 1080 px. LinkedIn crops it to a circle, so keep your face centred.' },
      { q: 'What’s the maximum file size?', a: 'Each app has its own limit, and they change. A 1080 px PNG of a photo is usually well under them. If yours is too big, [compress it](/compress-image).' },
      { q: 'Can I make all the sizes at once?', a: 'Yes. The [profile picture maker](/profile-picture-maker) exports a PNG for each app, or all ten in one ZIP, free.' }
    ],
    related: ['/profile-picture-maker', '/linkedin-profile-picture-frame', '/instagram-profile-picture-frame', '/remove-background-profile-picture']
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
    lead: 'Remove the background from your profile picture in seconds, then swap in a solid colour or keep it transparent. An AI model finds the person, not just nearby colours, and it all runs in your browser. Your photo is never uploaded.',
    steps: [
      'Add a photo where your head and shoulders are clearly visible.',
      'Press “Remove background”. The first time, the tool loads its model (about 4 MB); after that it’s instant. Use “Edge softness” for a crisper or softer outline.',
      'Pick a background colour, add a frame if you want one, and download.'
    ],
    sections: [
      { h: 'Best results', blocks: [
        { list: ['One person, head and shoulders in the frame.', 'Good light and a background that’s different from your hair and clothes.', 'Use the Edge softness slider if the edge looks too sharp or too soft.', 'Fine flyaway hair gets a slightly soft edge, which usually looks natural at profile-picture size.', 'Things you’re holding may be treated as background. Crop them out first if they matter.'] }
      ] },
      { h: 'What to do next', blocks: [
        'A solid backdrop in your brand colour is the quickest way to look consistent across apps. Pick one here, then add a frame in the [profile picture maker](/profile-picture-maker). If you need a transparent file for a website or slide, choose the transparent swatch and download a PNG.'
      ] }
    ],
    notes: [
      'How it works: a small person-segmentation model (Google’s MediaPipe Selfie Segmenter) finds you in the photo, and everything else is removed. The model runs in your browser and is loaded from this site, so your photo is never sent anywhere.',
      'It’s made for people: one person, head and shoulders, works best. Very fine flyaway hair gets a slightly soft edge, and objects you hold may be treated as background.'
    ],
    faq: [
      { q: 'The edge around my hair looks too sharp or too soft. What helps?', a: 'Move the “Edge softness” slider: lower gives a crisper outline, higher blends the edge into the new colour.' },
      { q: 'Can I keep a transparent background?', a: 'Yes. Pick the checkered “transparent” swatch; the PNG keeps the transparency.' },
      { q: 'How does it work?', a: 'It uses an AI person-segmentation model, Google’s MediaPipe Selfie Segmenter. The model and its runtime, about 4 MB, load from this site the first time you press Remove background, then run on your device.' },
      { q: 'Does it work on product photos or pets?', a: 'It’s trained to find people, so other subjects are hit and miss.' },
      { q: 'Is it free?', a: 'Yes, with no watermark and no sign-up.' }
    ],
    related: ['/photo-editor', '/profile-picture-maker', '/profile-picture-size', '/linkedin-profile-picture-frame']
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
    lead: 'Convert images, PDFs and data in your browser: PNG, JPG, WebP, AVIF, GIF, ICO and more, plus PDF shrinking and JSON to CSV. Files stay on your device, so there’s no upload and no daily limit.',
    steps: [
      'Drop in an image, an SVG, a PDF or a JSON file. Convert switches to the right mode.',
      'Pick the output: an image format and a compression level, a PDF preset, or a CSV separator.',
      'Download the result. You can see the before and after size first.'
    ],
    sections: [
      { h: 'Popular conversions', blocks: [
        { list: ['[PNG to JPG](/png-to-jpg): smaller files for photos', '[JPG to PNG](/jpg-to-png): lossless copies for editing', '[PNG to WebP](/png-to-webp): lighter images for websites', '[WebP to JPG](/webp-to-jpg): open WebP files anywhere', '[WebP to PNG](/webp-to-png): keep the transparency', '[PNG to SVG](/png-to-svg) and [JPG to SVG](/jpg-to-svg): trace to vector', '[SVG to PNG](/svg-to-png): for apps that don’t take SVG', '[Image to favicon](/image-to-favicon): one ICO for your site', '[Compress images](/compress-image) and [compress a PDF](/compress-pdf)', '[JSON to CSV](/json-to-csv): for spreadsheets'] }
      ] },
      { h: 'Which format should I pick?', blocks: [
        { list: ['**JPG:** photos, when small size matters more than perfect detail. No transparency.', '**PNG:** screenshots, graphics, text and anything with transparency. Lossless, larger.', '**WebP / AVIF:** modern formats for the web. Smaller than JPG or PNG at similar quality, and they support transparency.', '**SVG:** logos and icons that need to scale to any size.', '**ICO:** favicons, with several sizes in one file.'] }
      ] }
    ],
    notes: [
      'Image formats: PNG, JPG, WebP, an SVG trace and a multi-size ICO, plus AVIF, GIF, APNG, JPEG XL and SVGZ under “More formats”. What your browser can open depends on the browser; every current one opens PNG, JPG, WebP, GIF and SVG.',
      'Nothing is uploaded, so there’s no file-size limit from a server, only your device’s memory.'
    ],
    faq: [
      { q: 'Is there a daily limit?', a: 'No. Convert as many files as you like; it’s your computer doing the work.' },
      { q: 'Does it keep transparency?', a: 'Yes, when the output format supports it: PNG, WebP, AVIF and ICO do; JPG fills the background with a colour you choose.' },
      { q: 'Which browsers does it work in?', a: 'Any current browser. All of them open PNG, JPG, WebP, GIF and SVG. Newer formats like AVIF and JPEG XL depend on your browser.' },
      { q: 'Can I convert lots of files at once?', a: 'The free version converts one image at a time. Batch conversion, resizing on export and target file sizes are in [Pro](/pro).' },
      { q: 'Is it safe for private files?', a: 'Yes. Nothing is uploaded. Your browser does the work.' }
    ],
    related: ['/png-to-jpg', '/png-to-webp', '/compress-image', '/compress-pdf']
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
    lead: 'Turn a PNG logo, icon or drawing into a scalable SVG. The tracer redraws your image as vector shapes, so it stays sharp at any size, from a favicon to a billboard. It runs in your browser and nothing is uploaded.',
    steps: [
      'Drop in the PNG. Flat colour is selected, which suits logos, icons and flat illustrations.',
      'Press Auto-pick to compare both tracing engines, or choose one and adjust the number of colours.',
      'Click a colour in the palette to change it, check the result in the code view, then download the SVG.'
    ],
    sections: [
      { h: 'What traces well', blocks: [
        'Tracing works best on images with clear edges and a few flat colours: logos, icons, signatures, line art, stamps and simple illustrations. Photos and soft gradients turn into thousands of small shapes, which makes a heavy file. For a photo, use the poster style on the [JPG to SVG](/jpg-to-svg) page, or keep it as a [compressed image](/compress-image) or [WebP](/png-to-webp).'
      ] },
      { h: 'Get a cleaner trace', blocks: [
        { list: ['Start from the largest, sharpest version of the PNG you have.', 'Remove noise, shadows and textures first.', 'A transparent or plain white background gives the cleanest outline.', 'Fewer colours make a smaller, cleaner SVG.'] }
      ] }
    ],
    notes: [
      'Tracing works best on images with clear edges and a handful of flat colours. Transparent areas in your PNG stay transparent in the SVG.',
      'A bigger, sharper PNG gives smoother curves. If your logo is tiny, the trace will look rounder than the original.'
    ],
    guide: '/guides/png-vs-svg',
    faq: [
      { q: 'Is the SVG editable?', a: 'Yes. It’s made of filled paths you can open, recolour and edit in any vector editor.' },
      { q: 'Can it trace a photo?', a: 'It can, as a poster-style illustration. For photos, the JPG to SVG page explains the best settings.' },
      { q: 'Why convert a PNG to SVG?', a: 'SVGs scale without going blurry, are usually tiny for simple logos, and can be edited in Figma, Illustrator or Inkscape, or styled with CSS.' },
      { q: 'Is the result perfect?', a: 'Tracing makes a very good approximation. For a final brand logo, you may want to tidy curves in a vector editor.' },
      { q: 'Can I trace in colour layers?', a: 'Colour layers, outline mode, batch tracing and smaller SVG output are in [Pro](/pro).' }
    ],
    related: ['/image-to-vector', '/jpg-to-svg', '/svg-to-png', '/image-to-favicon']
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
    lead: 'Convert a JPG into a scalable SVG by tracing it into vector shapes. Ideal for a logo you only have as a JPG, a scanned signature or a hand-drawn sketch. Free, and it runs entirely in your browser.',
    steps: [
      'Drop in the JPG. The Poster style is selected, which simplifies a photo into a few bold colour areas.',
      'Try Grayscale for tonal shading, Line art for drawings and scans, or Detailed for more colours.',
      'Adjust the palette until it looks right, then download the SVG or a PNG of the result.'
    ],
    sections: [
      { h: 'JPG files need a little extra care', blocks: [
        'JPG compression adds faint blocky noise around edges, and the tracer has to smooth it out. Use the highest-quality JPG you have and, if it’s small, don’t upscale it first: the tracer copes better with the original than with a blurry enlargement. A plain background helps a lot.'
      ] },
      { h: 'Good candidates', blocks: [
        'Logos saved as JPG, scanned signatures and stamps, black-and-white line drawings, and simple flat illustrations. Photos work too, as poster-style art rather than an exact copy.'
      ] }
    ],
    notes: [
      'JPG compression leaves faint blocks and noise around edges. The tracer smooths those out, so start from the largest, least compressed version you have.',
      'Scanned drawings and signatures trace best in Line art or Black & white, which keep thin strokes and drop paper texture.'
    ],
    guide: '/guides/png-vs-svg',
    faq: [
      { q: 'Why is the SVG file big?', a: 'Photos have many small shapes. Fewer colours in the palette, or the Poster style, make the file much smaller.' },
      { q: 'Can I print it large?', a: 'Yes. Vector shapes stay sharp at any size, from a sticker to a poster.' },
      { q: 'Will the SVG have a white background?', a: 'JPG has no transparency, so the background becomes one of the colours in the SVG. To drop it, remove that colour in the palette with the bin button next to it.' },
      { q: 'Can I edit the SVG?', a: 'Yes, in any vector editor.' },
      { q: 'Is my file uploaded?', a: 'No. It’s traced on your device.' }
    ],
    related: ['/image-to-vector', '/png-to-svg', '/svg-to-png', '/image-to-favicon']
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
    lead: 'Convert an SVG into a PNG: a crisp image you can drop into slides, documents, social posts or apps that don’t accept SVG. Transparency is kept and nothing is uploaded.',
    steps: [
      'Drop in the SVG (or a compressed SVGZ). PNG is selected as the output.',
      'Keep the background transparent, or pick a solid colour.',
      'Download the PNG. Switch to WebP or JPG first if you need a smaller file.'
    ],
    sections: [
      { h: 'How big the PNG is', blocks: [
        'The PNG is drawn at twice the size the SVG sets for itself, so a 512 px icon becomes a 1024 px PNG. Need another size? Change the width and height in the SVG first, or use resize on export in [Pro](/pro). If the file is bigger than you need, [compress it](/compress-image) afterwards.'
      ] },
      { h: 'When to use PNG instead of SVG', blocks: [
        'Use PNG when the destination doesn’t support SVG (many email clients, social platforms and older office apps), or when you need a fixed image that looks identical everywhere.'
      ] }
    ],
    notes: [
      'Your browser draws the SVG exactly as it would on a web page, so fonts and effects match what you see in a browser.',
      'SVGs that load fonts or images from other websites may look different, because those files aren’t fetched.'
    ],
    faq: [
      { q: 'Will the PNG be sharp?', a: 'Yes. The SVG is drawn at twice its own size, so straight lines and text edges stay crisp.' },
      { q: 'Can I make a favicon instead?', a: 'Yes. Pick ICO (favicon) as the output to get one file with six icon sizes.' },
      { q: 'Is the background transparent?', a: 'Yes, if the SVG is. PNG keeps transparency.' },
      { q: 'Why does my PNG look different from the SVG?', a: 'Usually a font in the SVG isn’t installed on your device, or it loads from another website. Convert text to outlines in your vector editor before exporting.' },
      { q: 'Can I also get JPG or WebP?', a: 'Yes, choose the output format in the [converter](/convert).' }
    ],
    related: ['/png-to-svg', '/image-to-vector', '/image-to-favicon', '/convert']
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
    lead: 'Turn a logo or image into a favicon: one ICO file with 16, 32, 48, 64, 128 and 256 px sizes inside, ready for your website’s browser tab. It’s made in your browser from a PNG, JPG, WebP or SVG.',
    steps: [
      'Drop in a square logo or icon: a PNG, SVG or WebP with a transparent background works best.',
      'ICO (favicon) is selected. Keep the background transparent or give it a solid colour.',
      'Download favicon.ico and put it in the root folder of your website.'
    ],
    sections: [
      { h: 'Design tips for a favicon', blocks: [
        'Favicons are tiny, often 16 or 32 pixels. Use a simple mark, not your full logo with text. Bold shapes and strong contrast read best. Square images work best. If your logo is wide, use just the symbol or initial.'
      ] },
      { h: 'Add it to your site', blocks: [
        'Put the file at your site root and add this to your `<head>`:',
        { code: '<link rel="icon" href="/favicon.ico" sizes="any">' },
        'Many sites also add a 180 × 180 PNG for Apple devices:',
        { code: '<link rel="apple-touch-icon" href="/apple-touch-icon.png">' }
      ] }
    ],
    notes: [
      'The file holds six sizes: 16, 32, 48, 64, 128 and 256 px. Browsers pick the one that fits, so the icon stays sharp in a tab and on a desktop shortcut.',
      'At 16 px only the boldest shapes survive. If your logo has a wordmark, use just the symbol for the favicon.'
    ],
    faq: [
      { q: 'How do I add it to my site?', a: 'Upload favicon.ico to the root of your site. Most browsers find it there; you can also link it in your page’s head.' },
      { q: 'My logo isn’t square. Is that a problem?', a: 'It still works, but it’s fitted into a square with space around it. Crop it square first for the biggest icon.' },
      { q: 'Which image should I start from?', a: 'A square SVG or PNG of at least 512 px. A transparent background usually looks best.' },
      { q: 'Is it free?', a: 'Yes.' }
    ],
    related: ['/svg-to-png', '/png-to-svg', '/image-to-vector', '/convert']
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
    lead: 'Convert WebP images to PNG so they open in any app. Transparency is kept, and with compression off every pixel of the WebP is kept too. It all happens in your browser.',
    steps: [
      'Drop in the WebP file. PNG is selected as the output.',
      'Turn compression off for an exact copy of the pixels, or leave it on for a smaller file.',
      'Download the PNG, or pick JPG if the image is a photo and you want it smaller.'
    ],
    sections: [
      { h: 'Why WebP files cause trouble', blocks: [
        'Websites use WebP because it’s small and sharp. But when you save one, some older apps, editors and upload forms won’t accept it. Converting to PNG gives you a file that opens everywhere and keeps any transparent background.'
      ] }
    ],
    notes: [
      'PNG keeps transparency, so a WebP with a see-through background stays see-through. JPG has no transparency and fills it with a colour.',
      'WebP files are usually smaller than PNG, so expect the PNG to be bigger. That’s the price of opening everywhere.'
    ],
    faq: [
      { q: 'Does it work with animated WebP?', a: 'It saves the first frame as a still image.' },
      { q: 'Is there a quality loss?', a: 'Not with compression off: PNG is lossless, so every pixel of the WebP is kept.' },
      { q: 'PNG or JPG?', a: 'Choose PNG for graphics, screenshots and anything transparent. Choose [JPG](/webp-to-jpg) for photos where a smaller file matters.' },
      { q: 'Will it improve quality?', a: 'No. Converting keeps the quality of the WebP you have. It won’t restore detail.' },
      { q: 'Why is the PNG bigger?', a: 'PNG is lossless, so it stores more data. [Compress it](/compress-image) if size matters.' }
    ],
    related: ['/webp-to-jpg', '/png-to-webp', '/compress-image', '/convert']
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
    lead: 'Compress images to make them smaller for websites, email and uploads, without visible loss of quality. Works with JPG, PNG and WebP, and nothing is uploaded: your browser does the work.',
    steps: [
      'Drop in an image. Compression is on, set to “Visually lossless”.',
      'Pick a level: Lossless, Visually lossless, Balanced or Maximum squeeze. Then pick the format: WebP is usually smallest.',
      'Compare the before and after sizes, then download.'
    ],
    sections: [
      { h: 'How to get the smallest file', blocks: [
        { list: ['**Change format:** a photo saved as PNG is often several times larger than the same photo as JPG or WebP.', '**Resize:** if an image is shown at 1200 px wide, there’s no need to store it at 4000 px. Resize on export is part of [Pro](/pro).', '**Pick a stronger level:** most photos look the same at Balanced, and much smaller.', '**Keep PNG for graphics:** screenshots, text and transparency compress best as PNG or WebP.'] }
      ] }
    ],
    notes: [
      'Lossless removes hidden data such as camera details and tightens the file without changing a pixel. The other levels trade a little detail for a much smaller file.',
      'Removing camera data also removes the location your phone may have saved in the photo, which is worth doing before you share one.'
    ],
    faq: [
      { q: 'Which format gives the smallest file?', a: 'Usually WebP or AVIF. For an app that only takes JPG or PNG, keep the original format and pick a stronger level.' },
      { q: 'Can I compress a GIF?', a: 'Yes. GIF Maker can also shrink its own GIFs by using fewer colours.' },
      { q: 'Will it reduce quality?', a: 'Lossless doesn’t. The other levels throw away detail you’re unlikely to notice. Compare the before and after, then pick the level you’re happy with.' },
      { q: 'Why are smaller images better for websites?', a: 'They load faster, which visitors and search engines both prefer.' },
      { q: 'Is there a file-size limit?', a: 'There’s no upload, so no server limit. Convert takes images up to 200 MB each; how large an image it can handle beyond that depends on your device’s memory.' }
    ],
    related: ['/png-to-webp', '/png-to-jpg', '/compress-pdf', '/photo-editor']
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
    lead: 'Compress a PDF so it’s small enough to email or upload. Choose Smart balanced, Web & email or Extreme squeeze, compare a page before and after, and download. The file never leaves your device.',
    steps: [
      'Drop in one PDF, or several to compress them in a batch.',
      'Pick a preset: Smart balanced keeps text and vectors sharp, Web & email goes smaller, Extreme squeeze is for heavy scans.',
      'Compare a page before and after, then download the PDF, or all of them as a ZIP.'
    ],
    sections: [
      { h: 'Which preset should I use?', blocks: [
        { list: ['**Smart balanced:** everyday documents. Shrinks images, keeps text sharp and selectable.', '**Web & email:** when you need it under an attachment or upload limit.', '**Extreme squeeze:** scans and design exports. Turns each page into an image, so text can no longer be selected or searched.'] }
      ] },
      { h: 'Why some PDFs are huge', blocks: [
        'Images make up most of the size of a large PDF: scans, photos, and design exports with full-resolution images. Text barely takes up any space. That’s why an image-heavy PDF can shrink dramatically while a text-only one hardly changes.'
      ] }
    ],
    notes: [
      'Most of a big PDF is usually its images. Smart balanced and Web & email shrink those and leave text as text, so you can still search and copy it.',
      'Extreme squeeze rebuilds each page as an image. It works wonders on scans and design exports, but text is no longer selectable afterwards.'
    ],
    guide: '/guides/why-is-my-pdf-so-big',
    faq: [
      { q: 'Is it safe for private documents?', a: 'Yes. The PDF is read and rebuilt by your browser and never leaves your device.' },
      { q: 'Why did my PDF hardly shrink?', a: 'It was probably mostly text already. Grayscale or a lower resolution can still help with pages full of images.' },
      { q: 'Can I compress several PDFs at once?', a: 'Yes. Drop in more than one and download them as a ZIP.' },
      { q: 'Will links and text survive?', a: 'With Smart balanced and Web & email, yes: the images are recompressed in place, so text stays text and links keep working. Extreme squeeze turns pages into images, so neither survives.' },
      { q: 'Can I merge images into a PDF or split a PDF into images?', a: 'Both are in [Pro](/pro) as part of Convert.' }
    ],
    related: ['/compress-image', '/json-to-csv', '/convert']
  }),
  page({
    path: '/json-to-csv',
    tool: 'convert',
    toolProps: { preset: { mode: 'data' } },
    group: 'Convert',
    title: 'JSON to CSV converter · Flattens nested data, free',
    description:
      'Paste or drop JSON and get a CSV you can open in Excel or Google Sheets. Nested objects become columns; pick comma, semicolon, tab or pipe.',
    h1: 'JSON to CSV',
    crumb: 'JSON to CSV',
    appName: 'Convert',
    lead: 'Convert JSON to CSV in your browser, ready to open in Excel, Google Sheets or Numbers. Choose your separator, preview the result and download. Your data is never uploaded.',
    steps: [
      'Paste JSON into the box or drop a .json file. A list of objects becomes one row per object.',
      'Keep “Flatten nested” on to turn nested objects into their own columns, and pick a separator.',
      'Check the table preview, then copy the CSV or download it.'
    ],
    sections: [
      { h: 'How nested JSON is handled', blocks: [
        'With “Flatten nested objects” on, nested objects become dotted column names, so `address.city` gets its own column. Lists stay together in one cell, written as JSON. Every key found in any row becomes a column, and a row without that key gets an empty cell.'
      ] },
      { h: 'Comma or semicolon?', blocks: [
        'Use commas for most apps. Use semicolons if you’re in a region where Excel uses a comma as the decimal separator (much of Europe, including Sweden and Poland), or numbers will land in the wrong columns.'
      ] }
    ],
    notes: [
      'Nested objects become dotted column names, so {"address": {"city": "Gdańsk"}} becomes a column called address.city. Lists stay together in one cell, written as JSON.',
      'Excel in many European languages expects semicolons. If your CSV opens as one long column, download it again with the semicolon separator.'
    ],
    faq: [
      { q: 'What if my JSON is a single object?', a: 'It becomes a CSV with one row.' },
      { q: 'Are commas and quotes inside values handled?', a: 'Yes. Values with the separator, quotes or line breaks are quoted the standard way, so spreadsheets read them correctly.' },
      { q: 'What JSON does it accept?', a: 'An array of objects works best, with one object per row. A list of plain values, like [1, 2, 3], isn’t accepted.' },
      { q: 'Is it safe for customer data?', a: 'Yes. The conversion happens on your device, and your data is never uploaded.' },
      { q: 'Can it go the other way, CSV to JSON?', a: 'Not yet.' }
    ],
    related: ['/compress-pdf', '/convert', '/compress-image']
  }),

  // ---------- SEO step 2: vector hub, converter pairs, Instagram frame ----------
  page({
    "path": "/image-to-vector",
    "tool": "vector",
    "toolProps": {
      "initialStyle": "flat"
    },
    "group": "Convert",
    "priority": 0.9,
    "title": "Image to vector converter · Trace PNG and JPG to SVG free",
    "description": "Convert any image to vector: trace logos, icons and drawings into a clean, scalable SVG in your browser. Free, private, no sign-up.",
    "h1": "Image to vector",
    "crumb": "Vector",
    "appName": "Vector",
    "lead": "Vectorise an image in your browser. The tracer redraws a PNG or JPG as vector shapes and gives you an SVG that stays sharp at any size. Use it for logos, icons, signatures and line art. Nothing is uploaded.",
    "steps": [
      "Drop in a PNG or JPG. An SVG works too: it’s drawn as pixels and traced again.",
      "The tracer finds the edges and colour areas and redraws them as paths.",
      "Pick an engine (Sharp trace or Classic, or let Auto-pick compare both), a style such as Flat colour or Line art, and fine-tune the colours, detail and smoothing until the preview looks right.",
      "Download the SVG, or a PNG up to 2048 px."
    ],
    "sections": [
      {
        "h": "Raster vs vector in one minute",
        "blocks": [
          "A raster image (PNG, JPG) is a grid of pixels: zoom in and it goes blocky. A vector image (SVG) is a set of shapes described by maths: zoom in and it stays sharp. Logos, icons and illustrations belong in vector. Photos belong in raster."
        ]
      },
      {
        "h": "What traces well",
        "blocks": [
          "Logos, icons, signatures, stamps, line art and flat illustrations with clear edges. Photos and gradients make heavy, messy files."
        ]
      },
      {
        "h": "Pick your starting format",
        "blocks": [
          {
            "list": [
              "[PNG to SVG](/png-to-svg): best for logos with transparent backgrounds",
              "[JPG to SVG](/jpg-to-svg): for logos and scans you only have as JPG",
              "[SVG to PNG](/svg-to-png): going the other way"
            ]
          }
        ]
      }
    ],
    "notes": [
      "The free version exports the SVG and PNGs up to 2048 px. [Pro](/pro) adds colour layers, outline mode, batch tracing, large PNG export and smaller SVG output."
    ],
    "guide": "/guides/png-vs-svg",
    "faq": [
      {
        "q": "Is it free?",
        "a": "Yes, with no watermark or account."
      },
      {
        "q": "What’s the best image to start from?",
        "a": "The largest, sharpest version you have, ideally with a plain or transparent background."
      },
      {
        "q": "Can I edit the SVG?",
        "a": "Yes, in Figma, Illustrator, Inkscape or any code editor. The tool also has an SVG code view."
      },
      {
        "q": "Can it vectorise a photo?",
        "a": "It will try, but the result is usually a heavy file that doesn’t look like a photo any more. Tracing suits graphics."
      },
      {
        "q": "Are my images uploaded?",
        "a": "No. Tracing happens on your device."
      }
    ],
    "related": [
      "/png-to-svg",
      "/jpg-to-svg",
      "/image-to-favicon",
      "/svg-to-png"
    ]
  }),
  page({
    "path": "/png-to-jpg",
    "tool": "convert",
    "toolProps": {
      "preset": {
        "mode": "image",
        "format": "jpg"
      }
    },
    "group": "Convert",
    "title": "PNG to JPG converter · Smaller files, free and private",
    "description": "Convert PNG to JPG in your browser. Pick a background colour for transparent areas and a quality level, then download. No upload, no daily limit.",
    "h1": "PNG to JPG",
    "crumb": "PNG to JPG",
    "appName": "Convert",
    "lead": "Convert PNG images to JPG for smaller files that upload and email easily. Transparent areas are filled with a background colour you choose. Free, and it all runs in your browser.",
    "steps": [
      "Drop in the PNG. JPG is selected as the output.",
      "Pick a background colour for any transparent areas, and a compression level.",
      "Check the before and after size, then download the JPG."
    ],
    "sections": [
      {
        "h": "When to convert PNG to JPG",
        "blocks": [
          "PNG is perfect for graphics but heavy for photos. If your PNG is a photo, converting it to JPG often makes it several times smaller with no visible difference. Keep PNG for screenshots, text and anything that needs transparency."
        ]
      }
    ],
    "notes": [
      "JPG has no transparency. Without a colour picked, transparent areas become white."
    ],
    "faq": [
      {
        "q": "What happens to transparency?",
        "a": "JPG can’t be transparent, so transparent areas are filled with the colour you choose."
      },
      {
        "q": "Will I lose quality?",
        "a": "JPG is lossy, but at high quality settings the difference is hard to see in photos. Text and sharp graphics can show soft edges, so keep those as PNG."
      },
      {
        "q": "Is there a limit?",
        "a": "No daily limit. Images can be up to 200 MB each."
      },
      {
        "q": "Is my file uploaded?",
        "a": "No."
      }
    ],
    "related": [
      "/jpg-to-png",
      "/compress-image",
      "/png-to-webp",
      "/convert"
    ]
  }),
  page({
    "path": "/jpg-to-png",
    "tool": "convert",
    "toolProps": {
      "preset": {
        "mode": "image",
        "format": "png"
      }
    },
    "group": "Convert",
    "title": "JPG to PNG converter · Lossless copies, free and private",
    "description": "Convert JPG to PNG in your browser for a lossless copy you can edit without further quality loss. Free, no upload, no sign-up.",
    "h1": "JPG to PNG",
    "crumb": "JPG to PNG",
    "appName": "Convert",
    "lead": "Convert a JPG into a PNG: a lossless copy that won’t lose any more quality each time you edit and save it. Runs in your browser, free.",
    "steps": [
      "Drop in the JPG. PNG is selected as the output.",
      "Turn compression off for an exact copy of the pixels, or leave it on for a smaller file.",
      "Download the PNG."
    ],
    "sections": [
      {
        "h": "What PNG can and can’t do for a JPG",
        "blocks": [
          "Converting stops further quality loss, which is useful if you’re going to edit the image several times. It can’t restore detail the JPG already lost, and it won’t make the background transparent on its own. For that, use [remove background](/remove-background-profile-picture) (people) or edit it in a design tool."
        ]
      }
    ],
    "notes": [
      "PNG is lossless, so the file is usually bigger than the JPG you started from."
    ],
    "faq": [
      {
        "q": "Why is the PNG bigger?",
        "a": "PNG is lossless and stores every pixel exactly."
      },
      {
        "q": "Will it make the background transparent?",
        "a": "No, the background stays as it was."
      },
      {
        "q": "Does it improve quality?",
        "a": "No, it keeps the quality you have."
      },
      {
        "q": "Is my file uploaded?",
        "a": "No."
      }
    ],
    "related": [
      "/png-to-jpg",
      "/jpg-to-svg",
      "/compress-image",
      "/convert"
    ]
  }),
  page({
    "path": "/png-to-webp",
    "tool": "convert",
    "toolProps": {
      "preset": {
        "mode": "image",
        "format": "webp"
      }
    },
    "group": "Convert",
    "title": "PNG to WebP converter · Lighter images for the web",
    "description": "Convert PNG to WebP in your browser for smaller, sharp website images that keep transparency. Free, private, no daily limit.",
    "h1": "PNG to WebP",
    "crumb": "PNG to WebP",
    "appName": "Convert",
    "lead": "Convert PNG to WebP for website images that load faster and keep their transparency. Free and private: the conversion happens in your browser.",
    "steps": [
      "Drop in the PNG. WebP is selected as the output.",
      "Pick a compression level: Visually lossless suits most images.",
      "Check the before and after size, then download the WebP."
    ],
    "sections": [
      {
        "h": "Why WebP for websites",
        "blocks": [
          "WebP files are usually much smaller than PNG at similar visual quality, and they support transparency. Smaller images mean faster pages, which visitors and search engines both notice. Every current browser supports WebP."
        ]
      }
    ],
    "notes": [
      "Transparent areas in the PNG stay transparent in the WebP."
    ],
    "faq": [
      {
        "q": "Does WebP keep transparency?",
        "a": "Yes."
      },
      {
        "q": "Will every app open it?",
        "a": "Browsers do. Some older desktop apps and upload forms don’t, so keep the PNG as a backup or convert back with [WebP to PNG](/webp-to-png)."
      },
      {
        "q": "What about AVIF?",
        "a": "AVIF can be even smaller. It’s under “More formats” in the [converter](/convert)."
      },
      {
        "q": "Is my file uploaded?",
        "a": "No."
      }
    ],
    "related": [
      "/webp-to-png",
      "/compress-image",
      "/png-to-jpg",
      "/convert"
    ]
  }),
  page({
    "path": "/webp-to-jpg",
    "tool": "convert",
    "toolProps": {
      "preset": {
        "mode": "image",
        "format": "jpg"
      }
    },
    "group": "Convert",
    "title": "WebP to JPG converter · Open WebP images anywhere",
    "description": "Convert WebP to JPG in your browser so images open in any app. Choose a background colour for transparent areas. Free, no upload.",
    "h1": "WebP to JPG",
    "crumb": "WebP to JPG",
    "appName": "Convert",
    "lead": "Saved an image from a website and it’s a WebP? Convert WebP to JPG so it opens in any app, editor or upload form. Free, private, and done in your browser.",
    "steps": [
      "Drop in the WebP. JPG is selected as the output.",
      "Pick a background colour for any transparent areas, and a compression level.",
      "Download the JPG."
    ],
    "sections": [
      {
        "h": "JPG or PNG?",
        "blocks": [
          "Choose JPG for photos when you want a small, universally supported file. Choose [PNG](/webp-to-png) if the image has transparency, text or sharp graphics."
        ]
      }
    ],
    "notes": [
      "An animated WebP is saved as a still JPG of its first frame."
    ],
    "faq": [
      {
        "q": "What happens to a transparent WebP?",
        "a": "Transparent areas are filled with the background colour you choose."
      },
      {
        "q": "Is quality lost?",
        "a": "A little, because JPG is lossy, but at high quality it’s hard to see."
      },
      {
        "q": "Can I convert many at once?",
        "a": "One at a time free. Batch conversion is in [Pro](/pro)."
      },
      {
        "q": "Is my file uploaded?",
        "a": "No."
      }
    ],
    "related": [
      "/webp-to-png",
      "/png-to-jpg",
      "/compress-image",
      "/convert"
    ]
  }),
  page({
    "path": "/instagram-profile-picture-frame",
    "tool": "profile",
    "toolProps": {
      "initialPlatform": "instagram"
    },
    "group": "Profile Pic",
    "title": "Instagram profile picture frame · Custom ring and colours",
    "description": "Add a ring, badge or gradient frame to your Instagram profile picture in your own colours. Sized for Instagram’s circle crop. Free, no upload.",
    "h1": "Instagram profile picture frame",
    "crumb": "Instagram frame",
    "appName": "Profile Pic",
    "lead": "Make an Instagram profile picture frame: a ring, badge or gradient in your own colours, around your own photo. The export is sized for Instagram’s circle crop, so nothing important gets cut off. Your photo stays in your browser.",
    "steps": [
      "Add your photo. Instagram is already selected, so the preview shows its circle crop.",
      "Pick a frame (arc, ring, badge or gradient), type your text and choose your colours.",
      "Download the 1080 × 1080 PNG and set it as your Instagram profile photo."
    ],
    "sections": [
      {
        "h": "Frame ideas for Instagram",
        "blocks": [
          {
            "list": [
              "A thin ring in your brand colour, for creators and small businesses.",
              "A gradient ring to stand out in a grid of faces.",
              "A short badge: “Shop open”, “New drop”, “Booking”.",
              "A seasonal or campaign frame you swap back after an event."
            ]
          }
        ]
      },
      {
        "h": "Sizing for Instagram",
        "blocks": [
          "Instagram shows your picture as a small circle. The tool exports a 1080 × 1080 px PNG with the frame pulled in slightly (96%) so it sits evenly inside Instagram’s crop. See every app in the [size guide](/profile-picture-size)."
        ]
      }
    ],
    "notes": [
      "Instagram shows your picture tiny next to comments and in stories. Two or three words in strong contrast read best.",
      "The same picture works on TikTok and Threads: pick the app before you download to get its version."
    ],
    "faq": [
      {
        "q": "Will it look like a Stories ring?",
        "a": "It’s part of your picture, not Instagram’s live ring, so pick a style that still looks good when Instagram adds its own ring around active stories."
      },
      {
        "q": "Can I use it on TikTok and Threads too?",
        "a": "Yes. Export matched versions from the [profile picture maker](/profile-picture-maker)."
      },
      {
        "q": "Is it free?",
        "a": "Yes, with no watermark."
      },
      {
        "q": "Is my photo uploaded?",
        "a": "No."
      }
    ],
    "related": [
      "/profile-picture-maker",
      "/remove-background-profile-picture",
      "/profile-picture-size",
      "/linkedin-profile-picture-frame"
    ]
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
    lead: 'Turn images into an animated GIF in your browser. Add photos or frames, or a ZIP of frames, set the timing, size and loop, reorder by dragging, and download. Nothing is uploaded.',
    steps: [
      'Add images, or a ZIP or TAR of frames. Drag them into order, or reverse the whole sequence.',
      'Set how long each frame shows, the canvas size (square, landscape or a 9:16 reel), the fit and whether it loops.',
      'Add a crossfade if you want smooth transitions, generate the GIF, and download it.'
    ],
    sections: [
      { h: 'Make it look good', blocks: [
        { list: ['Square works for most feeds; 9:16 for stories and reels; landscape for slides and docs.', 'About 0.1 s per frame feels like motion. 1–2 s per frame feels like a slideshow.', 'Crossfades smooth out photo slideshows.', 'GIF has 256 colours per frame, so flat graphics look cleaner than photos. Banding in photos is normal.', 'Use the quick compression buttons under the result if the file is too big for where it’s going.'] }
      ] },
      { h: 'Where GIFs still work best', blocks: [
        'Email newsletters (where video often won’t play), Slack and Teams, README files, product demos and quick reactions. For social platforms that prefer video, [Pro](/pro) adds video export, video to GIF, captions and animated WebP and APNG.'
      ] }
    ],
    notes: [
      'GIFs use at most 256 colours per frame, so photos can show banding. Graphics, screenshots and illustrations look best.',
      'Too big for a chat app? The quick compression buttons under the result cut the colours and the file size, without rebuilding the animation.'
    ],
    faq: [
      { q: 'How many images can I add?', a: 'As many as your device can handle, up to 200 MB of files in total.' },
      { q: 'Are my images uploaded?', a: 'No. The GIF is built in your browser, and nothing is kept after you close the page.' },
      { q: 'Can I make a GIF from a video?', a: 'Video to GIF is part of [Pro](/pro).' },
      { q: 'How do I make the GIF smaller?', a: 'Fewer frames, a smaller canvas, or the compression buttons under the result. [Pro](/pro) can also shrink it to fit a limit, such as Slack’s or Discord’s.' }
    ],
    related: ['/photo-editor', '/compress-image', '/convert', '/profile-picture-maker']
  }),

  // ---------- Photo Editor ----------
  page({
    path: '/photo-editor',
    tool: 'editor',
    group: 'Photo Editor',
    title: 'Photo editor with automatic layers · Free, no sign-up',
    description:
      'Open a photo and move the things in it. The editor finds the objects, makes each one a layer and fills in what was behind. Free, and it runs in your browser.',
    h1: 'Photo editor',
    crumb: 'Photo editor',
    appName: 'Photo Editor',
    lead: 'Open a photo and move the things in it. The editor finds the objects, turns them into layers and fills in what was behind them. It’s free, and your photo stays on your device unless you use AI fill or AI styles, two Pro extras that ask first.',
    manual: true, // src/pages/manualSlabs.js, instead of steps and sections
    notes: [
      'Automatic layers work best on photos with a few clear objects. In a busy photo some things are missed, and the filled-in parts are a guess: look at them closely before you use the picture.',
      'On a computer, photos keep their full size up to about 24 megapixels, such as 6000 × 4000. Bigger ones are scaled down to that. On phones, tablets and computers with little memory, the longest side becomes 2048 pixels.',
      'In a big photo, the filled-in parts are softer than the rest when you look at them at 100%, also with AI fill.',
      'It works best on a computer. Chrome and Edge are the fastest, because they can use the graphics chip to find objects.',
      'The models are open source: RF-DETR, SlimSAM, MI-GAN, LaMa and Real-ESRGAN. Here are [their licences](/licenses/photo-editor.txt). AI fill and AI styles use FLUX.2 klein, which runs at Cloudflare.',
      'Bigger and sharper guesses the detail that isn’t there. Blurry faces and tiny text can come out wrong, so compare before you save.',
      'AI styles draw a new picture, 1024 pixels on its longest side. Faces come out alike but not identical, and small details, logos and text can change or disappear.'
    ],
    faq: [
      { q: 'What do I do first?', a: 'Open a photo, or drop one on the poster. You can add text, crop and use effects right away. To move things, press Find all objects, or Pick one myself for just one thing.' },
      { q: 'How do I fix a dark or dull photo?', a: 'Open it and press Enhance in the toolbar. It’s free, works on your device and keeps the original, so you can turn it down or take it off again. For many photos at once, use [Enhance photos](/enhance-photos).' },
      { q: 'Is it free?', a: 'Yes: layers, moving and removing, one-click enhance, the eight photo effects, two post templates, text, crop and saving, with no watermark and no sign-up. [Pro](/pro) adds extras, shown further down this page.' },
      { q: 'Are my photos uploaded?', a: 'Not by anything that is free: the work happens on your device. Only two [Pro](/pro) extras send something to Cloudflare, which runs the AI and doesn’t keep the picture. AI fill sends the part around the spot, which can be all of the photo for a big spot. AI styles send the whole picture, made smaller. Each asks before the first time.' },
      { q: 'Why does it download up to 130 MB?', a: 'Finding objects and filling in what is behind them takes AI models, and they run on your device instead of on a server. It’s 65 MB if you only pick objects yourself, and your browser keeps it for next time. Enhance, text, crop, effects and adding images work without it.' },
      { q: 'Can I start without a photo?', a: 'Yes. Press Or make a post from a template on the opening poster, choose a design and a shape, and change the words. Headline and Quote are free, and the other six are in [Pro](/pro).' },
      { q: 'Does it work on a phone?', a: 'Yes, but a computer is faster and keeps more detail. On phones and tablets, the longest side of a photo becomes 2048 pixels.' },
      { q: 'What is a project file?', a: 'A .rynell file with the photo and all its layers, texts and crop. Open it here later to carry on. The undo steps aren’t kept.' }
    ],
    related: ['/remove-object-from-photo', '/enhance-photos', '/product-photos', '/remove-background-profile-picture', '/compress-image', '/convert']
  }),
  page({
    path: '/remove-object-from-photo',
    tool: 'editor',
    group: 'Photo Editor',
    title: 'Remove an object from a photo · Free, no upload',
    description:
      'Brush over a car, a sign or a stranger, and the space behind is filled in. Free, no sign-up or watermark, and your photo stays on your device.',
    h1: 'Remove an object from a photo',
    crumb: 'Remove an object',
    appName: 'Photo Editor',
    lead: 'Brush over what you don’t want in the picture, and the space behind it is filled in. It’s free, there’s no watermark, and your photo stays on your device unless you use AI fill or AI styles, two Pro extras that ask first.',
    steps: [
      'Open your photo in the editor above.',
      'Press Erase and set the brush size.',
      'Paint over all of the object in one go, with its shadow. The spot is filled in when you let go.',
      'The first time, the editor asks to download about 65 MB, which your browser keeps. Press Download, and then paint over the object again.',
      'Something left? Brush over it once more. Press Undo if the first try was better.',
      'Press Save and choose PNG, JPG or WebP.'
    ],
    examples: {
      heading: 'What to expect',
      items: [
        { id: 'cars', title: 'Cars on a road', text: 'One brush stroke over each car, with **Fill gaps** set to Calm. The crash barrier and the trees carry on behind them, a little softer than the rest.', before: 'A road below a billboard, with a dark car on the left and a silver car on the right', after: 'The same road without the cars' },
        { id: 'shirt', title: 'A print on a T-shirt', text: 'Picked with a box and deleted, with **Fill gaps** set to Crisp. An even surface like this is the easiest kind. Look closely and you find a few light specks, which Erase takes away.', before: 'A black T-shirt with a big colourful logo', after: 'The same T-shirt, plain black' },
        { id: 'van', title: 'Something big', text: 'The van covers a third of the photo, so a lot has to be made up. It works at a glance, but the wall is blurry and a dark line is left on the ground.', before: 'A white van with a colourful logo, parked by a dark building', after: 'The same place without the van, with a blurry stretch of wall' },
        { id: 'person', title: 'A hard one', text: 'A person in a dark, messy room. One leg was missed, and the wall behind is a blur. In a photo like this, expect to go over it several times, or try AI fill.', before: 'A film set in a dark hall, with a person standing in front of a graffiti wall', after: 'The person is gone except for one leg, and the wall behind is smeared' }
      ]
    },
    sections: [
      { h: 'Erase, or pick and delete?', blocks: [
        { list: ['**Erase** is the quickest for small things: spots, litter, wires, a sign or somebody far away.', '**Pick one myself** is better for something with a clear edge. Click the object, or drag a box around it, and it becomes a layer. Press Delete to remove it, or move it somewhere else in the photo.', '**Select** has a lasso, a polygon and a magnetic lasso, for when a click takes too much or too little.'] }
      ] },
      { h: 'Four ways to a cleaner result', blocks: [
        { list: ['**Take the shadow too.** A shadow or a reflection left behind gives it away.', '**Go a little outside the edge.** A thin rim of the object spreads its colour into the filled spot.', '**Try both fills.** Under Fill gaps, Crisp is quick and sharp but can invent things that weren’t there. Calm is slower and softer, and safer for walls, roads and trees. It downloads 37 MB more the first time.', '**One thing at a time.** Two small gaps are easier to fill than one big one.'] }
      ] },
      { h: 'When the free fill isn’t enough', blocks: [
        'AI fill redraws the gap with a much bigger AI model, which helps most with large gaps and busy backgrounds. It’s part of [Pro](/pro), and each fill uses one of your 30 AI credits a month. It sends that part of the photo to Cloudflare, which doesn’t keep it, and it asks before the first time.'
      ] }
    ],
    notes: [
      'What is filled in is a guess, not what was really there. Don’t use it where a photo has to show the truth, such as an insurance claim or a listing for a home.',
      'In a big photo, the filled-in part is softer than the rest when you look at it at 100%.',
      'It works on a phone, but a computer is faster and keeps more detail. On phones and tablets, the longest side of a photo becomes 2048 pixels.',
      'This is the whole [Photo Editor](/photo-editor), so you can also crop, add text or fix the light before you save.'
    ],
    faq: [
      { q: 'Is it really free?', a: 'Yes. Erasing, picking and saving are free, with no watermark, no sign-up and no limit on how many photos. Only AI fill is part of [Pro](/pro).' },
      { q: 'Is my photo uploaded?', a: 'No, not when you use Erase or pick and delete. The AI models are downloaded to your browser and run on your device. Only AI fill and AI styles, both in Pro, send anything of your photo, and they ask first.' },
      { q: 'Can I remove a person from a photo?', a: 'Yes. Somebody small in the background is easy. A person close up, or in front of a messy background, leaves a big gap to guess, so look closely at the result.' },
      { q: 'Can I get the object back?', a: 'Yes. Undo takes back one step at a time, and the Restore brush paints the photo back where you want it.' },
      { q: 'Can I keep the object and remove the background instead?', a: 'Yes. For things you sell, use [Product photos](/product-photos). For a portrait, use [Remove background](/remove-background-profile-picture).' }
    ],
    related: ['/photo-editor', '/enhance-photos', '/product-photos', '/remove-background-profile-picture', '/compress-image']
  }),
  page({
    path: '/product-photos',
    tool: 'products',
    group: 'Photo Editor',
    title: 'Product photo maker · White background and shop sizes',
    description:
      'Turn phone photos of your products into clean shop pictures: cut out, on white, with a shadow, at Shopify, Amazon, Etsy and eBay sizes. Nothing is uploaded.',
    h1: 'Product photos',
    crumb: 'Product photos',
    appName: 'Product Photos',
    lead: 'Drop in photos of what you sell. Each product is cut out and put on a clean background with a shadow, at the sizes shops ask for. One photo at a time is free. Your photos stay on your device.',
    steps: [
      'Add your photos, up to 50 at once. The first time, this downloads about 95 MB, which your browser keeps.',
      'Choose a background, a shadow and how big the product is. Every photo changes at the same time, so the whole shop matches.',
      'Did it cut out the wrong thing? Press Fix cut-out and drag a box around the product.',
      'Tick the sizes you need and save. One photo in one size is free. Several photos or sizes in one ZIP is part of Pro.'
    ],
    sections: [
      { h: 'Sizes it makes', blocks: [
        { list: ['**Square, 2048 × 2048**, for Shopify and most other shops.', '**Amazon main photo, 2000 × 2000**: always pure white, without a shadow, and with the product filling at least 85% of the picture.', '**Etsy, 2667 × 2000**, a 4:3 picture.', '**eBay, 1600 × 1600.**', '**Instagram, 1080 × 1350**, a portrait post.'] }
      ] },
      { h: 'Tips for better product photos', blocks: [
        { list: ['**One product in each photo**, with nothing else on the table.', '**A plain background in another colour** than the product.', '**All of the product in the photo**, with some room around it.', '**Soft daylight**, from a window at the side. Hard shadows can be mistaken for a part of the product.'] }
      ] }
    ],
    notes: [
      'Look at every cut-out before you use it. Thin chains, glass, fur and white products on white are hard, and a part can be missing.',
      'It doesn’t add detail. If the product is small in your photo, the big sizes look soft, and the photo is marked.',
      'Shops change their rules. Check the current ones where you sell, also for what may be in the picture.',
      'It is fastest in Chrome and Edge on a computer, because they can use the graphics chip. In Safari and on phones each photo takes longer.',
      'The model is open source: ORMBG. Here is [its licence](/licenses/photo-editor.txt).'
    ],
    faq: [
      { q: 'Are my photos uploaded?', a: 'No. The model is downloaded to your browser, and all the work happens on your device.' },
      { q: 'What is free, and what is Pro?', a: 'One photo at a time, in one size, is free, with every background and shadow and without a watermark. [Pro](/pro) saves up to 50 photos in all the sizes you choose, in one ZIP.' },
      { q: 'Can I get a see-through background?', a: 'Yes. Choose See-through as the background, and save a PNG or WebP.' },
      { q: 'Can I use the pictures in my shop?', a: 'Yes. They are your photos, and we ask for nothing in return.' }
    ],
    related: ['/photo-editor', '/enhance-photos', '/compress-image', '/convert']
  }),
  page({
    path: '/enhance-photos',
    tool: 'enhance',
    group: 'Photo Editor',
    title: 'Photo enhancer · Fix light, colour and sharpness, free',
    description:
      'Fix dark, dull or yellow photos in one click: better light, colour and sharpness, one photo free or up to 50 at once with Pro. Nothing is uploaded.',
    h1: 'Enhance photos',
    crumb: 'Enhance photos',
    appName: 'Enhance Photos',
    lead: 'Drop in photos that are too dark, dull or yellow. Each one is measured and gets the light, colour and sharpness it needs. One photo at a time is free. Your photos stay on your device.',
    steps: [
      'Add your photos, up to 50 at once. There is nothing to download first.',
      'Compare: before is on the left of each photo, and after on the right. Drag the line between them.',
      'Too much? Turn down the strength. It counts for all the photos.',
      'Save. One photo at a time is free. All of them in one ZIP is part of Pro.'
    ],
    sections: [
      { h: 'What it does to a photo', blocks: [
        { list: ['**Light:** a dark photo gets brighter, and a grey one gets real blacks and whites.', '**Colour:** a yellow or blue cast is made weaker, and pale colours get stronger. Skin changes less than the rest.', '**Sharpness:** edges get crisper. A grainy photo is sharpened less, so the grain doesn’t stand out.', '**A good photo stays much as it is.** Each one only gets what it needs.'] }
      ] },
      { h: 'Want to change more?', blocks: [
        'The [Photo Editor](/photo-editor) has the same button. Press Open in editor under a photo, and it opens there in a new tab, still enhanced. There you can also move or remove things, add text and use effects.'
      ] }
    ],
    notes: [
      'It can’t bring back what the camera didn’t catch. Parts that are pure white or pure black stay that way, and a blurry photo gets crisper, not sharp.',
      'A colour that is meant, such as a sunset, gets a little weaker too. Turn down the strength if you want it back.',
      'Photos keep their size, up to 50 megapixels on a computer and about 12 on phones, tablets and computers with little memory. Bigger ones are made smaller, and you see that under the photo.',
      'The saved photo doesn’t have the camera’s details in it, such as the date and the place.',
      'It uses no AI. The same photo always gives the same result.'
    ],
    faq: [
      { q: 'Are my photos uploaded?', a: 'No. All the work happens in your browser, on your device.' },
      { q: 'What is free, and what is Pro?', a: 'Enhancing is free, and so is saving one photo at a time, at full size and without a watermark. [Pro](/pro) saves up to 50 photos in one ZIP.' },
      { q: 'Does it change my original photos?', a: 'No. You get new files with “enhanced” in the name.' },
      { q: 'Can it make a photo bigger?', a: 'No, the size stays the same. Bigger and sharper, in the [Photo Editor](/photo-editor), makes a picture up to four times as big. The first one is free, and the rest is part of [Pro](/pro).' }
    ],
    related: ['/photo-editor', '/remove-object-from-photo', '/product-photos', '/compress-image', '/convert']
  })
];

export const TOOL_GROUPS = ['Profile Pic', 'Photo Editor', 'Convert', 'GIF Maker'];
