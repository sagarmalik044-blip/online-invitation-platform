#!/usr/bin/env node
/**
 * TPL-COPY-1 proof renders (F-020): renders every copied template through the ONE engine
 * renderer with host edits and per-guest composition, writing self-contained HTML pages
 * (assets copied alongside) for the owner's capture pass.
 *
 *   node packages/template-runtime/scripts/render-copies.mjs [outDir]
 *
 * outDir defaults to the tpl-copy-1 evidence folder; per template it writes:
 *   <slug>/01-default-en.html   content as shipped, guest-en, all functions ticked
 *   <slug>/02-edited.html       host edits via applyHostEdit (names, date, variation, a
 *                              hidden optional section), guest-en
 *   <slug>/03-hi.html           second language (hi), guest-hi
 *   <slug>/04-guest-ceremony-only.html  one ceremony ticked — own name + ticked-only
 *   <slug>/05-guest-zero.html   zero ticks — the engine-injected neutral line
 *   <slug>/assets/…             the quarantined art (copied for file:// screenshots)
 *   <slug>/proof.json           what each page renders (for the report)
 *
 * The Google Fonts link in the head is harness-only (the engine names font-family tokens;
 * font binaries are not shipped — ENGINE §6); each family is OFL-licensed on Google Fonts.
 */
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  applyHostEdit,
  createHostDraft,
  etagForRevision,
  parseTemplatePackage,
  renderInvitationDocument,
  validateHostContent,
} from '../src/index.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '..', '..', '..');
const outDir = path.resolve(
  process.argv[2] ?? 'C:/Users/sagar/Downloads/ih-worktrees/tpl-copy-1-evidence/proof',
);

const FONT_LINKS = {
  'invitima-royal-gateway':
    'https://fonts.googleapis.com/css2?family=Cinzel+Decorative:wght@400;700&family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;0,700;1,400&family=Great+Vibes&family=Inter:wght@400;600&display=swap',
  'loveinvite-chateau-keyhole':
    'https://fonts.googleapis.com/css2?family=Alex+Brush&family=Italiana&family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400&display=swap',
  'taptopromise-midnight-royale':
    'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,300;0,400;0,500;0,600;1,400&family=Amiri:wght@400;700&family=DM+Sans:wght@400;500;700&display=swap',
};

const SLUGS = Object.keys(FONT_LINKS);
const manifest = { templates: [] };

for (const slug of SLUGS) {
  const dir = path.join(repoRoot, 'templates', slug);
  const parsed = parseTemplatePackage(
    JSON.parse(readFileSync(path.join(dir, 'template.package.json'), 'utf8')),
  );
  if (!parsed.ok) throw new Error(`${slug}: ${JSON.stringify(parsed.issues)}`);
  const template = parsed.value;
  const content = validateHostContent(
    template,
    JSON.parse(readFileSync(path.join(dir, 'examples', 'content.json'), 'utf8')),
  );
  if (!content.ok) throw new Error(`${slug} content: ${JSON.stringify(content.issues)}`);
  const guests = JSON.parse(readFileSync(path.join(dir, 'examples', 'guests.json'), 'utf8'));

  const pageDir = path.join(outDir, slug);
  const assetDir = path.join(pageDir, 'assets');
  mkdirSync(assetDir, { recursive: true });
  const assetUrls = {};
  for (const asset of template.manifest.assets) {
    const ext = asset.mime === 'image/jpeg' ? 'jpg' : asset.mime.split('/')[1];
    const name = `${asset.id}.${ext}`;
    copyFileSync(path.join(dir, 'assets', name), path.join(assetDir, name));
    assetUrls[asset.contentHash] = `assets/${name}`;
  }

  const fontLink = FONT_LINKS[slug];
  const pages = [];

  function writePage(name, guest, editedContent, note) {
    const html = renderInvitationDocument({
      template,
      content: editedContent ?? content.value,
      guest,
      assetUrls,
    });
    // harness-only font link (engine stays self-contained; see header comment)
    const withFonts = html.replace(
      '</title>',
      `</title><link rel="stylesheet" href="${fontLink}">`,
    );
    writeFileSync(path.join(pageDir, name), withFonts, 'utf8');
    pages.push({ name, note, bytes: Buffer.byteLength(withFonts) });
  }

  writePage('01-default-en.html', guests['guest-en'], null, 'shipped content, guest-en, all ticks');
  writePage('03-hi.html', guests['guest-hi'], null, 'second language (hi)');
  writePage(
    '04-guest-ceremony-only.html',
    guests['guest-ceremony-only'],
    null,
    'one ceremony ticked — own name, ticked-only sections/assets',
  );
  writePage('05-guest-zero.html', guests['guest-zero'], null, 'zero ticks — functionsEmpty');

  // rebuild page 02 through the customisation layer (applyHostEdit) for real
  const created = createHostDraft(template, content.value);
  if (!created.ok) throw new Error(`${slug}: draft ${JSON.stringify(created.issues)}`);
  const variationId = template.manifest.variations[1]?.id ?? template.manifest.defaultVariation;
  const hidable = slug === 'loveinvite-chateau-keyhole' ? 'letter' : 'scratchReveal';
  const edited = applyHostEdit({
    template,
    draft: created.draft,
    ifMatch: etagForRevision(created.draft.revision),
    patch: {
      couple: { bride: { name: 'Ananya' }, groom: { name: 'Vihaan' } },
      event: {
        title: 'Ananya & Vihaan — The Celebration',
        date: { local: '2028-05-20T18:00', timeZone: 'Asia/Kolkata' },
      },
      variation: variationId,
      sections: { hidden: [hidable] },
    },
  });
  if (!edited.ok) throw new Error(`${slug}: edit ${JSON.stringify(edited)}`);
  writePage(
    '02-edited.html',
    guests['guest-en'],
    edited.draft.content,
    `applyHostEdit rev ${edited.draft.revision}: names, date, variation '${variationId}', hidden '${hidable}'`,
  );

  manifest.templates.push({
    slug,
    templateId: template.manifest.id,
    version: template.manifest.version,
    assetCount: template.manifest.assets.length,
    pages,
  });
}

writeFileSync(path.join(outDir, 'proof.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
for (const t of manifest.templates) {
  console.log(`${t.slug}: ${t.pages.length} pages, ${t.assetCount} assets copied`);
}
console.log('proof written:', outDir);
