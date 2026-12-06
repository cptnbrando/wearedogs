import { defineConfig } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import tailwindcss from '@tailwindcss/vite'
import legacy from '@vitejs/plugin-legacy'
import shareCards from './scripts/vite-plugin-share-cards.js'
import markdownData from './scripts/vite-plugin-md-data.js'
import staticData from './scripts/vite-plugin-static-data.js'
import blogTimeline from './scripts/vite-plugin-blog-timeline.js'
import dropCdnWasm from './scripts/vite-plugin-drop-cdn-wasm.js'

const THREE_BUILD_MODULES = /[\\/]node_modules[\\/]three[\\/]build[\\/]/
const THREE_CORE_MODULE = /[\\/]node_modules[\\/]three[\\/]build[\\/]three\.core/

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    // Frontmatter .md files import as { default: frontmatter, body } — the
    // correspondence letters compile straight into the bundle, one file each.
    markdownData(),
    // Runtime-fetched datasets live in src/data with everything else; this
    // serves/copies them at /data/fundraiser/* and /data/store/*.
    staticData(),
    // Dates every line of every blog post from git history — the reader's
    // scrollbar is a timeline of when each stretch was written.
    blogTimeline(),
    tailwindcss(),
    svelte(),
    legacy({
      targets: ['defaults', 'chrome >= 40', 'not IE 11'],
      modernPolyfills: true,
    }),
    // Emits real HTML at each /store/campaign/<id> and /store/product/<id> so
    // shared links preview with that item's own image, title and description.
    shareCards({ origin: 'https://dogs.red' }),
    dropCdnWasm(),
  ],
  resolve: {
    conditions: ['browser'],
  },
  optimizeDeps: {
    // Only the MP3 worker imports this, so the dev server's startup scan never
    // sees it. Discovered late, it gets re-bundled and the page force-reloads —
    // in the middle of someone's conversion. It is already plain ESM: serve it
    // as it is.
    exclude: ['wasm-media-encoders'],
  },
  server: {
    // Honors a harness-assigned port (PORT env) so a second dev server can
    // run beside the default one; falls back to vite's usual 5173.
    port: Number(process.env.PORT) || 5173,
    proxy: {
      '/vid': {
        target: 'https://data.wearedogs.net',
        changeOrigin: true,
        // data.wearedogs.net now referer-gates assets behind Cloudflare; the
        // dev proxy forwards the browser's localhost referer, which gets a
        // 403 block page. Present the real site's referer instead.
        headers: { Referer: 'https://wearedogs.net/' },
      },
      // The mailing-list route of the API Worker (workers/api); MAIL_API_TARGET works like LIKES_API_TARGET below.
      '/api/mail': {
        target: process.env.MAIL_API_TARGET || 'http://localhost:8787',
        changeOrigin: true,
        rewrite: () => '/mail',
        headers: { Origin: 'https://wearedogs.net' },
      },
      // The Fingerprint app's route of the API Worker, subpaths included (/api/fingerprint/network);
      // FINGERPRINT_API_TARGET works like LIKES_API_TARGET below.
      '/api/fingerprint': {
        target: process.env.FINGERPRINT_API_TARGET || 'http://localhost:8787',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
        headers: { Origin: 'https://wearedogs.net' },
      },
      // The owner's sign-in, the hidden play counts, the Captions app's, the lyrics and the owner's uploads routes of the
      // API Worker, subpaths included; DOGS_API_TARGET works like LIKES_API_TARGET below.
      '^/api/(admin|plays|captions|lyrics|media)': {
        target: process.env.DOGS_API_TARGET || 'http://localhost:8787',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
        headers: { Origin: 'https://wearedogs.net' },
      },
      // The likes Worker (workers/api) only answers wearedogs.net origins, so
      // present the real one. LIKES_API_TARGET=http://localhost:8787 points it
      // at `wrangler dev` and its local D1 instead of the live count.
      '/api/likes': {
        // Keep local development isolated; set LIKES_API_TARGET explicitly to use a remote API.
        target: process.env.LIKES_API_TARGET || 'http://localhost:8787',
        changeOrigin: true,
        rewrite: () => '/likes',
        headers: { Origin: 'https://wearedogs.net' },
      },
    }
  },
  build: {
    // build.target is owned by @vitejs/plugin-legacy (via its `targets` option
    // above) — setting it here just gets overridden with a warning.

    // Forces the CSS compiler to down-compile into safe fallbacks
    cssTarget: 'chrome40',

    chunkSizeWarningLimit: 800,
    rolldownOptions: {
      // plugin-legacy's Babel pass always dominates a 26s build, so this report
      // prints every time. Set it back to true if builds get slow again: it is
      // how the old vendor chunk's 153s pass was spotted.
      checks: { bundlerTimings: false },
      output: {
        // Everything else splits automatically, so a library stays behind the
        // lazy import that needs it. A catch-all vendor chunk would modulepreload
        // all of them on the landing page. Only three is grouped: threlte imports
        // it whole, and as one chunk its legacy build passes the size limit.
        codeSplitting: {
          groups: [
            { name: 'three-core', test: THREE_CORE_MODULE, priority: 1 },
            { name: 'three', test: THREE_BUILD_MODULES },
          ],
        },
      },
    },
  }
})
