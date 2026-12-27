import path from 'node:path'
import { defaultClientConditions, defineConfig } from 'vite'
import { editorFiles } from '../../scripts/editor-files.mjs'

const site = path.resolve(import.meta.dirname, '..', '..')

// The site's editor (src/editor) on a page of its own, with AI fill. The site itself doesn't have AI fill yet.
export default defineConfig({
  root: import.meta.dirname,
  plugins: [editorFiles({ workbench: true })],
  worker: { format: 'es' },
  resolve: { alias: { '@editor': path.join(site, 'src', 'editor') }, conditions: [...defaultClientConditions, 'onnxruntime-web-use-extern-wasm'] },
  optimizeDeps: { exclude: ['onnxruntime-web'] },
  // AI fill goes to the local worker in worker/.
  server: { proxy: { '/api/fill': 'http://localhost:5198' }, fs: { allow: [site] }, watch: { ignored: ['**/.wrangler/**'] } }
})
