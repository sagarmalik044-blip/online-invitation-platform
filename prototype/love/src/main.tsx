import React from 'react';
import { createRoot } from 'react-dom/client';

// The reference's nine families, self-hosted in the same roles (owner, 2026-12-13: typography is theirs exactly).
// Latin subsets only: the page is English, and every file is served from dist/ (F04 keeps remote origins at zero).
import '@fontsource/cinzel/latin-400.css';
import '@fontsource/cinzel/latin-600.css';
import '@fontsource/cinzel/latin-700.css';
import '@fontsource/cinzel/latin-800.css';
import '@fontsource/cinzel/latin-900.css';
import '@fontsource/cinzel-decorative/latin-700.css';
import '@fontsource/cormorant-garamond/latin-400.css';
import '@fontsource/cormorant-garamond/latin-400-italic.css';
import '@fontsource/cormorant-garamond/latin-600.css';
import '@fontsource/cormorant-garamond/latin-700.css';
import '@fontsource/great-vibes/latin-400.css';
import '@fontsource/italiana/latin-400.css';
import '@fontsource/montserrat/latin-300.css';
import '@fontsource/montserrat/latin-400.css';
import '@fontsource/montserrat/latin-500.css';
import '@fontsource/montserrat/latin-600.css';
import '@fontsource/montserrat/latin-700.css';
import '@fontsource/playfair-display/latin-400.css';
import '@fontsource/playfair-display/latin-400-italic.css';
import '@fontsource/playfair-display/latin-500.css';
import '@fontsource/playfair-display/latin-600.css';
import '@fontsource/playfair-display/latin-600-italic.css';
import '@fontsource/playfair-display/latin-700.css';
import '@fontsource/playfair-display/latin-800.css';
import '@fontsource/poppins/latin-300.css';
import '@fontsource/poppins/latin-400.css';
import '@fontsource/poppins/latin-500.css';
import '@fontsource/poppins/latin-600.css';
import '@fontsource/poppins/latin-700.css';

import './styles/tokens.css';
import './styles/base.css';
import './styles/sections.css';
import './styles/story.css';
import './styles/motion.css';
import './styles/language.css';
import App from './App';
import { LangProvider, bootLang } from './i18n';

// OD-10a: the remembered language is loaded before the first render, so a reload in Hindi
// (or any of the seven) never flashes English first.
void bootLang().then((initial) => {
  createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <LangProvider initial={initial}>
        <App />
      </LangProvider>
    </React.StrictMode>,
  );
});
