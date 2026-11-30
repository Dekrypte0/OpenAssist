// Print context windows for several tokens. Usage: node scan.cjs <file> <before> <after> tok1 tok2 ...
const fs = require('fs');
const file = process.argv[2];
const before = parseInt(process.argv[3], 10);
const after = parseInt(process.argv[4], 10);
const toks = process.argv.slice(5);
const s = fs.readFileSync(file, 'utf8');
for (const tok of toks) {
  console.log('################ ' + tok);
  let idx = 0, n = 0;
  while (n < 10) {
    idx = s.indexOf(tok, idx);
    if (idx < 0) break;
    console.log('--- @' + idx + ' ---');
    console.log(s.slice(Math.max(0, idx - before), idx + tok.length + after).replace(/\s+/g, ' '));
    idx += tok.length;
    n++;
  }
  if (n === 0) console.log('(not found)');
  console.log();
}
