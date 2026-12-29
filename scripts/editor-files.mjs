// The photo editor's big files, on this computer: served at /editor-files/ by `vite` and `vite preview`.
// On the live site they come from Cloudflare storage (src/editor/files.js). Get them with
// `npm run setup` in prototypes/editor.
import fs from 'node:fs';
import path from 'node:path';

const dir = path.resolve(import.meta.dirname, '..', 'prototypes', 'editor', 'files');

/** The same as public/_headers on the live site: these pages may use several processor cores. */
function isolate(req, res, next) {
  const p = new URL(req.url, 'http://x').pathname;
  const html = (req.headers.accept || '').includes('text/html');
  if (html ? /^\/(photo-editor|remove-object-from-photo|product-photos)?$/.test(p) && (p !== '/' || workbench) : true) {
    res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
    if (html) res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  }
  next();
}
let workbench = false;

function serve({ middlewares }) {
  middlewares.use(isolate);
  middlewares.use('/editor-files/', (req, res) => {
    const name = path.basename(new URL(req.url, 'http://x').pathname);
    const file = path.join(dir, name);
    if (!name || !fs.existsSync(file)) {
      res.statusCode = 404;
      res.end('Not here. Run "npm run setup" in prototypes/editor.');
      return;
    }
    res.setHeader('Content-Type', name.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream');
    res.setHeader('Content-Length', fs.statSync(file).size);
    fs.createReadStream(file).pipe(res);
  });
}

export const editorFiles = (options = {}) => {
  workbench = Boolean(options.workbench); // there, the editor is at /
  return { name: 'editor-files', configureServer: serve, configurePreviewServer: serve };
};
