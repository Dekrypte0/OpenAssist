const fs = require('fs');
const [, , file, token, after, out] = process.argv;
const s = fs.readFileSync(file, 'utf8');
const i = s.indexOf(token);
if (i < 0) { console.error('not found'); process.exit(1); }
const chunk = s.slice(i, i + Number(after));
let wrapped = '';
for (let p = 0; p < chunk.length; p += 200) wrapped += chunk.slice(p, p + 200) + '\n';
fs.writeFileSync(out, 'at ' + i + '\n' + wrapped);
console.log('wrote', out, chunk.length, 'chars');
