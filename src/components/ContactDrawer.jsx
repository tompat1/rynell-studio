import { useState, useEffect, useRef } from 'react';

const WORKER_ENDPOINT = import.meta.env.VITE_CLOUDFLARE_WORKER_URL || 'https://rynell-ai-gateway.thomasrynell.workers.dev';
const EMPTY_FORM = { name: '', email: '', objective: '', message: '', website: '' };

// The topic is sent as `objective`, which the worker puts in the email subject.
const TOPICS = [
  { id: 'Bug report', label: 'Report a bug', hint: 'Which tool, what you did and what happened. Your browser and device help too.' },
  { id: 'Feature or wishlist', label: 'Feature or wishlist', hint: 'What should a tool do, or which tool is missing?' },
  { id: 'Hello', label: 'Just say hi', hint: 'Say hi, show what you made or tell Thomas what you think.' }
];

const ContactDrawer = ({ isOpen, setIsOpen }) => {
  const [status, setStatus] = useState('IDLE'); // IDLE, PROCESSING, SUCCESS
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState(null);
  const openedAt = useRef(0);
  const errorRef = useRef(null);

  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [error]);

  useEffect(() => {
    if (isOpen) {
      document.body.classList.add('drawer-open');
      openedAt.current = Date.now();
    } else {
      document.body.classList.remove('drawer-open');
    }
    return () => document.body.classList.remove('drawer-open');
  }, [isOpen]);

  const handleClose = () => {
    // Keep a half-written message if the drawer is closed by accident; clear it once sent.
    if (status === 'SUCCESS') setForm(EMPTY_FORM);
    setStatus('IDLE');
    setError(null);
    setIsOpen(false);
  };

  const update = (key) => (e) => setForm((prev) => ({ ...prev, [key]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setStatus('PROCESSING');
    try {
      const resp = await fetch(`${WORKER_ENDPOINT}/api/contact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, elapsedMs: Date.now() - openedAt.current })
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.ok) throw new Error(data.error || 'Your message could not be sent. Please try again.');
      setStatus('SUCCESS');
    } catch (err) {
      setError(err instanceof TypeError ? 'Could not reach the server. Check your connection and try again.' : err.message);
      setStatus('IDLE');
    }
  };

  return (
    <>
      <div 
        className={`drawer-backdrop ${isOpen ? 'open' : ''}`}
        onClick={handleClose}
      ></div>

      <div className={`cart-drawer ${isOpen ? 'open' : ''}`} role="dialog" aria-label="Let's talk" aria-hidden={!isOpen} inert={!isOpen}>
        <div className="cart-header">
          <h2>LET'S TALK</h2>
          <button className="cart-close" onClick={handleClose} aria-label="Close contact form">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18"></line>
              <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
          </button>
        </div>

        <div className="drawer-body-scrollable">
          {status === 'IDLE' && (
            <>
              <div className="contact-summary" style={{ marginBottom: '2rem' }}>
                <h3 style={{ fontFamily: 'var(--font-heading)', color: 'var(--text-secondary)', marginBottom: '1rem' }}>INITIATE TRANSMISSION</h3>
                <p style={{ fontFamily: 'var(--font-body)', color: 'var(--text-primary)' }}>
                  Found a bug, missing a tool or just want to say hi? Every message goes straight to Thomas.
                </p>
              </div>

              <form className="brutalist-form" onSubmit={handleSubmit}>
                <div className="form-group">
                  <label htmlFor="contact-name">NAME / CALLSIGN</label>
                  <input id="contact-name" type="text" placeholder="WHO ARE YOU?" required maxLength={100} autoComplete="name" value={form.name} onChange={update('name')} />
                </div>
                <div className="form-group">
                  <label htmlFor="contact-email">COMM CHANNEL (EMAIL)</label>
                  <input id="contact-email" type="email" placeholder="YOUR@EMAIL.COM" required maxLength={200} autoComplete="email" value={form.email} onChange={update('email')} />
                </div>
                <fieldset className="form-group contact-topics">
                  <legend>WHAT&apos;S IT ABOUT?</legend>
                  <div className="contact-topic-row">
                    {TOPICS.map((t) => (
                      <label key={t.id} className={`contact-topic ${form.objective === t.id ? 'active' : ''}`}>
                        <input type="radio" name="contact-topic" value={t.id} required checked={form.objective === t.id} onChange={update('objective')} />
                        {t.label}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <div className="form-group">
                  <label htmlFor="contact-message">TRANSMISSION DATA</label>
                  <textarea id="contact-message" placeholder={TOPICS.find((t) => t.id === form.objective)?.hint || 'Pick a topic above, then write your message.'} required minLength={10} maxLength={5000} value={form.message} onChange={update('message')} style={{ minHeight: '150px' }}></textarea>
                </div>
                {/* Honeypot: hidden from people, filled in by bots. */}
                <div className="contact-hp" aria-hidden="true">
                  <label htmlFor="contact-website">Website</label>
                  <input id="contact-website" type="text" tabIndex={-1} autoComplete="off" value={form.website} onChange={update('website')} />
                </div>

                {error && <p ref={errorRef} className="contact-error" role="alert">{error}</p>}

                <button type="submit" className="checkout-btn" style={{ marginTop: '2rem' }}>
                  SEND TRANSMISSION
                </button>
              </form>
            </>
          )}

          {status === 'PROCESSING' && (
            <div className="processing-state" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', gap: '2rem' }}>
              <div className="spinner"></div>
              <h3 style={{ fontFamily: 'var(--font-heading)', fontSize: '2rem', color: 'var(--text-primary)' }}>SENDING...</h3>
            </div>
          )}

          {status === 'SUCCESS' && (
            <div className="success-state" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', gap: '2rem', textAlign: 'center' }}>
              <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="var(--primary-orange)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>
                <polyline points="22 4 12 14.01 9 11.01"></polyline>
              </svg>
              <h3 style={{ fontFamily: 'var(--font-heading)', fontSize: '2.5rem', color: 'var(--text-primary)' }}>TRANSMISSION RECEIVED</h3>
              <p style={{ fontFamily: 'var(--font-body)', color: 'var(--text-secondary)' }}>Your message is on its way to Thomas. Any reply goes to {form.email || 'your email'}.</p>
              <button className="checkout-btn" onClick={handleClose}>CLOSE</button>
            </div>
          )}
        </div>
      </div>

      <style>{`
        .drawer-body-scrollable {
          padding: 2rem;
          height: calc(100vh - 150px);
          overflow-y: auto;
          display: flex;
          flex-direction: column;
        }
        .contact-hp {
          position: absolute;
          left: -10000px;
          width: 1px;
          height: 1px;
          overflow: hidden;
        }
        .contact-error {
          margin: 0;
          padding: .8rem 1rem;
          border: 2px solid #FF4D4F;
          background: rgba(255, 77, 79, 0.12);
          color: #FF7875;
          font-family: var(--font-body);
          font-weight: 600;
        }
        .contact-topics { margin: 0; padding: 0; border: 0; min-width: 0; }
        .contact-topics legend { padding: 0; margin-bottom: 0.5rem; font-family: var(--font-heading); font-size: 1.2rem; color: var(--text-primary); }
        .contact-topic-row { display: flex; flex-wrap: wrap; gap: 0.6rem; }
        .contact-topic {
          position: relative;
          display: inline-flex;
          align-items: center;
          min-height: 44px;
          padding: 0.55rem 1rem;
          border: 2px solid var(--border-color);
          font: 600 0.95rem var(--font-body);
          color: var(--text-primary);
          cursor: pointer;
          transition: border-color 0.15s ease, background 0.15s ease;
        }
        .contact-topic:hover { border-color: var(--primary-orange); }
        .contact-topic.active { background: var(--primary-orange); border-color: #000; color: #000; box-shadow: 3px 3px 0 var(--secondary-blue); }
        .contact-topic input { position: absolute; inset: 0; opacity: 0; margin: 0; cursor: pointer; }
        .contact-topic:has(input:focus-visible) { outline: 3px solid var(--secondary-blue); outline-offset: 2px; }
        .brutalist-form {
          display: flex;
          flex-direction: column;
          gap: 1.5rem;
        }
        .form-group {
          display: flex;
          flex-direction: column;
          gap: 0.5rem;
        }
        .form-group label {
          font-family: var(--font-heading);
          font-size: 1.2rem;
          color: var(--text-primary);
        }
        .form-group input, .form-group textarea {
          background: transparent;
          border: 2px solid var(--border-color);
          padding: 1rem;
          font-family: var(--font-body);
          font-size: 1rem;
          color: var(--text-primary);
          outline: none;
          transition: all 0.3s ease;
          resize: vertical;
        }
        .form-group input:focus, .form-group textarea:focus {
          border-color: var(--primary-orange);
          box-shadow: 4px 4px 0 var(--primary-orange);
          transform: translate(-2px, -2px);
        }
        .spinner {
          width: 50px;
          height: 50px;
          border: 5px solid var(--border-color);
          border-top-color: var(--primary-orange);
          border-radius: 50%;
          animation: spin 1s linear infinite;
        }
        @keyframes spin {
          to { transform: rotate(360deg); }
        }
      `}</style>
    </>
  );
};

export default ContactDrawer;
