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

if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
initTheme();
initMotion();
initTier();
bindPointer();

// measurement hooks for the prototype (p50/p90/p99 frame times, scripted scroll)
(window as unknown as { __ihSampler: FrameSampler }).__ihSampler = new FrameSampler();
installMeasure();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
