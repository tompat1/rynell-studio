import { useState } from 'react';
import { usePro } from './ProContext';

/** "I have a key" form, used in the Pro panel and on /pro. */
const ProKeyForm = ({ onActivated, autoFocus = false }) => {
  const { activate } = usePro();
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    const res = await activate(key);
    setBusy(false);
    if (res.ok) {
      setKey('');
      onActivated?.();
    } else {
      setError(res.message);
    }
  };

  return (
    <form className="pro-key-form" onSubmit={submit}>
      <label htmlFor="pro-license-key">License key</label>
      <div className="pro-key-row">
        <input
          id="pro-license-key"
          type="text"
          inputMode="text"
          autoComplete="off"
          spellCheck={false}
          placeholder="XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          autoFocus={autoFocus}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'pro-key-error' : undefined}
        />
        <button type="submit" className="pro-btn primary" disabled={busy || !key.trim()}>
          {busy ? 'Checking…' : 'Unlock Pro'}
        </button>
      </div>
      {error && (
        <p id="pro-key-error" className="pro-key-error" role="alert">
          {error}
        </p>
      )}
      <p className="pro-key-help">Your key is in the receipt email from the checkout. It unlocks Pro in this browser; no account needed.</p>
    </form>
  );
};

export default ProKeyForm;
