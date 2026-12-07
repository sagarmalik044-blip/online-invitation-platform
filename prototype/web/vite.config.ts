import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
// read when the config loads (Vite restarts the dev server when a file the config imports changes)
import themesSource from './src/config/themes.json' with { type: 'json' };

/** a copy of a config value without the keys that start with "_" (notes for the people who edit the file) */
const strip = (o: unknown): unknown => {
  if (Array.isArray(o)) return o.map(strip);
  if (o && typeof o === 'object') {
    return Object.fromEntries(Object.entries(o).filter(([k]) => !k.startsWith('_')).map(([k, v]) => [k, strip(v)]));
  }
  return o;
};

/**
 * The looks in `src/config/themes.json` (one file, edited by the admin) are shipped in two parts: the default look,
 * the phone's colours and each look's name and swatch on first load (`virtual:themes-first`), and every look
 * (`virtual:themes-all`), fetched only when a visitor picks another look in the menu or the address asks for one
 * (`?theme=`). The default look is the one visitors see (L-34b); this keeps the homepage's first-load JavaScript
 * inside its budget (FRONTEND_ARCHITECTURE §8, P2-21, 2026-12-03).
 */
function splitThemes(): Plugin {
  const ids = { first: 'virtual:themes-first', all: 'virtual:themes-all' };
  return {
    name: 'split-themes',
    resolveId(id) {
      return id === ids.first || id === ids.all ? '\0' + id : null;
    },
    load(id) {
      if (id !== '\0' + ids.first && id !== '\0' + ids.all) return null;
      const d = strip(themesSource) as {
        default: string;
        order: string[];
        phone: Record<string, string>;
        themes: Record<string, { label: string; surfaces: { dark: { bg: string } }; brand: { wine: string; gold: string } }>;
      };
      if (id === '\0' + ids.all) return `export default ${JSON.stringify(d.themes)};`;
      const index = Object.fromEntries(
        Object.entries(d.themes).map(([k, t]) => [k, { label: t.label, swatch: [t.surfaces.dark.bg, t.brand.wine, t.brand.gold] }]),
      );
      const first = { default: d.default, order: d.order, phone: d.phone, themes: { [d.default]: d.themes[d.default] }, index };
      return `export default ${JSON.stringify(first)};`;
    },
  };
}

/**
 * The config, content and data files keep notes for the people who edit them in keys that start with "_"
 * (for example `_note`). The site never reads them, so they are left out of the shipped files; the sources keep
 * them. This keeps the homepage's first-load JavaScript inside its budget (FRONTEND_ARCHITECTURE §8, 2026-12-02).
 */
function dropJsonNotes(): Plugin {
  return {
    name: 'drop-json-notes',
    enforce: 'pre',
    transform(code, id) {
      if (!/[\\/]src[\\/].+\.json$/.test(id.split('?')[0])) return null;
      return { code: JSON.stringify(strip(JSON.parse(code))), map: null };
    },
  };
}

export default defineConfig({
  plugins: [splitThemes(), dropJsonNotes(), react(), tailwindcss()],
  server: { port: 5173, strictPort: true },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 2600,
    // five pages: the marketing site; a guest's invitation website (owner decision L-38), which loads none of the
    // marketing site's code (guests open it from WhatsApp, often in an in-app browser); the host's studio after the
    // purchase (customise, guest list, sending, replies), which loads none of it either; and Website B's two realms
    // (in the product partners.invitationhub.site and admin.invitationhub.site, one build): the partners' portal (B11)
    // and the staff console (B10)
    rollupOptions: {
      input: { main: 'index.html', invite: 'invite/index.html', studio: 'studio/index.html', portal: 'portal/index.html', admin: 'admin/index.html' },
    },
  },
});
