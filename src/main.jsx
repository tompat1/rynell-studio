import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import './index.css'
import Root from './Root.jsx'
import { findRoute, routeByPath } from './site/routes'

const container = document.getElementById('root')
const { pathname } = window.location

// URLs are lowercase. /Pro gets the 404 file from the host, so send it to /pro.
const lower = pathname.toLowerCase()
if (lower !== pathname && routeByPath(findRoute(lower).path) && findRoute(lower).kind !== 'not-found') {
  window.location.replace(lower + window.location.search + window.location.hash)
} else {
  const tree = (
    <StrictMode>
      <Root path={pathname} />
    </StrictMode>
  )
  // Pre-rendered pages say which route they hold; hydrate only when it's the one we're on.
  if (container.hasChildNodes() && container.dataset.route === findRoute(pathname).path) {
    hydrateRoot(container, tree)
  } else {
    container.textContent = ''
    createRoot(container).render(tree)
  }
}
