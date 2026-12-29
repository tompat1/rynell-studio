// Legal pages: terms, privacy and refunds. Reviewed by Thomas 2026-12-20.
import PageShell from './PageShell';
import { ANALYTICS_PROVIDER, CREDITS_CHECKOUT_URL } from '../config/site';
import { AI_CREDITS } from '../pro/proFeatures';

const Updated = ({ date = '20 December 2026' }) => <p className="page-updated">Last updated: {date}</p>;

// The privacy page always describes the analytics service this build loads (ANALYTICS_PROVIDER).
const EVENT_ANALYTICS = { plausible: 'Plausible', umami: 'Umami' };

const AnalyticsSection = () => {
  const provider = EVENT_ANALYTICS[ANALYTICS_PROVIDER];
  if (provider) {
    return (
      <>
        <h3>Analytics</h3>
        <p>
          We use {provider}, a privacy-friendly analytics service, to count page visits and which tools are used. It sets
          no cookies and collects no personal data. Your files, and anything you type into the tools, are never sent to it.
        </p>
      </>
    );
  }
  if (ANALYTICS_PROVIDER !== 'cloudflare') return null;
  return (
    <>
      <h3>Analytics</h3>
      <p>
        We count visits with Cloudflare Web Analytics, run by Cloudflare, which also hosts the site. It sets no
        cookies, does no fingerprinting and builds no profile of you. For each page view it records the page address,
        the site you came from, your browser and device type, your country and how fast the page loaded. It does not
        store your IP address. Nothing about what you do inside a tool is sent, and file names and file contents are
        never part of it.
      </p>
    </>
  );
};

export const TermsPage = ({ route }) => (
  <PageShell route={route} lead="Plain-language terms for the free tools and for Rynell Studio Pro.">
    <Updated date="29 December 2026" />
    <section className="legal-section">
      <h2>Who runs this site</h2>
      <p>
        studio.rynell.org is run by Thomas Rynell (trading as rynell), a digital designer, Smedvägen 8, 146 36 Tullinge,
        Sweden.
        Pro is sold by Polar, our merchant of record, which also handles VAT. “We” below means Thomas.
      </p>
    </section>
    <section className="legal-section">
      <h2>The free tools</h2>
      <ul>
        <li>Profile Pic, Photo Editor, Convert, Vector and GIF Maker are free to use, without an account.</li>
        <li>They run in your browser. The files you add stay on your device and are not uploaded to us. The one
          exception is AI fill and AI styles, two Pro extras in the Photo Editor: see below.</li>
        <li>You keep every right to your files and to what you make with the tools.</li>
        <li>Only use files you have the right to use, for example photos of other people only with their permission.</li>
        <li>Don’t use the site to break the law or to attack or overload it.</li>
        <li>
          The Photo Editor uses open-source AI models, under{' '}
          <a href="/licenses/photo-editor.txt">their own licences</a>. What it fills in behind an object is a guess, not a
          record of what was there.
        </li>
      </ul>
    </section>
    <section className="legal-section">
      <h2>Rynell Studio Pro</h2>
      <ul>
        <li>
          Pro is a one-time purchase that unlocks extra features in Profile Pic, Photo Editor, Convert, Vector and GIF Maker. It is sold by Polar (polar.sh), our
          merchant of record, which handles payment, tax and invoices. Polar’s own terms also apply to the purchase.
        </li>
        <li>After paying you get a license key by email. The key unlocks Pro in a limited number of browsers at a time.</li>
        <li>
          Your license is personal. You may use what you make with Pro for personal and commercial work, but you may not
          share, sell or publish your key.
        </li>
        <li>
          Pro features may change. If we remove a Pro feature, we replace it with something of similar value. If we
          stop offering Pro, what you have already unlocked keeps working.
        </li>
        <li>
          AI fill and AI styles in the Photo Editor send your photo, or part of it, to an AI model that runs at Cloudflare. Pro includes {AI_CREDITS}
          AI credits a month per key. One picture in an AI style, or one spot filled with AI fill, uses one credit. Unused monthly credits
          end with the month. If AI is used far more than normal, by mistake or by abuse, we can pause the monthly credits for everyone until midnight UTC. What the AI makes is a guess and can be wrong. You are responsible for the photos you send and how you use the
          result, so don’t send anything illegal.
        </li>
        {CREDITS_CHECKOUT_URL && (
          <li>
            You can buy more AI credits for your Pro key, also from Polar. They are a one-time purchase, don’t expire, are used after your
            monthly ones, and need a key that still works. They can’t be moved to another key or exchanged for money, except as a refund.
            If we stop offering AI styles and AI fill, we pay back the bought credits you haven’t used.
          </li>
        )}
        <li>Refunds are covered on the <a href="/refunds">refunds page</a>.</li>
      </ul>
    </section>
    <section className="legal-section">
      <h2>No warranty</h2>
      <p>
        The tools are provided as they are. We work to keep them correct and available, but we can’t promise they will
        always work, or work for every file. Keep a copy of your originals. To the extent the law allows, our liability is
        limited to what you paid us for Pro. Nothing here limits rights you have as a consumer under the law of your
        country.
      </p>
    </section>
    <section className="legal-section">
      <h2>Trademarks</h2>
      <p>
        Rynell Studio is an independent tool. It is not affiliated with or endorsed by LinkedIn, Instagram, TikTok,
        Slack, Facebook, X, Threads, Discord, WhatsApp or YouTube. Their names are used only to describe sizes and
        formats.
      </p>
    </section>
    <section className="legal-section">
      <h2>Changes and contact</h2>
      <p>
        If these terms change, the new version is posted here with a new date. Swedish law applies.
        Questions? Use “Let’s talk” at the bottom of any page.
      </p>
    </section>
  </PageShell>
);

