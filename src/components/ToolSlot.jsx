import { Suspense, useEffect, useRef, useState } from 'react';
import { settleHash } from '../utils/hashSettle';
import SectionErrorBoundary from './SectionErrorBoundary';
import { useIsClient } from './ClientOnly';
import { onMountAll, shouldMountAll } from '../utils/toolMount';

const Mounted = () => {
  useEffect(() => settleHash(), []);
  return null;
};

const useMountWhenNear = (ref, enabled, prefetch) => {
  const [near, setNear] = useState(() => !enabled || shouldMountAll());
  useEffect(() => {
    if (near) return undefined;
    const show = () => setNear(true);
    const offMountAll = onMountAll(show);
    // Fetch the tool's code while the browser is idle, so it renders quickly when reached.
    const hasIdle = 'requestIdleCallback' in window;
    const warm = () => prefetch().catch(() => {});
    const idleId = prefetch ? (hasIdle ? window.requestIdleCallback(warm) : window.setTimeout(warm, 1500)) : null;
    let io = null;
    if (ref.current && 'IntersectionObserver' in window) {
      // Negative bottom margin: a section that only touches the bottom edge at load (under
      // a full-height hero) waits until the visitor starts scrolling.
      io = new IntersectionObserver((entries) => {
        if (entries.some((e) => e.isIntersecting)) show();
      }, { rootMargin: '0px 0px -1px 0px' });
      io.observe(ref.current);
    } else {
      show();
    }
    return () => {
      offMountAll();
      if (io) io.disconnect();
      if (idleId !== null) (hasIdle ? window.cancelIdleCallback(idleId) : window.clearTimeout(idleId));
    };
  }, [near, ref, prefetch]);
  return near;
};

/**
 * Where a tool mounts. Tools only run in the browser, so the pre-rendered HTML holds a
 * placeholder of about the same size (no layout jump) that keeps the section id for anchors.
 * With `whenVisible` (home page) the tool mounts once its section approaches the viewport.
 */
const ToolSlot = ({ id, name, about = '', whenVisible = false, prefetch = null, children }) => {
  const isClient = useIsClient();
  const placeholderRef = useRef(null);
  const near = useMountWhenNear(placeholderRef, whenVisible, prefetch);
  const placeholder = (
    <section ref={placeholderRef} id={id} className={`tool-placeholder tool-placeholder-${id}`} aria-busy="true" aria-label={`${name} is loading`}>
      <div className="container">
        <p className="tool-placeholder-label">Loading {name}…</p>
        <noscript>
          <p className="tool-placeholder-label">{`${about ? `${about} ` : ''}It runs in your browser and needs JavaScript turned on.`}</p>
        </noscript>
      </div>
    </section>
  );
  if (!isClient || !near) return placeholder;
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
