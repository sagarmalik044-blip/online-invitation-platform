import { createRoot } from 'react-dom/client';
// fonts (all OFL-1.1): the interface, Hindi, and the headings in the invitation's own serif
import '@fontsource-variable/bricolage-grotesque/opsz.css';
import '@fontsource-variable/noto-sans-devanagari/wght.css';
import '@fontsource/cormorant-garamond/latin-600.css';
// the further launch languages (B7; OFL-1.1), each downloaded only for text in its script
import '@fontsource-variable/noto-sans-gujarati/wght.css';
import '@fontsource-variable/noto-sans-bengali/wght.css';
import '@fontsource-variable/noto-sans-tamil/wght.css';
import '@fontsource-variable/noto-sans-telugu/wght.css';
import './studio.css';
import { StudioApp } from './StudioApp';
import { BuyFlow, HostHome } from './Account';
import { loadStudioWords } from './ui';
import { KEYS, readJSON } from '../invite/storage';
import type { Lang } from '../invite/model';

// the host's interface language, if its words do not ship with the page (B7)
await loadStudioWords(readJSON<Lang>(KEYS.uiLang, 'en'));

// the host's pages: buying a template (?buy=<slug>, from the marketplace), "My templates" (?home=1), else the studio
const q = new URLSearchParams(window.location.search);
const buy = q.get('buy');
createRoot(document.getElementById('studio-root')!).render(buy ? <BuyFlow slug={buy} /> : q.get('home') === '1' ? <HostHome /> : <StudioApp />);
