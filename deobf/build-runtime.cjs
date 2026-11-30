// Builds the shippable extension from the deobfuscated sources.
//
//   node deobf/build-runtime.cjs
//
// - assets/upo.js  <- deobf/upo.deob.js   (popup; offline links point at a
//                                          bundled local page)
// - assets/tne.js  <- deobf/tne.deob.js   (content script + two local unlocks)
// - assets/rgn.js  <- deobf/rgn.deob.js   (original worker: debugger bridge)
//
// No server, no socket and no account: premium, STYLE and HUMAN are unlocked
// entirely inside the extension.
//
//   rM = true   premium features
//   rc = 'F'    STYLE mode (the original server sent bjiwrji('cilo', 'WFa...'))
//
// HUMAN mode keeps the deobf build's MultiPV candidate picker, which replaces
// the old fixed-depth skill curve with a level-weighted, slightly noisy pick.
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const write = (name, data) => fs.writeFileSync(path.join(root, name), data);

function replaceOnce(source, pattern, replacement, label) {
  const hits = source.match(pattern);
  const count = hits ? hits.length : 0;
  if (count !== 1) throw new Error(label + ': expected 1 match, found ' + count);
  return source.replace(pattern, replacement);
}

const upo = read('deobf/upo.deob.js');
const rgn = read('deobf/rgn.deob.js');
let tne = read('deobf/tne.deob.js');

// The obfuscator's self-defending regex `(((.+)+)+)+$` backtracks
// exponentially once the wrapper is pretty-printed. Its one-shot call is
// stripped from the deobf files; refuse to build if it ever comes back.
function assertNoAntiDebugCall(source, name) {
  const re = new RegExp('^\\s*' + name + '\\(\\);\\s*$', 'm');
  if (re.test(source)) throw new Error('anti-debug self-check still called: ' + name + '()');
}
assertNoAntiDebugCall(upo, 'u');
assertNoAntiDebugCall(rgn, 'y');
assertNoAntiDebugCall(tne, 'X');

// Guard the runtime features that make the offline build work at all.
function assertContains(source, needle, label) {
  if (!source.includes(needle)) throw new Error(label + ' missing from deobf source');
}
assertContains(tne, 'localSession = function ()', 'local session bootstrap');
assertContains(tne, 'localSelectors = function ()', 'local selector discovery');
assertContains(tne, 'rR = { connected: false, emit: function () {} };', 'inert auth socket stub');
assertContains(tne, "link)'", 'chess.com board selector fix');
assertContains(tne, 'Om.length >= 2 &&', '.fbt underflow guard');
assertContains(tne, 'er.lineWidth = o / 2.75 / 2.75', 'arrow shaft width invariant');
assertContains(tne, 'Of.style.zIndex = 9998', 'arrow canvas z-index invariant');
assertContains(tne, 'Hcand[Hidx] = Hmv', 'human candidate collector');
assertContains(tne, 'Htemp = 140, Hblu = 0.22', 'human level curve');
assertContains(tne, "if (r6 == 'STYK' && rc == 'F')", 'style search gate');
if (tne.includes('io.connect')) throw new Error('auth socket still referenced');
if (tne.includes('localLicense')) throw new Error('service-worker license wake-up still referenced');
if (tne.includes('127.0.0.1') || tne.includes('162.248.93.34')) throw new Error('server address still referenced');

assertContains(upo, "chrome.runtime.getURL('assets/local.html')", 'offline link target');
if (upo.includes('127.0.0.1') || upo.includes('162.248.93.34')) throw new Error('server address still referenced in popup');

// Premium flag starts enabled and there is no socket handler left to flip it.
tne = replaceOnce(tne, /^ {4}rM = false,$/m, '    rM = true,', 'premium default');

// STYLE mode was unlocked by the auth socket event bjiwrji('cilo', 'WFa...').
// This build has no socket at all, so flip the verified-style flag directly.
tne = replaceOnce(tne, /^ {4}rc = false,$/m, "    rc = 'F',", 'style unlock');

write('assets/upo.js', upo);
write('assets/tne.js', tne);
write('assets/rgn.js', rgn);

for (const [file, data] of [
  ['assets/upo.js', upo],
  ['assets/tne.js', tne],
  ['assets/rgn.js', rgn],
]) {
  console.log(file.padEnd(22) + String(Buffer.byteLength(data)).padStart(12) + ' bytes');
}
if (!tne.includes('    rM = true,') || tne.includes('rM = Of;')) {
  throw new Error('premium patch missing after write');
}
if (!tne.includes("    rc = 'F',") || tne.includes('    rc = false,')) {
  throw new Error('style unlock patch missing after write');
}
if (!rgn.includes('chrome.debugger.onDetach')) {
  throw new Error('worker debugger bridge missing after write');
}
console.log('runtime built: deobfuscated sources, premium + style unlocked, zero servers');
