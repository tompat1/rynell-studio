// The checkout, on our own page: what you get on one side, Polar's payment form in a frame on the other.
// Card details only ever go to Polar and Stripe. The messages are those of Polar's own script
// (@polar-sh/checkout 0.6.2, embed.js), which can only fill the whole window.
// Polar must know the site: Settings → Embedding. If the form doesn't show up, there is a link to it.
import { useCallback, useEffect, useRef, useState } from 'react';
import { usePro } from './ProContext';
import ProKeyForm from './ProKeyForm';
import { AI_CREDITS, AI_PACK, PACK_IS, PACK_MONTHS, PRO_FEATURES } from './proFeatures';
import { loadCredits, packUrl } from './credits';
import { creditsPriceLabel, PRO_CHECKOUT_URL, proPriceLabel } from '../config/site';
import { track } from '../utils/analytics';
import stickerSvg from '../assets/brand/rynell-studio-sticker.svg';
import './checkout.css';

const FROM_POLAR = ['https://polar.sh', 'https://sandbox.polar.sh'];
const SLOW_MS = 12000;
const LOCK_MS = 60000; // never locked in for longer than this, whatever happens to the payment

const PRO_POINTS = [
  `${PRO_FEATURES.length} extras in five tools`,
  `${AI_CREDITS} AI credits a month, for AI styles and AI fill`,
  '50 product photos at once',
  'Pictures up to four times bigger',
  'Animated frames, video and PDF export'
];
const PACK_POINTS = [
  `Enough for ${PACK_IS}`,
  `That is ${PACK_MONTHS}`,
  'They don’t expire',
  `Your ${AI_CREDITS} monthly credits are used first`,
  'For your Pro key, in every browser where you unlocked it'
];

const frameUrl = (link) => {
  const url = new URL(link);
  url.searchParams.set('embed', 'true');
  url.searchParams.set('embed_origin', window.location.origin);
  url.searchParams.set('theme', 'dark');
  return url.toString();
};

/** After paying for credits: they are there when Polar has told the gateway, which takes a few seconds. */
const CreditsDone = ({ before, close }) => {
  const [now, setNow] = useState(null);
  const [late, setLate] = useState(false);
  useEffect(() => {
    let timer;
    let tries = 0;
    const look = async () => {
      const c = await loadCredits();
      if (timer === null) return;
      if (c && c.extra > before) setNow(c);
      else if (++tries > 15) setLate(true);
      else timer = window.setTimeout(look, 2500);
    };
    timer = window.setTimeout(look, 1000);
    return () => { window.clearTimeout(timer); timer = null; };
  }, [before]);
  return (
    <div className="checkout-done">
      <h3>{now ? 'Credits added' : 'Thank you!'}</h3>
      <p role="status">
        {now ? `You have ${now.left + now.extra} AI credits now. If the Photo Editor is open in another tab, go back to it and carry on.`
          : late ? 'Your payment went through, but the credits aren’t here yet. They can take a few minutes. If they don’t show up, write to us with the order number from your receipt, and we’ll sort it out.'
            : 'Adding your credits…'}
      </p>
      <button type="button" className="pro-btn ghost" onClick={close}>Close</button>
    </div>
  );
};

