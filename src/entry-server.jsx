// Build-time entry: renders each route to HTML (see scripts/prerender.mjs). Never shipped to browsers.
import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import Root from './Root.jsx';

export { ROUTES, NOT_FOUND_ROUTE } from './site/routes';
export { buildHead } from './site/head';

export function render(path) {
  return renderToString(
    <StrictMode>
      <Root path={path} />
    </StrictMode>
  );
}
