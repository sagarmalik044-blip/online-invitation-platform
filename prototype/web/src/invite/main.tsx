import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/cormorant-garamond/latin-500.css';
import '@fontsource/cormorant-garamond/latin-600.css';
import '@fontsource/cormorant-garamond/latin-700.css';
import '@fontsource/cormorant-garamond/latin-500-italic.css';
import '@fontsource/pinyon-script/latin-400.css';
import '@fontsource/marcellus-sc/latin-400.css';
import '@fontsource/tiro-devanagari-hindi/devanagari-400.css';
import '@fontsource/tiro-devanagari-hindi/latin-400.css';
// the further launch languages (B7; all OFL-1.1). Each face is split by script (unicode-range), so a phone downloads a
// script's font only when that language is on the page
import '@fontsource/tiro-devanagari-marathi/devanagari-400.css';
import '@fontsource-variable/noto-sans-gujarati/wght.css';
import '@fontsource-variable/noto-sans-bengali/wght.css';
import '@fontsource-variable/noto-sans-tamil/wght.css';
import '@fontsource-variable/noto-sans-telugu/wght.css';
import './invite.css';
import { InviteApp } from './InviteApp';
import { loadWords, resolveLink } from './model';

if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
window.scrollTo(0, 0);

// the guest's words, if their language does not ship with the page (a few kilobytes, before the first draw)
await loadWords(resolveLink(window.location.search).lang);

createRoot(document.getElementById('invite-root')!).render(
  <StrictMode>
    <InviteApp />
  </StrictMode>,
);
