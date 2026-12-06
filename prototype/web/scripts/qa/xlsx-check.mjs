// Guest import from Excel (FR-GST-03) and undo of an import (FR-GST-12, BR-66), in a fresh browser. The test files are
// made here as real .xlsx zips the way Excel writes them (deflated parts, namespace prefixes, shared strings with rich
// text, an inline string, a number for a phone, a formula with its saved value, a gap column, two sheets, a Hindi
// name), plus an old .xls name, a broken file and a file over the size limit.
//   node scripts/qa/xlsx-check.mjs <outDir>   (from prototype/web, preview on 5174)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { pathToFileURL } from 'node:url';

const WEB = process.cwd();
const { launch, sleep } = await import(pathToFileURL(path.join(WEB, 'scripts/harness/lib/browser.mjs')).href);
const out = process.argv[2];
if (!out) throw new Error('usage: node scripts/qa/xlsx-check.mjs <outDir>');
fs.mkdirSync(out, { recursive: true });
const B = 'http://localhost:5174';
const R = [];
const ok = (name, pass, value) => {
  R.push({ name, pass, value });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}: ${value}`);
};

// ---- a zip writer (deflate, or stored for one part, as files from some tools have)
function zip(files) {
  const parts = [];
  const central = [];
  let offset = 0;
  for (const [name, text, stored] of files) {
    const raw = Buffer.from(text, 'utf8');
    const data = stored ? raw : zlib.deflateRawSync(raw);
    const n = Buffer.from(name, 'utf8');
    const crc = zlib.crc32(raw);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(stored ? 0 : 8, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(n.length, 26);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0);
    cen.writeUInt16LE(20, 4);
    cen.writeUInt16LE(20, 6);
    cen.writeUInt16LE(stored ? 0 : 8, 10);
    cen.writeUInt32LE(crc, 16);
    cen.writeUInt32LE(data.length, 20);
    cen.writeUInt32LE(raw.length, 24);
    cen.writeUInt16LE(n.length, 28);
    cen.writeUInt32LE(offset, 42);
    parts.push(local, n, data);
    central.push(cen, n);
    offset += local.length + n.length + data.length;
  }
  const size = central.reduce((s, b) => s + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(size, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, ...central, end]);
}
const NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const sheetXml = (rows) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet ${NS}><sheetData>${rows}</sheetData></worksheet>`;
const xlsx = zip([
  ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>'],
  ['xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook ${NS}><sheets><sheet name="Guests" sheetId="1" r:id="rId1"/><sheet name="Office" sheetId="2" r:id="rId2"/></sheets></workbook>`],
  ['xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="/xl/worksheets/sheet2.xml"/></Relationships>', true],
  ['xl/sharedStrings.xml', `<?xml version="1.0" encoding="UTF-8"?><sst ${NS} count="8" uniqueCount="8"><si><t>Name</t></si><si><t>Phone</t></si><si><t>Group</t></si><si><t>Language</t></si><si><t>People</t></si><si><r><t>Priya </t></r><r><rPr><b/></rPr><t>Sharma</t></r></si><si><t>Family</t></si><si><t>राहुल वर्मा</t></si></sst>`],
  ['xl/worksheets/sheet1.xml', sheetXml(
    '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c><c r="D1" t="s"><v>3</v></c><c r="F1" t="s"><v>4</v></c></row>' +
    '<row r="2"><c r="A2" t="s"><v>5</v></c><c r="B2"><v>9876543210</v></c><c r="C2" t="s"><v>6</v></c><c r="D2" t="inlineStr"><is><t>en</t></is></c><c r="F2"><f>1+1</f><v>2</v></c></row>' +
    '<row r="4"><c r="A4" t="s"><v>7</v></c><c r="B4" t="str"><v>+91 91234 56789</v></c><c r="C4" t="s"><v>6</v></c><c r="D4" t="inlineStr"><is><t>hi</t></is></c><c r="F4"><v>3</v></c></row>',
  )],
  ['xl/worksheets/sheet2.xml', sheetXml('<row r="1"><c r="A1" t="inlineStr"><is><t>Name</t></is></c><c r="B1" t="inlineStr"><is><t>Mobile</t></is></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>Anil Kumar</t></is></c><c r="B2"><v>9.812345678E9</v></c></row>')],
]);
fs.writeFileSync(path.join(out, 'guests.xlsx'), xlsx);

const b = await launch();
const errors = [];
const ctx = await b.newContext({ viewport: { width: 1366, height: 800 } });
const s = await ctx.newPage();
s.on('pageerror', (e) => errors.push(e.message));
s.on('dialog', (d) => void d.accept());
await s.goto(`${B}/studio/#guests`, { waitUntil: 'networkidle' });
await s.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('ih.')).forEach((k) => localStorage.removeItem(k)));
await s.reload({ waitUntil: 'networkidle' });
await sleep(1000);
const dlg = () => s.locator('dialog[open]');
const choose = async (name, buffer, mimeType) => {
  await s.getByRole('button', { name: 'Import a file (CSV or Excel)' }).click();
  await dlg().locator('input[type="file"]').setInputFiles({ name, mimeType, buffer });
  await sleep(500);
};

