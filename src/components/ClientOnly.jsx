import { useSyncExternalStore } from 'react';

const noopSubscribe = () => () => {};

/** false while pre-rendering and during hydration, true once running in the browser. */
export const useIsClient = () => useSyncExternalStore(noopSubscribe, () => true, () => false);