const Checkout = ({ what }) => {
  const { closeCheckout, isPro } = usePro();
  const dialogRef = useRef(null);
  const pack = what === 'credits';
  const [link, setLink] = useState(pack ? null : PRO_CHECKOUT_URL);
  const [before, setBefore] = useState(0); // bought credits, before this pack
  const [step, setStep] = useState('loading'); // loading | slow | form | paying | done | unknown
  const stepRef = useRef(step);
  useEffect(() => { stepRef.current = step; }, [step]);

  const close = useCallback(() => { if (stepRef.current !== 'paying') closeCheckout(); }, [closeCheckout]);

  // Credits go to a Pro key, so the order has to say which one. Without that there is nothing to pay for.
  useEffect(() => {
    if (!pack) return undefined;
    let here = true;
    track('credits_checkout_start');
    loadCredits().then((c) => {
      if (!here) return;
      if (!c?.ref) { setStep('unknown'); return; }
      setBefore(c.extra);
      setLink(packUrl(c.ref).toString());
    });
    return () => { here = false; };
  }, [pack]);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    document.body.classList.add('drawer-open');
    let lock;
    const onMessage = ({ data, origin }) => {
      if (!FROM_POLAR.includes(origin) || data?.type !== 'POLAR_CHECKOUT') return;
      if (data.event === 'loaded') setStep((s) => (s === 'loading' || s === 'slow' ? 'form' : s));
      if (data.event === 'close') close();
      if (data.event === 'confirmed') {
        setStep('paying');
        window.clearTimeout(lock);
        lock = window.setTimeout(() => setStep((s) => (s === 'paying' ? 'form' : s)), LOCK_MS);
      }
      if (data.event === 'success') {
        setStep('done');
        if (pack) track('credits_bought');
      }
    };
    window.addEventListener('message', onMessage);
    const slow = window.setTimeout(() => setStep((s) => (s === 'loading' ? 'slow' : s)), SLOW_MS);
    return () => {
      window.removeEventListener('message', onMessage);
      window.clearTimeout(slow);
      window.clearTimeout(lock);
      document.body.classList.remove('drawer-open');
      dialog.close();
    };
  }, [close, pack]);

  return (
    <dialog ref={dialogRef} className={pack ? 'checkout checkout-pack' : 'checkout'} aria-labelledby="checkout-title" onCancel={(e) => { e.preventDefault(); close(); }}>
      <div className="checkout-offer">
        <img src={stickerSvg} alt="" width={1071} height={1080} className="checkout-art" />
        <h2 id="checkout-title">{pack ? AI_PACK : 'Rynell Studio'} <span>{pack ? 'AI credits' : 'Pro'}</span></h2>
        <p className="checkout-price"><b>{pack ? creditsPriceLabel() : proPriceLabel()}</b> once, no subscription</p>
        <ul>{(pack ? PACK_POINTS : PRO_POINTS).map((p) => <li key={p}>{p}</li>)}</ul>
        <p className="checkout-small">{pack ? 'Full refund within 14 days if you haven’t used any of them.' : 'Full refund within 14 days.'} Payment by Polar, our merchant of record.</p>
      </div>
      <div className="checkout-pay">
        {step === 'done' && pack ? <CreditsDone before={before} close={close} /> : step === 'done' ? (
          <div className="checkout-done">
            <h3>{isPro ? 'Pro is unlocked' : 'Thank you!'}</h3>
            {isPro ? <p>Every extra is ready to use in this browser.</p> : (
              <>
                <p>Your license key is on its way by email. Paste it here to unlock Pro in this browser.</p>
                <ProKeyForm />
              </>
            )}
            <button type="button" className="pro-btn ghost" onClick={close}>{isPro ? 'Start using Pro' : 'Close'}</button>
          </div>
        ) : (
          <>
            {link && <iframe
              src={frameUrl(link)}
              title="Payment form"
              className={step === 'form' || step === 'paying' ? '' : 'waiting'}
              allow={`payment 'self' ${FROM_POLAR.join(' ')}; publickey-credentials-get 'self' ${FROM_POLAR.join(' ')}`}
            />}
            {(step === 'loading' || step === 'slow' || step === 'unknown') && (
              <div className="checkout-wait">
                <p role="status">{step === 'loading' ? 'Opening the payment form…' : step === 'slow' ? 'The payment form is taking too long.' : 'Your Pro key could not be checked right now, so nothing can be bought. Try again in a minute.'}</p>
                {step === 'slow' && link && <a className="pro-btn primary" href={link} target="_blank" rel="noopener noreferrer">Open the payment page</a>}
                <button type="button" className="pro-btn ghost" onClick={close}>Cancel</button>
              </div>
            )}
          </>
        )}
      </div>
    </dialog>
  );
};

const CheckoutWindow = () => {
  const { checkout } = usePro();
  return checkout ? <Checkout key={checkout} what={checkout} /> : null;
};

export default CheckoutWindow;