export const PrivacyPage = ({ route }) => (
  <PageShell
    route={route}
    lead="Short version: the tools run in your browser, so your photos, images, PDFs, data and GIFs stay on your device. The one exception is AI fill and AI styles in the Photo Editor, which ask first. Here is everything that is sent, and to whom."
  >
    <Updated date="29 December 2026" />
    <section className="legal-section">
      <h2>Your files</h2>
      <p>
        Profile Pic, Photo Editor, Convert, Vector and GIF Maker work in your browser. Files you drop in, and everything
        you export, are not uploaded to us or to anyone else, unless you use AI fill or AI styles (below). GIF Maker turns the images and archives you add into
        local browser links (<code>blob:</code> URLs) and builds the GIF on your device. When you close or reload the
        page, the browser forgets them.
      </p>
      <p>
        The Photo Editor finds objects and fills in the background with AI models that run on your device, so your photo
        isn’t sent anywhere for that. Product Photos cuts out products in the same way. A project file is saved to your own computer and holds your photo and its layers:
        whoever you give it to can open them.
      </p>
    </section>
    <section className="legal-section">
      <h2>What is sent, and why</h2>
      <h3>Loading the site</h3>
      <p>
        The site is hosted on Cloudflare. Like any website, each page request reaches Cloudflare with your IP address,
        browser type and the page you asked for, so the page can be delivered and the site protected from attacks. We
        don’t keep our own logs of this. Fonts and icons are served from the same site, not from third parties.
      </p>
      <h3>The Photo Editor’s models</h3>
      <p>
        If you say yes to the download, your browser gets the models (up to about 130 MB) from storage.rynell.org, our own
        storage at Cloudflare. As with any page, Cloudflare sees your IP address and which file was asked for. The request holds nothing about
        your photo.
      </p>
      <h3>AI fill and AI styles in the Photo Editor (Pro)</h3>
      <p>
        These two are the only things on this site that send any of your photo, and only when you press them. The editor
        asks before the first time you use each. AI fill sends the part of the photo around the spot you are filling, made
        smaller, through our server to an AI model that runs at Cloudflare. For a big spot that can be the whole photo. What you
        are removing is tinted pink first, but can still be made out. AI styles send your whole picture in the same way, made smaller, without the texts you
        put on top. We don’t store the picture or the result. Cloudflare says it keeps them only for as long as the
        request takes, unless it has to look at content for legal or safety reasons, and doesn’t train AI models on them.
        If other people are in the photo, only send it if you may.
      </p>
      <p>
        Your license key is sent along, to check it and to count your AI credits. With Pro, the
        editor also sends the key when you open a photo, to show how many credits you have left. The count is kept with a scrambled form of the
        key, not the key itself, and is deleted when it is no longer needed, after the month has ended.
        {CREDITS_CHECKOUT_URL && ' If you buy more credits, that scrambled form goes along with the order to Polar, so we know which key they are for. We keep it with the order number and the number of credits left, for as long as the credits can be used.'}
      </p>
      <h3>The contact form</h3>
      <p>
        When you send a message we receive your name, email address, topic, message, your IP address and the page you
        sent it from. The message is delivered to Thomas by email. A copy is kept in Cloudflare storage for 90 days so
        a message isn’t lost if delivery fails, then it is deleted automatically. Your IP address is also used to allow
        at most 5 messages an hour; that counter is deleted after an hour.
      </p>
      <h3>Buying Pro</h3>
      <p>
        Checkout runs on Polar (polar.sh), our merchant of record, with payments processed by Stripe. The payment form is
        Polar’s own, and loads on our page only when you press Get Pro{CREDITS_CHECKOUT_URL && ' or buy AI credits'}. Polar collects
        your name, email address, billing country or address and payment details, under its own privacy policy. We receive the order details
        (name, email address, country, what you bought) to support you.
      </p>
      <h3>Unlocking Pro</h3>
      <p>
        When you unlock Pro, and when your browser re-checks the key (at most once a day), the license key and a
        device label such as “Rynell Studio · Chrome on macOS · 17 Dec 2026” are sent through our server to
        Polar. The label lets you see which devices use your key. Nothing about your files is sent for that.
      </p>
      <AnalyticsSection />
    </section>
    <section className="legal-section">
      <h2>What is stored on your device</h2>
      <p>The site uses no cookies. It keeps a few things in your browser’s own storage:</p>
      <ul>
        <li>your Pro license key and device ID, if you unlocked Pro;</li>
        <li>your saved Profile Pic presets, if you made any;</li>
        <li>your brand kit from the Photo Editor (name, web address, logo, colours and fonts), if you saved one;</li>
        <li>
          how many files you have exported with each tool, so we can show a one-time note about Pro after the fifth. It
          never limits anything and is never sent to us;
        </li>
        <li>
          that the short “Made something good?” line under the download buttons has been shown, kept only until you close
          the tab (session storage);
        </li>
        <li>the Photo Editor’s models, if you downloaded them, so you don’t have to do it again;</li>
        <li>that you saved your free bigger or sharper picture in the Photo Editor, if you did;</li>
        <li>that you agreed to AI fill or AI styles sending a photo, if you did;</li>
        <li>whether the voice feature is muted;</li>
        <li>a cached copy of the site’s own text content.</li>
      </ul>
      <p>Clearing your browser’s site data removes all of it.</p>
    </section>
    <section className="legal-section">
      <h2>Your rights</h2>
      <p>
        The controller of your data is Thomas Rynell, Smedvägen 8, 146 36 Tullinge, Sweden. Under the GDPR you can ask to see, correct or delete
        the data we hold about you, and object to how it is used. Use “Let’s talk” at the bottom of any page. For
        purchase data you can also contact Polar. You can complain to Sweden’s data protection authority, IMY
        (imy.se), or the authority where you live.
      </p>
      <p>We don’t sell your data, show ads or use your files to train anything.</p>
    </section>
  </PageShell>
);

