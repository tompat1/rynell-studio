import { defineConfig } from 'vite'

export default defineConfig({
  root: import.meta.dirname,
  worker: { format: 'es' },
  optimizeDeps: { include: ['onnxruntime-web/webgpu'] },
  // Cross-origin isolation gives the CPU fallback more than one thread.
  // AI fill goes to the local worker in worker/.
  server: { proxy: { '/api/fill': 'http://localhost:5198' }, watch: { ignored: ['**/.wrangler/**'] }, headers: { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' } }
})
