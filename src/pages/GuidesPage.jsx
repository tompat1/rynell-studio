import PageShell from './PageShell';
import { GUIDES } from '../site/guides';

const GuidesPage = ({ route }) => (
  <PageShell route={route} lead="Short answers to the questions behind the tools.">
    <ul className="page-link-grid page-guide-cards">
      {GUIDES.map((g) => (
        <li key={g.path}>
          <a href={g.path}>
            <strong>{g.h1}</strong>
            <span>{g.summary}</span>
          </a>
        </li>
      ))}
    </ul>
  </PageShell>
);

export default GuidesPage;
