import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import '@fontsource-variable/bricolage-grotesque/opsz.css';
import '@fontsource/instrument-serif/latin-400-italic.css';
import '@fontsource-variable/noto-sans-devanagari/wght.css';
import './index.css';
import { initTier } from './engine/tier';
import { bindPointer } from './engine/pointer';
import { FrameSampler } from './engine/frameSampler';
import { initTheme } from './theme/theme';
import { initMotion } from './engine/motion';
import { App } from './App';
import { installMeasure } from './app/measure';
import { langFromPath, loadLang } from './app/i18n';

if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
initTheme();
initMotion();
initTier();
bindPointer();

// measurement hooks for the prototype (p50/p90/p99 frame times, scripted scroll)
(window as unknown as { __ihSampler: FrameSampler }).__ihSampler = new FrameSampler();
installMeasure();

const render = () =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </StrictMode>,
  );
// a page in another language than the default renders once its words are here (i18n.ts), so it never shows the
// default language's words first
const words = loadLang(langFromPath(window.location.pathname));
if (words) words.then(render, render);
else render();
