import { useEffect, useRef, useState } from 'react';
import { usePro } from './ProContext';
import ProKeyForm from './ProKeyForm';
import { PRO_FEATURES, PRO_FEATURE_GROUPS, PRO_FREE_PROMISE } from './proFeatures';
import { PRO_CHECKOUT_URL, proPriceLabel } from '../config/site';
import './pro.css';

export const GetProButton = ({ className = '' }) => {
  const { openCheckout } = usePro();
  if (!PRO_CHECKOUT_URL) {
    return (
      <button type="button" className={`pro-btn primary ${className}`} disabled title="Checkout opens soon">
        Get Pro · checkout opens soon
      </button>
    );
  }
  // A plain link, so it also works in a new tab, or if anything goes wrong with the window.
  const onClick = (e) => {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    // The Photo Editor's page can't hold the payment form. The Pro page opens beside it, so no work is lost.
    if (window.crossOriginIsolated) window.open('/pro?buy', '_blank', 'noopener');
    else openCheckout();
  };
  return (
    <a
      className={`pro-btn primary ${className}`}
      href={PRO_CHECKOUT_URL}
      onClick={onClick}
      target="_blank"
      rel="noopener noreferrer"
    >
      Get Pro · {proPriceLabel()}
    </a>
  );
};

/** Pro features under a small heading per tool. */
export const ProFeatureGroups = ({ headingLevel = 3 }) => {
  const Heading = `h${headingLevel}`;
  return PRO_FEATURE_GROUPS.map((group) => (
    <div key={group.tool} className="pro-feature-group">
      <Heading className="pro-feature-group-title">{group.tool}</Heading>
      <ul className="pro-feature-list">
        {group.features.map((f) => (
          <li key={f.id}>
            <strong>{f.title}</strong>
            <span>{f.text}</span>
          </li>
        ))}
      </ul>
    </div>
  ));
};

/** The Pro panel: opened from “I have a key” in a tool, the Pro note, /pro, "Pro active" in the navbar (the not-yet-Pro button links to /pro), or "Restore Pro" in the footer. */
const ProDialog = () => {
  const { panel, closePanel, isPro, deactivate } = usePro();
  const closeRef = useRef(null);
  const lastFocus = useRef(null);
  const [removeMsg, setRemoveMsg] = useState(null);
  const [justActivated, setJustActivated] = useState(false);
  const open = Boolean(panel);

  useEffect(() => {
    if (!open) return undefined;
    lastFocus.current = document.activeElement;
    if (panel?.view !== 'key') closeRef.current?.focus();
    const onKey = (e) => e.key === 'Escape' && closePanel();
    window.addEventListener('keydown', onKey);
    document.body.classList.add('drawer-open');
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.classList.remove('drawer-open');
      lastFocus.current?.focus?.();
      setRemoveMsg(null);
      setJustActivated(false);
    };
  }, [open, panel?.view, closePanel]);

  if (!open) return null;
  const feature = PRO_FEATURES.find((f) => f.id === panel.feature);

  return (
    <div className="pro-dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && closePanel()}>
      <div className="pro-dialog" role="dialog" aria-modal="true" aria-labelledby="pro-dialog-title">
        <div className="pro-dialog-head">
          <h2 id="pro-dialog-title">
            RYNELL STUDIO <span className="pro-badge large">PRO</span>
          </h2>
          <button ref={closeRef} type="button" className="pro-dialog-close" onClick={closePanel} aria-label="Close">
            <i className="ph ph-x" aria-hidden="true" />
          </button>
        </div>

        <div className="pro-dialog-body">
          {isPro ? (
            <>
              <p className="pro-status">
                <i className="ph ph-check-circle" aria-hidden="true" /> {justActivated ? 'Pro is unlocked. Thank you!' : 'Pro is active on this device.'}
              </p>
              <ProFeatureGroups />
              <div className="pro-remove">
                <button
                  type="button"
                  className="pro-btn ghost"
                  onClick={async () => {
                    const res = await deactivate();
                    setRemoveMsg(res.ok ? 'Pro was removed from this device. Your key now has a free device slot.' : res.message);
                  }}
                >
                  Remove Pro from this device
                </button>
                <p className="pro-key-help">Frees a device slot, so you can use your key on another device.</p>
              </div>
            </>
          ) : (
            <>
              {feature && (
                <p className="pro-callout">
                  <strong>{feature.title}</strong> is part of Pro.
                </p>
              )}
              <p className="pro-lead">
                A one-time payment of <strong>{proPriceLabel()}</strong> unlocks these extras across the tools. No subscription, no account.
              </p>
              <ProFeatureGroups />
              <p className="pro-free-note">{PRO_FREE_PROMISE}</p>
              <div className="pro-actions">
                <GetProButton />
                <a className="pro-btn ghost" href="/pro">
                  Read more about Pro
                </a>
              </div>
              <div className="pro-key-section">
                <h3>I have a key</h3>
                <ProKeyForm autoFocus={panel.view === 'key'} onActivated={() => setJustActivated(true)} />
              </div>
            </>
          )}
          {removeMsg && (
            <p className="pro-key-help" role="status">
              {removeMsg}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

export default ProDialog;
