// HYGIENE-1 — compares the before/after DOM snapshots (P-20: move literals with no behaviour change).
import fs from 'node:fs';

const dir = 'C:/Users/sagar/Downloads/ih-worktrees/hygiene1-evidence';
const before = JSON.parse(fs.readFileSync(`${dir}/snapshot-before.json`, 'utf8'));
const after = JSON.parse(fs.readFileSync(`${dir}/snapshot-after.json`, 'utf8'));
const a = before.snap;
const b = after.snap;
const res = {};
const eq = (name, x, y) => {
  const same = JSON.stringify(x) === JSON.stringify(y);
  res[name] = same ? 'IDENTICAL' : 'DIFF';
  if (!same) {
    if (typeof x === 'string' && typeof y === 'string') {
      let i = 0;
      while (i < x.length && i < y.length && x[i] === y[i]) i++;
      console.log(`[${name}] first diff at ${i}: before=${JSON.stringify(x.slice(Math.max(0, i - 40), i + 80))} after=${JSON.stringify(y.slice(Math.max(0, i - 40), i + 80))}`);
    } else if (Array.isArray(x) && Array.isArray(y)) {
      console.log(`[${name}] length before ${x.length} after ${y.length}`);
      for (let i = 0; i < Math.max(x.length, y.length); i++) {
        if (JSON.stringify(x[i]) !== JSON.stringify(y[i])) {
          console.log(`  #${i} before=${JSON.stringify(x[i])}`);
          console.log(`  #${i} after =${JSON.stringify(y[i])}`);
        }
      }
    } else {
      console.log(`[${name}] before=${JSON.stringify(x)} after=${JSON.stringify(y)}`);
    }
  }
};
eq('title', a.title, b.title);
eq('metaDescription', a.metaDescription, b.metaDescription);
eq('noscript', a.noscript, b.noscript);
eq('bodyText', a.text, b.text);
eq('ariaAltTitleAttrs', a.attrs, b.attrs);
eq('sectionHeightsAndTops', a.secs, b.secs);
eq('docHeight', a.docHeight, b.docHeight);
eq('scrollWidth', a.scrollWidth, b.scrollWidth);
eq('demoHits', a.demoHits, b.demoHits);
console.log(JSON.stringify(res, null, 1));
console.log('--- served head before ---');
console.log(before.servedHtmlHead.replace(/\s+/g, ' ').slice(0, 700));
console.log('--- served head after ---');
console.log(after.servedHtmlHead.replace(/\s+/g, ' ').slice(0, 700));
fs.writeFileSync(`${dir}/snapshot-compare.json`, JSON.stringify(res, null, 2));
