// Layout for every page that isn't the home page: breadcrumb, optional draft banner, one H1.
import './pages.css';

export const DRAFT_LABEL = 'DRAFT — Thomas to review before going live';

const PageShell = ({ route, lead, children, wide = false, tool = null }) => (
  <main id="main" className={`page-main ${wide ? 'wide' : ''}`}>
    <div className="container page-container">
      {route.path !== '/' && route.kind !== 'not-found' && (
        <nav className="page-breadcrumbs" aria-label="Breadcrumb">
          <ol>
            <li><a href="/">Home</a></li>
            <li aria-current="page">{route.crumb || route.h1}</li>
          </ol>
        </nav>
      )}
      {route.draft && <p className="page-draft" role="note">{DRAFT_LABEL}</p>}
      <h1 className="page-title">{route.h1}</h1>
      {lead && <p className="page-lead">{lead}</p>}
      {!tool && children}
    </div>
    {tool && (
      <>
        {tool}
        <div className="container page-container">{children}</div>
      </>
    )}
  </main>
);

export default PageShell;
