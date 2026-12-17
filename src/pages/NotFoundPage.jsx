import PageShell from './PageShell';

const LINKS = [
  ['/profile-picture-maker', 'Profile Pic', 'Frames and badges for 10 apps'],
  ['/convert', 'Convert', 'Images, PDFs and data'],
  ['/png-to-svg', 'Vector', 'Trace a picture into an SVG'],
  ['/gif-maker', 'GIF Maker', 'Turn images into a GIF']
];

const NotFoundPage = ({ route }) => (
  <PageShell
    route={{ ...route, h1: 'Page not found' }}
    lead="That page doesn’t exist, or it moved. The tools are right here:"
  >
    <ul className="page-link-grid">
      {LINKS.map(([href, name, text]) => (
        <li key={href}>
          <a href={href}>
            <strong>{name}</strong>
            <span>{text}</span>
          </a>
        </li>
      ))}
    </ul>
    <p><a className="pro-btn primary" href="/">Back to Rynell Studio</a></p>
  </PageShell>
);

export default NotFoundPage;
