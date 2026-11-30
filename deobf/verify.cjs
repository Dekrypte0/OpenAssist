// Final invariant check for the serverless Chess Assist build.
//
//   node deobf/build-runtime.cjs && node deobf/verify.cjs
//
// The extension must run with zero servers: no account, no login, no billing,
// no loopback bridge, no socket. Premium and STYLE are unlocked locally and
// HUMAN mode uses the MultiPV candidate picker.
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p));
const text = (p) => read(p).toString('utf8');
const exists = (p) => fs.existsSync(path.join(root, p));
let bad = 0;
function check(name, ok, extra) {
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (extra ? '  (' + extra + ')' : ''));
  if (!ok) bad++;
}

// ---------------------------------------------------------------------------
// manifest
// ---------------------------------------------------------------------------
const manifest = JSON.parse(text('manifest.json'));
check('manifest v28.5', manifest.version === '28.5' && manifest.manifest_version === 3);
check('popup entry', manifest.action.default_popup === './assets/edn.html');
check('content script', manifest.content_scripts[0].js[0] === './assets/tne.js');
check('service worker', manifest.background && manifest.background.service_worker === './assets/rgn.js');
check('permissions are storage + debugger',
  Array.isArray(manifest.permissions) &&
  manifest.permissions.length === 2 &&
  manifest.permissions.includes('storage') &&
  manifest.permissions.includes('debugger'));
check('no host permissions', !manifest.host_permissions || manifest.host_permissions.length === 0);
check('only the popup is web-accessible',
  manifest.web_accessible_resources.length === 1 &&
  manifest.web_accessible_resources[0].resources.length === 1 &&
  manifest.web_accessible_resources[0].resources[0] === 'assets/edn.html');

// ---------------------------------------------------------------------------
// binaries
// ---------------------------------------------------------------------------
const font = read('assets/font.ttf');
check('font is TTF', font.slice(0, 4).toString('hex') === '00010000', font.length + ' bytes');
for (const png of ['16', '32', '48', '96', '128']) {
  const b = read('assets/' + png + '.png');
  check(png + '.png signature', b.slice(0, 8).toString('hex') === '89504e470d0a1a0a', b.length + ' bytes');
}

// ---------------------------------------------------------------------------
// deobfuscated sources are the runtime
// ---------------------------------------------------------------------------
const upo = text('assets/upo.js');
const tne = text('assets/tne.js');
const rgn = text('assets/rgn.js');
const upoDeob = text('deobf/upo.deob.js');
const tneDeob = text('deobf/tne.deob.js');
const rgnDeob = text('deobf/rgn.deob.js');

check('runtime popup is deobf', upo === upoDeob && upo.includes('Deobfuscated from'));
check('runtime worker is deobf', rgn === rgnDeob);
check('runtime content is deobf', tne.startsWith('/* Deobfuscated from') && tne.includes('Stockfish.js'));

// Exactly two tokens differ from the deobf source: premium and STYLE.
const expectedTne = tneDeob
  .replace('    rM = false,', '    rM = true,')
  .replace('    rc = false,', "    rc = 'F',");
check('content == deobf + 2 unlock tokens', tne === expectedTne);

