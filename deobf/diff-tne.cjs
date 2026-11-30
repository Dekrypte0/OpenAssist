const fs = require('fs');
const A = 'C:/Users/Cagdas/Downloads/ChessAssist-v28.5/ChessAssist-v28.5/assets/tne.js';
const B = 'C:/Users/Cagdas/Downloads/chess assist copy/chessassist/assets/tne.js';
const a = fs.readFileSync(A, 'utf8');
const b = fs.readFileSync(B, 'utf8');
const regions = [];
let i = 0;
while (i < a.length && i < b.length) {
  if (a[i] === b[i]) { i++; continue; }
  const start = i;
  i++; // skip the differing byte itself
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  regions.push([start, i]);
  if (regions.length > 20) break;
}
console.log('pristine length', a.length, 'patched length', b.length, 'differing regions', regions.length);
for (const [s, e] of regions) {
  console.log('@' + s);
  console.log('  pristine:', JSON.stringify(a.slice(Math.max(0, s - 30), Math.min(a.length, e + 30))));
  console.log('  patched :', JSON.stringify(b.slice(Math.max(0, s - 30), Math.min(b.length, e + 32))));
}