export const RefundsPage = ({ route }) => (
  <PageShell route={route} lead="If Pro isn’t right for you, ask within 14 days of buying and you get your money back.">
    <Updated date="29 December 2026" />
    <section className="legal-section">
      <h2>14 days, no questions asked</h2>
      <p>
        Ask within 14 days of your purchase and you get a full refund. You don’t need to give a reason.
      </p>
    </section>
    <section className="legal-section">
      <h2>How to ask</h2>
      <ol>
        <li>Find the receipt email from Polar.</li>
        <li>Reply to it, or use “Let’s talk” at the bottom of any page, with your order number.</li>
        <li>The refund goes back to the way you paid. Banks usually show it within 5–10 working days.</li>
      </ol>
      <p>When the refund is made, your license key stops working and Pro locks again. Everything free stays free.</p>
    </section>
    {CREDITS_CHECKOUT_URL && (
      <section className="legal-section">
        <h2>AI credits</h2>
        <p>
          A pack of AI credits can be refunded in full within 14 days, in the same way, if you haven’t used any of the credits in it. The
          pack is then taken off your key. Your {AI_CREDITS} monthly credits stay, and are always used before bought ones.
        </p>
        <p>If we refund Pro, your key stops working, so we also refund any bought credits you haven’t used.</p>
      </section>
    )}
    <section className="legal-section">
      <h2>After 14 days</h2>
      <p>
        If Pro stops working for you and we can’t fix it, get in touch and we’ll sort it out fairly. Your rights as a
        consumer under the law of your country always apply.
      </p>
    </section>
  </PageShell>
);
