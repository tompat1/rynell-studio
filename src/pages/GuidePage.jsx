import PageShell from './PageShell';
import { Section } from './RichText';
import { RelatedLinks } from './ToolPage';

const formatDate = (iso) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

const GuidePage = ({ route }) => (
  <PageShell route={route} lead={route.lead}>
    <p className="page-byline">
      By <a href="/about">Thomas Rynell</a> · <time dateTime={route.published}>{formatDate(route.published)}</time>
    </p>
    {route.sections.map((s) => <Section key={s.h} heading={s.h} blocks={s.blocks} />)}
    <p className="page-try-it">
      <strong>Try it:</strong> <a className="pro-btn primary" href={route.tryIt.href}>{route.tryIt.label} →</a>
    </p>
    {route.related?.length > 0 && <RelatedLinks paths={route.related} />}
  </PageShell>
);

export default GuidePage;