// ---------------------------------------------------------------------------
// zero servers
// ---------------------------------------------------------------------------
const offlineFiles = ['manifest.json', 'assets/upo.js', 'assets/tne.js', 'assets/rgn.js', 'assets/unlock.js', 'assets/local.html', 'assets/edn.html', 'assets/ain.css'];
const serverPatterns = [/127\.0\.0\.1/, /localhost/i, /45494/, /162\.248\.93\.34/, /ws:\/\//, /wss:\/\//, /socket\.io/i, /io\.connect/];
for (const file of offlineFiles) {
  const src = text(file);
  const hit = serverPatterns.find((re) => re.test(src));
  check('no server reference in ' + file, !hit, hit ? String(hit) : '');
}
for (const gone of ['server', 'deobf/license.deob.js', 'deobf/vendor', 'assets/socket.io.min.js']) {
  check('removed ' + gone, !exists(gone));
}
check('worker has no license bridge', !rgn.includes('importScripts') && !rgn.includes('local license bridge'));
check('content has no license wake-up', !tne.includes('localLicense'));
check('content has no embedded socket client', !tne.includes('Socket.IO v4.7.2'));

// Offline popup links.
const localLink = "chrome.runtime.getURL('assets/local.html')";
check('popup links to bundled page (x8)', upo.split(localLink).length - 1 === 8);
check('popup offline page exists', exists('assets/local.html'));
const localPage = text('assets/local.html');
check('local page is static', !localPage.includes('<script'));
check('local page uses bundled font', localPage.includes('font.ttf'));
check('local page says offline', localPage.includes('Offline Edition'));
check('no remote premium link', !upo.includes('https://chessassist.net/premium'));
check('no remote community link', !upo.includes('discord.gg'));

// ---------------------------------------------------------------------------
// local unlocks + features
// ---------------------------------------------------------------------------
check('premium default true', tne.includes('    rM = true,'));
check('no premium downgrade path', !tne.includes('rM = Of;'));
check('style unlocked in runtime', tne.includes("    rc = 'F',"));
check('old premium default gone', !tne.includes('    rM = false,'));
check('old style default gone', !tne.includes('    rc = false,'));
check('deobf keeps original premium default', tneDeob.includes('    rM = false,'));
check('deobf keeps original style default', tneDeob.includes('    rc = false,'));
check('style search gate intact', tne.includes("if (r6 == 'STYK' && rc == 'F')"));

check('human candidate collector', tne.includes('Hcand[Hidx] = Hmv'));
check('human level curve', tne.includes('Htemp = 140, Hblu = 0.22'));
check('human top level curve', tne.includes('Htemp = 12, Hblu = 0.004'));
check('human MultiPV search', tne.includes("postbox(['0', '5', '20', '40', '960'], OM, 5)"));
check('human cache reset per search', tne.includes('Hcand = [], Hscore = [], Hmate = [];'));

// Offline session bootstrap and platform fixes.
check('local session in deobf', tneDeob.includes('localSession = function ()'));
check('local selectors in deobf', tneDeob.includes('localSelectors = function ()'));
check('local session in runtime', tne.includes('localSession = function ()'));
check('local selectors in runtime', tne.includes('localSelectors = function ()'));
check('session starts on URL change', tne.includes('scarabsv(I), localSession());'));
check('inert auth socket stub', tne.includes('rR = { connected: false, emit: function () {} };'));
check('chess.com selector paren fixed', tne.includes("script,link)')"));
check('broken chess.com selector gone', !tne.includes("script,link')"));
check('.fbt underflow guarded', tne.includes('Om.length >= 2 &&'));

// Popup shim answers every server request locally.
const unlock = text('assets/unlock.js');
check('unlock answers login', unlock.includes("wants(keys, 'gfgr')"));
check('unlock answers premium', unlock.includes("wants(keys, 'dfgd')"));
check('unlock fills profile', unlock.includes('gfga: { newValue: [TOKEN, ACCOUNT] }'));
check('unlock opens bundled page for membership', unlock.includes("emit({ gfgm: { newValue: [TOKEN, LOCAL_PAGE] } })"));
check('unlock uses bundled page url', unlock.includes("chrome.runtime.getURL('assets/local.html')"));

// ---------------------------------------------------------------------------
// anti-debug self-checks must stay removed (ReDoS freeze)
// ---------------------------------------------------------------------------
for (const [src, name, label] of [[upo, 'u', 'popup'], [rgn, 'y', 'worker'], [tne, 'X', 'content']]) {
  check('no anti-debug ' + name + '() in ' + label, !new RegExp('^\\s*' + name + '\\(\\);', 'm').test(src));
}

// ---------------------------------------------------------------------------
// original arrow drawing invariants survive the rebuild
// ---------------------------------------------------------------------------
check('arrow canvas z-index 9998', tne.includes('Of.style.zIndex = 9998'));
check('arrow shaft width o/7.5625', tne.includes('er.lineWidth = o / 2.75 / 2.75'));
check('arrow open-V head angle', tne.includes('Math.PI / 5'));
check('arrow HUNT color', tne.includes("Ow.strokeStyle = 'rgb(128,0,0)'"));
check('arrow shadow filter', tne.includes('drop-shadow(0px\\x200px\\x201px\\x20black)'));

// ---------------------------------------------------------------------------
// popup wiring + deobf deliverables
// ---------------------------------------------------------------------------
const html = text('assets/edn.html');
const unlockAt = html.indexOf('./unlock.js');
const upoAt = html.indexOf('./upo.js');
check('unlock.js loaded before upo.js', unlockAt >= 0 && upoAt > unlockAt);
check('unlock.js exists', exists('assets/unlock.js'));

for (const f of ['upo.deob.js', 'tne.deob.js', 'rgn.deob.js', 'deobfuscate2.cjs', 'build-runtime.cjs', 'verify.cjs', 'preview/index.html', 'preview/serve.cjs']) {
  check('deobf/' + f, exists('deobf/' + f));
}
check('root README.md', exists('README.md'));
check('single README (no deobf/README.md)', !exists('deobf/README.md'));
check('arrow spec merged into README', !exists('deobf/ARROWS.md'));

// ---------------------------------------------------------------------------
// syntax (parse only)
// ---------------------------------------------------------------------------
for (const js of ['assets/upo.js', 'assets/tne.js', 'assets/rgn.js', 'assets/unlock.js']) {
  try {
    new Function(text(js));
    check('syntax ' + js, true);
  } catch (e) {
    check('syntax ' + js, false, e.message);
  }
}

// ---------------------------------------------------------------------------
// sizes
// ---------------------------------------------------------------------------
console.log('\nSizes:');
for (const p of ['assets/upo.js', 'assets/tne.js', 'assets/rgn.js', 'assets/unlock.js', 'assets/local.html', 'assets/font.ttf']) {
  console.log('  ' + p.padEnd(24) + read(p).length.toLocaleString() + ' bytes');
}
console.log(bad === 0 ? '\nALL CHECKS PASSED' : '\n' + bad + ' CHECK(S) FAILED');
process.exit(bad === 0 ? 0 : 1);
