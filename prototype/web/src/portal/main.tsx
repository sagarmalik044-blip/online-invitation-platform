import { createRoot } from 'react-dom/client';
// fonts (all OFL-1.1): the interface, Hindi and the page headings' serif (.st-h2), as in the studio
import '@fontsource-variable/bricolage-grotesque/opsz.css';
import '@fontsource-variable/noto-sans-devanagari/wght.css';
import '@fontsource/cormorant-garamond/latin-600.css';
// the portal uses the studio's interface kit (the product's apps share one design system), plus its own few rules
import '../studio/studio.css';
import './portal.css';
import { PartnerPortal } from './Partner';

// Website B (FRONTEND_ARCHITECTURE §1: one build for the staff and partner realms): this prototype page is the
// partners' realm (B11)
createRoot(document.getElementById('portal-root')!).render(<PartnerPortal />);
