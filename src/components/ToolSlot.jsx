import { Suspense, useEffect } from 'react';
import { settleHash } from '../utils/hashSettle';
import SectionErrorBoundary from './SectionErrorBoundary';
import { useIsClient } from './ClientOnly';

const Mounted = () => {
  useEffect(() => settleHash(), []);
  return null;
};

/**
 * Where a tool mounts. Tools only run in the browser, so the pre-rendered HTML holds a
 * placeholder of about the same size (no layout jump) that keeps the section id for anchors.
 */
const ToolSlot = ({ id, name, children }) => {
  const isClient = useIsClient();
  const placeholder = (
    <section id={id} className={`tool-placeholder tool-placeholder-${id}`} aria-busy="true" aria-label={`${name} is loading`}>
      <div className="container">
        <p className="tool-placeholder-label">Loading {name}…</p>
        <noscript>
          <p className="tool-placeholder-label">{name} runs in your browser and needs JavaScript turned on.</p>
        </noscript>
      </div>
    </section>
  );
  if (!isClient) return placeholder;
  return (
    <SectionErrorBoundary id={id} name={name}>
      <Suspense fallback={placeholder}>
        {children}
        <Mounted />
      </Suspense>
    </SectionErrorBoundary>
  );
};

export default ToolSlot;