// the guarded cases first, one after another in the same dialog (it stays on the file step after a refusal)
const XL = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
await choose('old.xls', Buffer.from('not a zip'), 'application/vnd.ms-excel');
const oldMsg = await dlg().locator('.st-error').textContent().catch(() => '');
await dlg().locator('input[type="file"]').setInputFiles({ name: 'broken.xlsx', mimeType: XL, buffer: Buffer.from('PK broken') });
await sleep(400);
const badMsg = await dlg().locator('.st-error').textContent().catch(() => '');
await dlg().locator('input[type="file"]').setInputFiles({ name: 'big.xlsx', mimeType: XL, buffer: Buffer.alloc(5 * 1024 * 1024 + 10) });
await sleep(400);
const bigMsg = await dlg().locator('.st-error').textContent().catch(() => '');
ok('an old .xls, a broken file and a too-large file each get a clear message', oldMsg.includes('.xls') && badMsg.includes('could not be read') && bigMsg.includes('larger than 5 MB'), `${oldMsg} | ${badMsg} | ${bigMsg}`);
await dlg().getByRole('button', { name: 'Close' }).click();

// the Excel file: the first sheet, the columns matched, the values read
await choose('guests.xlsx', xlsx, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
const sheetsOffered = await dlg().locator('select').first().locator('option').allTextContents();
const mapped = await dlg().locator('select').evaluateAll((l) => l.slice(1).map((x) => x.selectedOptions[0]?.textContent));
ok('the sheets are offered, the first one taken, the columns matched by name', sheetsOffered.join() === 'Guests,Office' && mapped.slice(0, 5).join() === 'Name,Phone,Group,Language,People', `${sheetsOffered.join()} | ${mapped.join()}`);
await dlg().getByRole('button', { name: 'Check before adding' }).click();
await sleep(300);
const rows = await dlg().locator('tbody tr').evaluateAll((l) => l.map((tr) => [...tr.querySelectorAll('td')].map((td) => (td.querySelector('input.st-cell') ? `${td.querySelector('input.st-cell').value} ${td.textContent.trim()}`.trim() : td.textContent.trim()))));
await s.screenshot({ path: path.join(out, 'xlsx-1-check.png') });
const priya = rows.find((r) => r[2].startsWith('Priya Sharma'));
const rahul = rows.find((r) => r[2].startsWith('राहुल वर्मा'));
ok('rich text, a number phone, a text phone and a Hindi name are read; the empty row is skipped', rows.length === 2 && !!priya && priya[3].startsWith('9876543210') && priya[3].includes('+919876543210') && !!rahul && rahul[3].includes('+919123456789') && rows.every((r) => r[6] === '✓'), JSON.stringify(rows.map((r) => [r[2], r[3], r[4], r[6]])));
await dlg().getByLabel(/I know these people/).check();
await dlg().getByRole('button', { name: /^Add 2 guests$/ }).click();
await sleep(400);
const added = await s.evaluate(() => JSON.parse(localStorage.getItem('ih.studio.guests')).map((g) => ({ name: g.name, phone: g.phone, lang: g.lang, party: g.party })));
ok('the formula is read as its saved value; language and people come from the file', added.length === 2 && added.find((g) => g.name === 'Priya Sharma')?.party === 2 && added.find((g) => g.name === 'राहुल वर्मा')?.lang === 'hi' && added.find((g) => g.name === 'राहुल वर्मा')?.party === 3, JSON.stringify(added));

// the other sheet, picked by the host
await choose('guests.xlsx', xlsx, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
await dlg().locator('select').first().selectOption({ label: 'Office' });
await sleep(200);
await dlg().getByRole('button', { name: 'Check before adding' }).click();
await sleep(300);
const office = await dlg().locator('tbody tr').evaluateAll((l) => l.map((tr) => [...tr.querySelectorAll('input.st-cell')].map((i) => i.value)));
ok('another sheet can be picked; a number saved in exponent form reads as the full phone', office.length === 1 && office[0][0] === 'Anil Kumar' && office[0][1] === '9812345678', JSON.stringify(office));
await dlg().getByRole('button', { name: 'Close' }).click();

// undo: offered for the batch, removes exactly its guests; refused once a link from it was sent
const note = await s.locator('.st-import-undo').first().textContent();
ok('the import can be undone, with the hours it stays possible', /Imported 2 guests/.test(note) && note.includes('24 hours'), note.replace(/\s+/g, ' ').slice(0, 120));
await s.getByRole('button', { name: 'Undo this import' }).click();
await sleep(300);
const afterUndo = await s.evaluate(() => JSON.parse(localStorage.getItem('ih.studio.guests')).length);
ok('undo removes the guests of that import', afterUndo === 0 && !(await s.$('.st-import-undo')), `${afterUndo} guests left`);
await choose('guests.xlsx', xlsx, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
await dlg().getByRole('button', { name: 'Check before adding' }).click();
await dlg().getByLabel(/I know these people/).check();
await dlg().getByRole('button', { name: /^Add 2 guests$/ }).click();
await sleep(300);
await s.evaluate(() => {
  const g = JSON.parse(localStorage.getItem('ih.studio.guests'));
  g[0].shared = Date.now();
  localStorage.setItem('ih.studio.guests', JSON.stringify(g));
});
await s.reload({ waitUntil: 'networkidle' });
await sleep(800);
const blocked = await s.evaluate(() => ({ disabled: document.querySelector('.st-import-undo button')?.disabled, why: document.querySelector('.st-import-undo .st-hint')?.textContent ?? '' }));
ok('once a link from the import was sent, it cannot be undone (BR-66)', blocked.disabled === true && blocked.why.includes('already sent'), blocked.why);
await s.screenshot({ path: path.join(out, 'xlsx-2-undo.png') });
await b.close();
ok('no script errors', errors.length === 0, errors.length ? errors.slice(0, 3).join(' | ') : 'none');
fs.writeFileSync(path.join(out, 'xlsx-check.json'), JSON.stringify({ R, errors }, null, 1));
console.log(`${R.filter((r) => r.pass).length} of ${R.length}`);
