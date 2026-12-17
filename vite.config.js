import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Read .env files plus the build environment (e.g. Cloudflare build settings).
  // Only the boolean below is injected into the app; nothing else from env is exposed.
  const env = loadEnv(mode, '.', '')

  return {
    plugins: [react()],
    define: {
      // Build-time feature flag: replaced with a literal true/false, so when it is off the
      // bundler drops AI Studio entirely (no chunk is emitted). Set ENABLE_AI_STUDIO=true to turn it on.
      __ENABLE_AI_STUDIO__: JSON.stringify(env.ENABLE_AI_STUDIO === 'true'),
    },
  }
})
