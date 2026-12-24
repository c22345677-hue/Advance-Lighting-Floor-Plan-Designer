import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { viteSingleFile } from 'vite-plugin-singlefile';

// SINGLE_FILE=1 inlines everything into dist/index.html (used for the shareable test build).
// The normal build is the installable web app (manifest, offline cache) and uses relative paths
// so it works from any folder, e.g. GitHub Pages' /<repo>/.
// The published app only runs and loads its own files: no outside scripts, fonts or servers.
// (Not in the dev server, whose live reload needs inline scripts, nor in the single-file build,
// which is all inline.)
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ');
const contentSecurityPolicy = (): Plugin => ({
  name: 'content-security-policy',
  apply: 'build',
  transformIndexHtml: (html) => html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />\n    <meta name="referrer" content="no-referrer" />`),
});

/** Workers go into the single file with the rest. */
const inlineWorkers = (): Plugin => ({
  name: 'inline-workers',
  enforce: 'pre',
  resolveId(id, from) {
    return id.endsWith('?worker') ? this.resolve(`${id}&inline`, from, { skipSelf: true }) : null;
  },
});

export default defineConfig({
  base: './',
  plugins: [react(), ...(process.env.SINGLE_FILE ? [inlineWorkers(), viteSingleFile()] : [contentSecurityPolicy()])],
  define: { __SINGLE_FILE__: JSON.stringify(!!process.env.SINGLE_FILE) },
  test: { include: ['src/**/*.test.ts'] },
});
