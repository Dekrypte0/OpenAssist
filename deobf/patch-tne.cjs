// Patch the pristine content script so premium-gated modes are enabled offline.
// Exact-token replacements only; aborts if a token is not found exactly once.
const fs = require('fs');
const file = process.argv[2];
let s = fs.readFileSync(file, 'utf8');

const patches = [
  ['rp=![],rM=![],rn', 'rp=![],rM=!![],rn'],           // premium flag default
  ['rM=Of;if(Of==![]){', 'rM=!![];if(Of==![]){'],       // server cannot downgrade
];

for (const [from, to] of patches) {
  const first = s.indexOf(from);
  if (first < 0) throw new Error('token not found: ' + from);
  if (s.indexOf(from, first + 1) >= 0) throw new Error('token not unique: ' + from);
  s = s.slice(0, first) + to + s.slice(first + from.length);
  console.log('patched @' + first + ': ' + from + '  ->  ' + to);
}

fs.writeFileSync(file, s, 'utf8');
console.log('written', file, s.length, 'chars');
