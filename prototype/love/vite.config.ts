import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/* LAUD-10: public/art/MANIFEST.md is the repo record of the third-party art (OD-29). It stays
   in public/art/ but must never ship: Vite copies publicDir verbatim, so drop it from dist/
   once the bundle is written. */
function excludeArtManifest(): Plugin {
  let outDir = path.resolve('dist');
  return {
    name: 'ih-exclude-art-manifest',
    apply: 'build',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const manifest = path.join(outDir, 'art', 'MANIFEST.md');
      if (fs.existsSync(manifest)) fs.rmSync(manifest);
    },
  };
}

/* P-20 / R-1: the static title, meta description and noscript line are filled from
   src/content/site.json (brand.metaTitle / brand.metaDescription / brand.noscript), so
   index.html carries no hard-coded copy. */
function siteMeta(): Plugin {
  const site = JSON.parse(fs.readFileSync(new URL('./src/content/site.json', import.meta.url), 'utf8'));
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const values: Record<string, string> = {
    '%SITE_TITLE%': esc(site.brand.metaTitle),
    '%SITE_DESCRIPTION%': esc(site.brand.metaDescription),
    '%SITE_NOSCRIPT%': esc(site.brand.noscript),
  };
  return {
    name: 'ih-site-meta-from-site-json',
    transformIndexHtml(html) {
      let out = html;
      for (const [key, value] of Object.entries(values)) {
        if (!out.includes(key)) throw new Error(`index.html is missing the ${key} placeholder`);
        out = out.split(key).join(value);
      }
      return out;
    },
  };
}

/* LAUD-10: in preview, a missing static asset is a real 404 instead of the SPA's index.html
   fallback. /art/MANIFEST.md is the repo record only and is removed from dist/ by
   excludeArtManifest(); page paths (/, /invite, any other route) keep the fallback. */
function missingAsset404(): Plugin {
  let outDir = path.resolve('dist');
  return {
    name: 'ih-missing-asset-404',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = (req.url || '/').split('?')[0];
        if (!url.startsWith('/art/') && !url.startsWith('/assets/')) return next();
        let rel: string;
        try {
          rel = decodeURIComponent(url);
        } catch {
          return next();
        }
        const file = path.join(outDir, rel);
        if (!file.startsWith(outDir) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
          res.statusCode = 404;
          res.setHeader('Content-Type', 'text/plain; charset=utf-8');
          res.end('Not Found');
          return;
        }
        next();
      });
    },
  };
}

// The loveinvite-mirror prototype: marketing only, no router, no 3D engine.
// Its own port (5300); the owner's preview on 5174 is never touched.
export default defineConfig({
  plugins: [react(), siteMeta(), excludeArtManifest(), missingAsset404()],
  build: {
    target: 'es2022',
    cssCodeSplit: false,
  },
});
