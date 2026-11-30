// Print context windows around a literal in a file. Usage: node peek.cjs file literal [before] [after] [limit]
const fs = require('fs');
const file = process.argv[2];
const lit = process.argv[3];
const before = parseInt(process.argv[4] || '300', 10);
const after = parseInt(process.argv[5] || '600', 10);
const limit = parseInt(process.argv[6] || '5', 10);
const s = fs.readFileSync(file, 'utf8');
let idx = 0, n = 0;
while (n < limit) {
  idx = s.indexOf(lit, idx);
  if (idx < 0) break;
  const chunk = s.slice(Math.max(0, idx - before), idx + lit.length + after).replace(/\s+/g, ' ');
  console.log('----- @' + idx + ' -----\n' + chunk + '\n');
  idx += lit.length;
  n++;
}
if (n === 0) console.log('(not found: ' + lit + ')');
