// Layout for every page that isn't the home page: breadcrumb, optional draft banner, one H1.
import './pages.css';
import { breadcrumbTrail } from '../site/breadcrumbs';
import { routeByPath } from '../site/routes';

export const DRAFT_LABEL = 'DRAFT — Thomas to review before going live';

const PageShell = ({ route, lead, children, wide = false, tool = null, className = '' }) => {
  const trail = breadcrumbTrail(route, (p) => Boolean(routeByPath(p)));
  return (
  <main id="main" className={`page-main ${wide ? 'wide' : ''} ${tool ? `page-main-tool page-main-${route.tool}` : ''} ${className}`}>
    <div className="container page-container page-head">
      {trail.length > 0 && (
        <nav className="page-breadcrumbs" aria-label="Breadcrumb">
          <ol>
            {trail.map((c, i) => (i === trail.length - 1
              ? <li key={c.path} aria-current="page">{c.name}</li>
              : <li key={c.path}><a href={c.path}>{c.name}</a></li>))}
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
};

export default PageShell;
