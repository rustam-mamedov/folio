import react from '@vitejs/plugin-react'
import { thirdPartyNotices } from './scripts/third-party-notices.js'
import { defineConfig } from 'vite'

const CONTENT_SECURITY_POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  // CodeMirror adds its theme as a <style> element.
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self'",
  // Documents may show pictures from the web and from their own folder.
  "img-src 'self' data: https: folio-image:",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ')

/** The development server needs inline scripts, so only builds carry the policy. */
const contentSecurityPolicy = {
  name: 'content-security-policy',
  apply: 'build',
  transformIndexHtml: () => [
    {
      tag: 'meta',
      attrs: { 'http-equiv': 'Content-Security-Policy', content: CONTENT_SECURITY_POLICY },
      injectTo: 'head-prepend',
    },
  ],
}

export default defineConfig({
  plugins: [react(), contentSecurityPolicy, thirdPartyNotices()],
  base: './',
  build: {
    // Inlined assets would need `data:` in the policy for fonts.
    assetsInlineLimit: 0,
    // The page is loaded from disk, where one file with all highlight.js
    // grammars is simpler and no slower than many small ones.
    chunkSizeWarningLimit: 2500,
  },
})
