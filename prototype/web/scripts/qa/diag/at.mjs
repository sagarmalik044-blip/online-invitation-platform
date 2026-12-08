// Prints the code around a position the trace reported (url, line, column) in a built chunk, to name the function.
//   node scripts/qa/diag/at.mjs <distFile> <line> <column> [radius=260]
import fs from 'node:fs';

const [file, lineArg, colArg, radArg = '260'] = process.argv.slice(2);
const line = Number(lineArg);
const col = Number(colArg);
const rad = Number(radArg);
const text = fs.readFileSync(file, 'utf8');
const lines = text.split('\n');
const src = lines[line - 1] ?? '';
const a = Math.max(0, col - rad);
const b = Math.min(src.length, col + rad);
console.log(`${file} line ${line} (${src.length} chars), column ${col}`);
console.log(JSON.stringify(src.slice(a, col)) + '  <<<HERE>>>  ' + JSON.stringify(src.slice(col, b)));
