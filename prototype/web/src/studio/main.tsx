import { createRoot } from 'react-dom/client';
// fonts (all OFL-1.1): the interface, Hindi, and the headings in the invitation's own serif
import '@fontsource-variable/bricolage-grotesque/opsz.css';
import '@fontsource-variable/noto-sans-devanagari/wght.css';
import '@fontsource/cormorant-garamond/latin-600.css';
import './studio.css';
import { StudioApp } from './StudioApp';
import { BuyFlow, HostHome } from './Account';

// the host's pages: buying a template (?buy=<slug>, from the marketplace), "My templates" (?home=1), else the studio
const q = new URLSearchParams(window.location.search);
const buy = q.get('buy');
createRoot(document.getElementById('studio-root')!).render(buy ? <BuyFlow slug={buy} /> : q.get('home') === '1' ? <HostHome /> : <StudioApp />);
