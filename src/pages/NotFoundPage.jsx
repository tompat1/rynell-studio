import PageShell from './PageShell';

// The six most-used tool pages.
const LINKS = [
  ['/profile-picture-maker', 'Profile picture maker', 'Frames and badges for 10 apps'],
  ['/linkedin-profile-picture-frame', 'LinkedIn frame', 'Your own words and colours'],
  ['/convert', 'Convert', 'Images, PDFs and data'],
  ['/compress-pdf', 'Compress a PDF', 'Small enough to email'],
  ['/png-to-svg', 'PNG to SVG', 'Trace a logo into an SVG'],
  ['/gif-maker', 'GIF maker', 'Turn images into a GIF']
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
