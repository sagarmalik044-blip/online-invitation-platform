/**
 * A small reader for Excel files (.xlsx, Office Open XML) for the guest import (FR-GST-03: the first sheet by default,
 * a sheet picker, formulas read as their saved values). Written here with the browser's own zip inflater
 * (DecompressionStream) and XML parser, so no library is needed. It reads text, numbers and saved formula results;
 * it never runs anything in the file. Old .xls files are not read (they are not zip files).
 */

export interface Sheet {
  name: string;
  rows: string[][];
}

/** the most a file may unpack to, so a crafted file cannot fill the memory */
const MAX_UNPACKED = 60 * 1024 * 1024;

interface Entry {
  name: string;
  method: number;
  size: number;
  offset: number;
}

function entries(buf: Uint8Array): Map<string, Entry> {
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  // the end-of-central-directory record is in the last 64 KiB + 22 bytes
  let end = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (v.getUint32(i, true) === 0x06054b50) {
      end = i;
      break;
    }
  }
  if (end < 0) throw new Error('not a zip file');
  const count = v.getUint16(end + 10, true);
  let p = v.getUint32(end + 16, true);
  const dec = new TextDecoder();
  const out = new Map<string, Entry>();
  for (let k = 0; k < count; k++) {
    if (v.getUint32(p, true) !== 0x02014b50) throw new Error('bad zip directory');
    const method = v.getUint16(p + 10, true);
    const size = v.getUint32(p + 20, true);
    const nameLen = v.getUint16(p + 28, true);
    const extraLen = v.getUint16(p + 30, true);
    const commentLen = v.getUint16(p + 32, true);
    const local = v.getUint32(p + 42, true);
    const name = dec.decode(buf.subarray(p + 46, p + 46 + nameLen));
    // the data starts after the local header, whose name and extra lengths may differ from the directory's
    const offset = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    out.set(name, { name, method, size, offset });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

async function unpack(buf: Uint8Array, e: Entry, budget: { left: number }): Promise<string> {
  const data = buf.subarray(e.offset, e.offset + e.size);
  let bytes: Uint8Array;
  if (e.method === 0) bytes = data;
  else if (e.method === 8) {
    const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    const reader = stream.getReader();
    const parts: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      budget.left -= value.length;
      if (budget.left < 0) {
        await reader.cancel();
        throw new Error('file too large when unpacked');
      }
      parts.push(value);
    }
    bytes = new Uint8Array(total);
    let o = 0;
    for (const part of parts) {
      bytes.set(part, o);
      o += part.length;
    }
  } else throw new Error(`zip method ${e.method} not supported`);
  return new TextDecoder().decode(bytes);
}

const xml = (s: string) => {
  const d = new DOMParser().parseFromString(s, 'application/xml');
  if (d.getElementsByTagName('parsererror').length) throw new Error('bad XML');
  return d;
};
/** elements by local name, whatever their namespace prefix */
const all = (root: Document | Element, local: string) => Array.from(root.getElementsByTagName('*')).filter((el) => el.localName === local);
const kids = (el: Element, local: string) => Array.from(el.children).filter((c) => c.localName === local);
/** the text of a cell's rich text or plain text, without the phonetic guides */
const textOf = (el: Element) =>
  all(el, 't')
    .filter((t) => t.parentElement?.localName !== 'rPh')
    .map((t) => t.textContent ?? '')
    .join('');
/** "C12" → 2 (the column, from 0) */
const colOf = (ref: string) => {
  const letters = /^[A-Z]+/.exec(ref)?.[0] ?? '';
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
};
/** numbers as Excel saved them; whole numbers written in exponent form (a long phone number) come back as digits */
const numberText = (v: string) => (/e/i.test(v) && Number.isFinite(Number(v)) && Number.isInteger(Number(v)) ? BigInt(Number(v)).toString() : v);

/** Every sheet of an .xlsx file, in the workbook's order, as rows of cell texts. */
export async function readXlsx(file: Blob): Promise<Sheet[]> {
  const buf = new Uint8Array(await file.arrayBuffer());
  const list = entries(buf);
  const budget = { left: MAX_UNPACKED };
  const get = async (name: string) => {
    const e = list.get(name);
    return e ? unpack(buf, e, budget) : null;
  };
  const wbText = await get('xl/workbook.xml');
  if (!wbText) throw new Error('no workbook');
  const wb = xml(wbText);
  const relsText = await get('xl/_rels/workbook.xml.rels');
  const rels = new Map<string, string>();
  if (relsText) for (const r of all(xml(relsText), 'Relationship')) rels.set(r.getAttribute('Id') ?? '', r.getAttribute('Target') ?? '');
  const sstText = await get('xl/sharedStrings.xml');
  const shared = sstText ? all(xml(sstText), 'si').map(textOf) : [];
  const sheets: Sheet[] = [];
  for (const s of all(wb, 'sheet')) {
    const rid = Array.from(s.attributes).find((a) => a.localName === 'id')?.value ?? '';
    const target = rels.get(rid);
    if (!target) continue;
    const path = target.startsWith('/') ? target.slice(1) : `xl/${target.replace(/^\.\//, '')}`;
    const text = await get(path);
    if (!text) continue;
    const rows: string[][] = [];
    for (const row of all(xml(text), 'row')) {
      const r = Number(row.getAttribute('r')) - 1;
      const cells: string[] = [];
      let next = 0;
      for (const c of kids(row, 'c')) {
        const ref = c.getAttribute('r');
        const col = ref ? colOf(ref) : next;
        next = col + 1;
        const type = c.getAttribute('t');
        const v = kids(c, 'v')[0]?.textContent ?? '';
        let value = '';
        if (type === 's') value = shared[Number(v)] ?? '';
        else if (type === 'inlineStr') value = kids(c, 'is')[0] ? textOf(kids(c, 'is')[0]!) : '';
        else if (type === 'b') value = v === '1' ? 'TRUE' : 'FALSE';
        else if (type === 'str' || type === 'e') value = v;
        else value = numberText(v);
        cells[col] = value;
      }
      const at = Number.isInteger(r) && r >= 0 ? r : rows.length;
      rows[at] = Array.from(cells, (x) => x ?? '');
    }
    sheets.push({ name: s.getAttribute('name') ?? `Sheet ${sheets.length + 1}`, rows: Array.from(rows, (x) => x ?? []) });
  }
  if (!sheets.length) throw new Error('no sheets');
  return sheets;
}

/** whether a file looks like an .xlsx (a zip) by its name or type */
export const isXlsx = (f: File) => /\.xlsx$/i.test(f.name) || f.type === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
