// Writes InvitationHub's own logo mark (512², shown 40 px). The reference's artwork lives in
// public/art/ under ART-1B's MANIFEST.md (owner decision OD-29); this script never touches it.
import fs from 'node:fs';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const out = path.join(here, '..', 'public', 'art');
fs.mkdirSync(out, { recursive: true });

fs.writeFileSync(path.join(out, 'logo.svg'), `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512" role="img" aria-label="InvitationHub mark">
<circle cx="256" cy="256" r="248" fill="#2d1407"/>
<circle cx="256" cy="256" r="230" fill="none" stroke="#b08d57" stroke-width="6" opacity=".8"/>
<path d="M176 350 V250 a80 80 0 0 1 160 0 V350" fill="none" stroke="#f7f1e6" stroke-width="12" stroke-linecap="round"/>
<path d="M256 154 l12 28 28 12 -28 12 -12 28 -12 -28 -28 -12 28 -12z" fill="#c9953a"/>
<path d="M160 372 H352" stroke="#b08d57" stroke-width="10" stroke-linecap="round"/>
</svg>`);

console.log('wrote public/art/logo.svg');
