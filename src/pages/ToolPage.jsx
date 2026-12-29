import PageShell from './PageShell';
import BeforeAfter from './BeforeAfter';
import Faq from './Faq';
import EditorManual from './EditorManual';
import { Inline, Section } from './RichText';
import ToolSlot from '../components/ToolSlot';
import { TOOLS } from '../site/lazyTools';
import { routeByPath } from '../site/routes';
import { PLATFORM_SIZES } from '../site/platformSizes';

const SizeTable = () => (
  <section aria-labelledby="sizes-heading">
    <h2 id="sizes-heading">Sizes and crops, app by app</h2>
    <div className="page-table-wrap">
      <table className="page-table">
        <thead>
          <tr>
            <th scope="col">App</th>
            <th scope="col">Crop shape</th>
            <th scope="col">Profile Pic exports</th>
            <th scope="col">Frame scale</th>
          </tr>
        </thead>
        <tbody>
          {PLATFORM_SIZES.map((p) => (
            <tr key={p.name}>
              <th scope="row">{p.name}</th>
              <td>{p.shape}</td>
              <td>{p.size} × {p.size} px PNG</td>
              <td>{p.frame}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    <p className="page-small">Frame scale: how far the frame is pulled in so the app’s crop doesn’t cut it.</p>
  </section>
);

export const RelatedLinks = ({ paths, heading = 'Related tools' }) => {
  const items = paths.map(routeByPath).filter(Boolean);
  if (!items.length) return null;
  return (
    <nav className="page-related" aria-labelledby="related-heading">
      <h2 id="related-heading">{heading}</h2>
      <ul className="page-link-grid">
        <li>
          <a href="/">
            <strong>All tools</strong>
            <span>Back to the Rynell Studio home page</span>
          </a>
        </li>
        {items.map((r) => (
          <li key={r.path}>
            <a href={r.path}>
              <strong>{r.h1}</strong>
              <span>{r.appName}</span>
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
};

const ToolPage = ({ route }) => {
  const tool = TOOLS[route.tool];
  // Only once the guide exists, so a page never links to a 404.
  const guide = route.guide ? routeByPath(route.guide) : null;
  const { Component } = tool;
  return (
    <PageShell
      route={route}
      lead={route.lead}
      tool={
        <div className={`tool-page-tool tool-page-tool-${route.tool}`}>
          <ToolSlot id={tool.id} name={tool.name} about={tool.about}>
            <Component {...(route.toolProps || {})} />
          </ToolSlot>
        </div>
      }
    >
      {route.manual ? <EditorManual faq={route.faq} /> : (
        <section aria-labelledby="how-heading">
          <h2 id="how-heading">How it works</h2>
          <ol className="page-steps">
            {route.steps.map((s) => <li key={s}>{s}</li>)}
          </ol>
        </section>
      )}
      {route.examples && <BeforeAfter {...route.examples} />}
      {route.sizeTable && <SizeTable />}
      {(route.sections || []).map((s) => <Section key={s.h} heading={s.h} blocks={s.blocks} />)}
      <section aria-labelledby="notes-heading">
        <h2 id="notes-heading">Good to know</h2>
        {route.notes.map((n) => <p key={n}><Inline text={n} /></p>)}
        {guide && (
          <p className="page-guide-link">
            Read the guide: <a href={guide.path}>{guide.h1}</a>
          </p>
        )}
      </section>
      {!route.manual && <Faq items={route.faq} />}
      <RelatedLinks paths={route.related} />
    </PageShell>
  );
};

export default ToolPage;
