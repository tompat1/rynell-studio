// The checkout, on our own page: what you get on one side, Polar's payment form in a frame on the other.
// Card details only ever go to Polar and Stripe. The messages are those of Polar's own script
// (@polar-sh/checkout 0.6.2, embed.js), which can only fill the whole window.
// Polar must know the site: Settings → Embedding. If the form doesn't show up, there is a link to it.
import { useCallback, useEffect, useRef, useState } from 'react';
import { usePro } from './ProContext';
import ProKeyForm from './ProKeyForm';
import { PRO_FEATURES } from './proFeatures';
import { PRO_CHECKOUT_URL, proPriceLabel } from '../config/site';
import stickerSvg from '../assets/brand/rynell-studio-sticker.svg';
import './checkout.css';

const FROM_POLAR = ['https://polar.sh', 'https://sandbox.polar.sh'];
const SLOW_MS = 12000;
const LOCK_MS = 60000; // never locked in for longer than this, whatever happens to the payment

const POINTS = [
  `${PRO_FEATURES.length} extras in five tools`,
  '20 AI styles a month, with a daily maximum shared by all customers',
  '50 product photos at once',
  'Pictures up to four times bigger',
  'Animated frames, video and PDF export'
];

const frameUrl = () => {
  const url = new URL(PRO_CHECKOUT_URL);
  url.searchParams.set('embed', 'true');
  url.searchParams.set('embed_origin', window.location.origin);
  url.searchParams.set('theme', 'dark');
  return url.toString();
};

const Checkout = () => {
  const { closeCheckout, isPro } = usePro();
  const dialogRef = useRef(null);
  const [src] = useState(frameUrl);
  const [step, setStep] = useState('loading'); // loading | slow | form | paying | done
  const stepRef = useRef(step);
  useEffect(() => { stepRef.current = step; }, [step]);

  const close = useCallback(() => { if (stepRef.current !== 'paying') closeCheckout(); }, [closeCheckout]);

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
      if (data.event === 'success') setStep('done');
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
  }, [close]);

  return (
    <dialog ref={dialogRef} className="checkout" aria-labelledby="checkout-title" onCancel={(e) => { e.preventDefault(); close(); }}>
      <div className="checkout-offer">
        <img src={stickerSvg} alt="" width={1071} height={1080} className="checkout-art" />
        <h2 id="checkout-title">Rynell Studio <span>Pro</span></h2>
        <p className="checkout-price"><b>{proPriceLabel()}</b> once, no subscription</p>
        <ul>{POINTS.map((p) => <li key={p}>{p}</li>)}</ul>
        <p className="checkout-small">Full refund within 14 days. Payment by Polar, our merchant of record.</p>
      </div>
      <div className="checkout-pay">
        {step === 'done' ? (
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
            <iframe
              src={src}
              title="Payment form"
              className={step === 'loading' || step === 'slow' ? 'waiting' : ''}
              allow={`payment 'self' ${FROM_POLAR.join(' ')}; publickey-credentials-get 'self' ${FROM_POLAR.join(' ')}`}
            />
            {(step === 'loading' || step === 'slow') && (
              <div className="checkout-wait">
                <p role="status">{step === 'loading' ? 'Opening the payment form…' : 'The payment form is taking too long.'}</p>
                {step === 'slow' && <a className="pro-btn primary" href={PRO_CHECKOUT_URL} target="_blank" rel="noopener noreferrer">Open the payment page</a>}
                <button type="button" className="pro-btn ghost" onClick={close}>Cancel</button>
              </div>
            )}
          </>
        )}
      </div>
    </dialog>
  );
};

const CheckoutWindow = () => (usePro().checkout ? <Checkout /> : null);

export default CheckoutWindow;
