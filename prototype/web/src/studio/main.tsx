import { createRoot } from 'react-dom/client';
// fonts (all OFL-1.1): the interface, Hindi, and the headings in the invitation's own serif
import '@fontsource-variable/bricolage-grotesque/opsz.css';
import '@fontsource-variable/noto-sans-devanagari/wght.css';
import '@fontsource/cormorant-garamond/latin-600.css';
import './studio.css';
import { StudioApp } from './StudioApp';

createRoot(document.getElementById('studio-root')!).render(<StudioApp />);
