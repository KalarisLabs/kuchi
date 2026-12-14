// @ts-check
import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';
import tailwindcss from '@tailwindcss/vite';

import react from '@astrojs/react';
import { cacheHeaders } from './scripts/cache-headers.mjs';

export default defineConfig({
  site: 'https://kuchi.kalarislabs.com',
  output: 'server',
  adapter: cloudflare({ imageService: 'passthrough' }),
  // Emit privacy.html, terms.html, support.html (not privacy/index.html), the same
  // file names the old static site deployed, so /privacy and /privacy.html keep working.
  build: { format: 'file' },

  vite: {
    plugins: [tailwindcss()],
    // Registry files are distributed as source, rather than executed by this app.
    optimizeDeps: {
      entries: ['src/pages/**/*.astro', 'src/components/**/*.{tsx,jsx}', '!src/registry/**'],
    },
  },

  // Scope viewport prefetch to primary navigation. Galleries can have hundreds of links.
  prefetch: { defaultStrategy: 'viewport' },

  integrations: [react(), cacheHeaders()],
});