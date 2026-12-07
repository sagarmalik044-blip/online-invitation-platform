import { createRoot } from 'react-dom/client';
// fonts (all OFL-1.1): the interface, Hindi and the page headings' serif (.st-h2), as in the studio and the
// partners' portal
import '@fontsource-variable/bricolage-grotesque/opsz.css';
import '@fontsource-variable/noto-sans-devanagari/wght.css';
import '@fontsource/cormorant-garamond/latin-600.css';
// Website B shares one design system: the studio's interface kit, the portal's rules, and the console's own few
import '../../studio/studio.css';
import '../portal.css';
import './admin.css';
import { AdminConsole } from './Admin';

// Website B (FRONTEND_ARCHITECTURE §1: one build for the staff and partner realms): this prototype page is the staff
// realm (B10)
createRoot(document.getElementById('admin-root')!).render(<AdminConsole />);
