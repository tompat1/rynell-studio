import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { resolvePublicConfig } from './src/config/publicConfig.js'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Read .env files plus the build environment (e.g. Cloudflare build settings).
  // Only the AI Studio flag and the public settings in src/config/publicConfig.js are
  // injected into the app. Secrets are never read here.
  const env = loadEnv(mode, '.', '')

  return {
    plugins: [react()],
    define: {
      // Build-time feature flag: replaced with a literal true/false, so when it is off the
      // bundler drops AI Studio entirely (no chunk is emitted). Set ENABLE_AI_STUDIO=true to turn it on.
      __ENABLE_AI_STUDIO__: JSON.stringify(env.ENABLE_AI_STUDIO === 'true'),
      // Public Pass 3 settings (price label, checkout URL, tip URL, analytics ID…).
      __SITE_CONFIG__: JSON.stringify(resolvePublicConfig(env)),
    },
  }
})
