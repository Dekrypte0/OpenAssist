# Chess Assist v28.5 — Deobfuscated, Zero-Server Build

A complete deobfuscation of **Chess Assist 28.5**, rebuilt so every feature runs
locally: no account, no login, no payment, no local bridge, no socket, no
network permission of any kind. The deobfuscated sources are the runtime —
`assets/` is generated from `deobf/*.deob.js` by a reproducible build script.

The popup keeps its original font, icons, layout and colours. Arrows are drawn
by the original canvas code, with the original geometry, on lichess,
chess.com, chessarena and immortal.game.

```bash
node deobf/build-runtime.cjs
node deobf/verify.cjs        # ALL CHECKS PASSED
```

**Contents**

- [What this build does](#what-this-build-does)
- [Why the original looked broken](#why-the-original-looked-broken)
- [The obfuscator was cheap](#the-obfuscator-was-cheap)
- [The deobfuscator](#the-deobfuscator)
- [Unlocking](#unlocking)
- [Zero servers](#zero-servers)
- [Site fixes](#site-fixes)
- [HUMAN mode v2](#human-mode-v2)
- [FUSION](#fusion)
- [Arrow specification](#arrow-specification)
- [Repository map](#repository-map)
- [Build and verify](#build-and-verify)
- [Popup preview](#popup-preview)
- [Install](#install)
- [Verified live](#verified-live)
- [Notes](#notes)

---

## What this build does

| | |
|---|---|
| **Premium** | Unlocked at startup; no downgrade path exists |
| **STYLE** | Unlocked locally (`rc = 'F'`); no server event required |
| **HUMAN** | MultiPV candidate pool + level-weighted softmax + blunder chance |
| **FUSION** | Reads the opponent's rating and mirrors that level |
| **Modes** | HUNT, HUMAN, NEURAL, STYLE, FUSION, THREAT |
| **Sites** | lichess.org, chess.com, chessarena.com, immortal.game |
| **Network** | None. No `host_permissions`, no socket, no telemetry |

Platform codes used throughout the source:

| Code | Site |
|---|---|
| `periwinkle` | lichess.org |
| `marooner` | chess.com |
| `beached` | immortal.game |
| `frolic` | chessarena.com |

---

## Why the original looked broken

### 1. The assets were UTF-16 copies

The repository's `manifest.json`, `ain.css`, `edn.html`, PNGs, licence files and
`font.ttf` were not the original binaries. Every byte had been widened into a
UTF-16 code unit:

- `font.ttf` began with a `FF FE` BOM, so the popup's `lgaf` font never loaded
  and every label fell back to a system font.
- PNGs were roughly double size, so toolbar and popup icons looked wrong.
- `manifest.json` was 2,442 bytes instead of 1,218.

The pristine v28.5 folder was used to restore the binaries. The build checks
the TTF header and every PNG signature.

### 2. The premium wall depended on a dead server

The popup and content script never talk directly; they communicate through
`chrome.storage.local`:

| Key | Value | Meaning |
|---|---|---|
| `gfgr` | `[token, true/false]` | logged in |
| `dfgd` | `[token, true/false]` | premium |
| `gfga` | `[token, "name,joinedAt,premium"]` | account panel |
| `qowa` | `[token, true]` | popup asks for the account |
| `qowm` | `[token, true]` | popup asks where to manage membership |
| `gfgm` | `[token, url]` | membership answer |
| `qowf` | `[token, false]` | guest token |

The original auth server lived at `wss://162.248.93.34:45494`. When it stopped
answering, three things happened in order:

1. `disconnect` / `connect_error` made the content script write
   `gfgr = [token, false]`, which dropped the popup back to its login screen
   (`eN(0)`).
2. `dfgd` stayed false, so the popup greyed out every control with
   `grayscale(100%) brightness(0.5)` (`eP(0)`) and routed clicks to the
   premium page.
3. The account panel stayed empty because no `gfga` record ever arrived.

That is why the extension looked broken even though the engine and the drawing
code were intact.

---

## The obfuscator was cheap

The bundle was never encrypted — it was dressed up to look encrypted. There is
no string array behind a decoder, no `eval`, no `Function()` constructor, no
base64 that resolves at runtime. The original uses:

- **Hex arithmetic as constants** — `0x4a1 + 0x13f8 + -0x1897 + 0.75` is `2.75`
- **Bracket property access** — `er['beginPath']` instead of `er.beginPath`
- **Boolean games** — `!![]` for `true`, `![]` for `false`
- **Keep-busy wrappers** — functions whose only purpose is to hide the call graph

Deobfuscation here means constant folding and pretty-printing. There was no key
to find.

---

## The deobfuscator

`deobf/deobfuscate2.cjs` parses each bundle with `@babel/parser`, walks the AST
with a hand-written post-order walker, folds literals and operators, normalises
dot access, and regenerates formatted code.

Design rules:

- **Fold, never execute.** `constOf()` resolves literals and arithmetic only. A
  function call is never evaluated, so the output behaves exactly like the input.
- **No `@babel/traverse`.** It exhausted 8 GB of RAM on the 1 MB popup, so the
  walker recurses over `VISITOR_KEYS` itself, bottom-up.
- **No renaming.** `rM`, `rc`, `Oj`, `Of` stay intact so the output remains
  diffable against the original.

| File | Input | Output | Constants folded | Dot accesses |
|---|---|---|---|---|
| popup | 1,035,048 B | 1,018,436 B | 5,902 | 5,934 |
| content | 5,005,595 B | 9,618,965 B pretty-printed → **9,542,985 B** after the socket client removal | 17,670 | 27,667 |
| worker | 2,182 B | 2,916 B | 32 | 68 |

### Reproducing the deobfuscation

```bash
cd deobf
npm install @babel/parser @babel/generator @babel/types

node --max-old-space-size=8192 deobfuscate2.cjs "<pristine>/assets/upo.js" upo.deob.js
node --max-old-space-size=8192 deobfuscate2.cjs "<pristine>/assets/tne.js" tne.deob.js
node --max-old-space-size=4096 deobfuscate2.cjs "<pristine>/assets/rgn.js" rgn.deob.js
```

`<pristine>` is the original, untouched `ChessAssist-v28.5` folder. `assets/`
is build output and is not a valid deobfuscator input.

Helper scripts:

```bash
node peek.cjs upo.deob.js "'dfgd'" 300 700 5    # context around a literal
node scan.cjs tne.deob.js 300 700 "rM == true"  # multiple-token scan
node peek16.cjs "<pristine>/assets/upo.js" 200 500 "dfgd"  # search a UTF-16 file
node grab.cjs tne.deob.js "var Of = document.createElement('canvas')" 15000 out.txt
```

### The booby trap

Each file opened with a one-shot self-defending regex call (`u();`, `y();`,
`X();`). The pattern was `(((.+)+)+)+$` — catastrophic backtracking. Harmless
while minified on one line, fatal once pretty-printed: the tab froze on load.
The one-shot calls were removed, and the build refuses to run if they return.

---

## Unlocking

Two locals decided everything:

```js
rc = false,   // STYLE verified?
rM = false,   // premium?
```

### STYLE

The gate is:

```js
if (r6 == 'STYK' && rc == 'F') { ... }
```

`rc` only ever became `'F'` through this function:

```js
changeInterval = function (OM) {
  OM[0] == 'W' && OM[1] == 'F' && OM[2] == 'a' && (rc = 'F');
```

The auth server's `bjiwrji` event (channel `cilo`) delivered a string beginning
`WFa…`, and the client trusted the first three characters. With the server dead
the handler never fired, so STYLE ran its search, drew nothing, and looked
broken.

### The build changes exactly two lines

```js
// deobf/build-runtime.cjs
tne = replaceOnce(tne, /^ {4}rM = false,$/m, '    rM = true,', 'premium default');
tne = replaceOnce(tne, /^ {4}rc = false,$/m, "    rc = 'F',", 'style unlock');
```

`verify.cjs` proves the shipped `assets/tne.js` is byte-identical to
`deobf/tne.deob.js` apart from those two tokens.

### The popup shim

`assets/unlock.js` wraps `chrome.storage.local` and answers every server request
locally:

- `get` always returns `gfgr` / `dfgd` as `[local, true]`
- `onChanged` swallows downgrades, and a repair listener rewrites false values
  immediately
- `set({ qowa })` emits a synthetic `gfga` record so the profile panel fills
- `set({ qowm })` emits `gfgm` pointing at the bundled `assets/local.html`

No DOM edits, no CSS overrides, no canvas meddling — which is why the original
appearance survives untouched.

---

## Zero servers

An intermediate version replaced the dead remote with a local Socket.IO server
on `127.0.0.1:45494`, because Chrome's Local Network Access policy blocks
page-origin loopback connections while allowing extension-origin ones. That is
gone too. The final build opens no sockets at all.

Removed:

- `server/` (`index.cjs`, `package.json`, `package-lock.json`, `start.cmd`)
- `deobf/license.deob.js`
- `deobf/vendor/socket.io-client-4.7.2.min.js`
- `assets/socket.io.min.js`
- The ~76 KB Socket.IO 4.7.2 client embedded *inside* the content script
  (1,973 lines)
- `host_permissions` from `manifest.json`

`scarabsv()` is now an inert stub:

```js
rR = { connected: false, emit: function () {} };
```

All eight popup `window.open` calls (logo, premium, discord, membership) point
at the bundled `assets/local.html` page.

### Session bootstrap

The auth server also delivered session flags and board selectors. Without them
`postbox()` refuses to search (`rz == 3`) and `driveBoat()` refuses to draw
(`rz == 3 && r4 == false`), even when Stockfish answers.

`localSession()` supplies the missing state directly:

```js
O4 = true; Oz = true; Od = true; OR = true; rM = true; rF = false;
faceto(false);   // rz = 3
paput(I);        // platform mode
```

`localSelectors()` builds the `Oc` selector map from the live DOM:

- **Lichess** — the parent tag of the active move element (`app`, `qzm`,
  `z7yx`…), the active class `a1t`, board container `.main-board .cg-wrap`.
  Lichess randomises its tag names on every deploy, so nothing is hard-coded.
- **Chess.com** — board container `#board-layout-chessboard`, falling back to
  `#board-single`, `#board-play-computer`, `.board`. The arrow canvas is placed
  on the real `WC-CHESS-BOARD` element's rectangle.

`rampart()` calls `localSession()` once per URL change; `bocheok()` refreshes
the selectors.

---

## Site fixes

The original v28.5 chess.com board selector was missing a closing parenthesis:

```js
// before — SyntaxError, the whole chess.com branch aborted
'[id*="board"]:not(div,button,style,a,script,link'
// after
'[id*="board"]:not(div,button,style,a,script,link)'
```

`querySelectorAll` threw on every page load, so chess.com setup never ran.

A second guard covers the `.fbt` access inside `moveChangeLichorice()`, which
could read `undefined` when fewer than two elements were present:

```js
Om.length >= 2 && ...
```

---

## HUMAN mode v2

The original HUMAN mode lowered Stockfish's `Skill Level` and called it a
person. It stayed too clean and too consistent. The rewrite runs a real MultiPV
search and picks from the candidate pool:

1. `info … multipv … pv …` lines are collected into `Hcand`, `Hscore`, `Hmate`
2. On `bestmove`, a candidate is chosen with a level-weighted softmax
3. Each level has a blunder probability; a blunder takes the worst candidate
4. The chosen candidate's score feeds the original `A` / `r5` variables, so the
   evaluation bar and arrow are still drawn by the original code

| Level | Depth | MultiPV | Temperature | Blunder |
|---|---|---|---|---|
| 1 | 5 | 5 | 140 | 22% |
| 2 | 6 | 5 | 110 | 16% |
| 3 | 7 | 4 | 85 | 11% |
| 4 | 8 | 4 | 65 | 7% |
| 5 | 9 | 4 | 48 | 4.5% |
| 6 | 10 | 4 | 34 | 2.5% |
| 7 | 11 | 4 | 22 | 1.2% |
| 8 | 12 | 4 | 12 | 0.4% |

Parameters posted to the engine, in order: Contempt, MultiPV, Skill Level,
Maximum Error, Probability. The third argument to `postbox()` is search depth.

Same position, different game — no mechanical repetition.

---

## FUSION

`HBRY` reads the **opponent's** rating from the site DOM and deliberately tunes
the engine to that level instead of playing its best. It is a mimic.

| Opponent ELO | Contempt | Skill | Max Error | Depth |
|---|---|---|---|---|
| ≤ 800 | +96 | 1 | 900 cp | 1 |
| ≤ 1200 | +64 | 3 | 750 cp | 2 |
| ≤ 1600 | +32 | 5 | 600 cp | 4 |
| ≤ 2000 | -16 | 7 | 450 cp | 6 |
| ≤ 2400 | -48 | 9 | 300 cp | 7 |
| ≤ 2800 | -80 | 11 | 150 cp | 9 |
| > 2800 | -96 | 12 | 75 cp | 10 |

The full bracket list in the source has twelve steps (≤800, ≤1000, ≤1200, …
≤2800, >2800). The table groups neighbouring brackets that share behaviour.

Rating sources:

| Code | Site | Selector |
|---|---|---|
| `periwinkle` | lichess.org | first `<rating>` tag |
| `marooner` | chess.com | first `.user-tagline-rating` |
| `beached` | immortal.game | `.text-xs.leading-none` → child 1 |
| `frolic` | chessarena.com | `GameLayoutOpponentInfo` block |

If no rating can be read, FUSION falls back to the DYNAMIC preset: Contempt 0,
Skill 15, Max Error 100 cp, depth 8. That is why a page with unreadable markup
suddenly feels much stronger than the opponent deserves.

Known defect: the `frolic` (chessarena) branch takes a single element and then
checks `.length` on it, which is never ≥ 1, so it always falls through to
DYNAMIC. The other three branches read correctly.

Arrows in FUSION are yellow `rgb(255, 255, 0)`.

---

## Arrow specification

Arrows are not SVG. They are drawn on a **fixed canvas** layered over the board.

### Canvas layer

| Property | Value |
|---|---|
| Position | `position: fixed`, board `getBoundingClientRect()` `top`/`left` |
| Z-index | `9998` |
| Bitmap size | `width = height = o * 8` (`o` = square size) |
| Pointer | `pointer-events: none` |
| Filter | `drop-shadow(0px 0px 1px black) hue-rotate(OK * 45deg)` |
| Opacity | `Oi / 100` (setting), `0` when hidden |
| Line cap | `butt` |

Board rectangle per platform:

- `periwinkle` / `marooner` → `getElementsByTagName(t)[0]`
- `beached` → `div.relative.h-full.w-full.touch-none.select-none`
- `frolic` → `cg-board`

On lichess `t = 'cg-board'`. On chess.com `t = rN = 'WC-CHESS-BOARD'`, and the
canvas is placed on the real board element's rectangle. The shadow host is
`#board-layout-chessboard` (`attachShadow` + `<slot>`), so the existing board
DOM stays intact. `position: fixed` plus `z-index: 9998` keeps the canvas above
every board layer.

### Shaft and head

```js
cvas_aow = function (er, eO, ee, eB, eD) {
  var ey = eB - eO,
      eu = eD - ee,
      eF = Math.atan2(eu, ey);

  er.lineWidth = o / 2.75 / 2.75;          // o / 7.5625  ≈ 0.1322 * o
  er.beginPath();
  er.moveTo(eO, ee);
  er.lineTo(eB, eD);
  er.stroke();

  er.beginPath();
  er.moveTo(eB - o / 2.75 * Math.cos(eF - Math.PI / 5),
            eD - o / 2.75 * Math.sin(eF - Math.PI / 5));
  er.lineTo(eB, eD);
  er.lineTo(eB - o / 2.75 * Math.cos(eF + Math.PI / 5),
            eD - o / 2.75 * Math.sin(eF + Math.PI / 5));
  er.stroke();
};
```

- Shaft thickness: `o / 7.5625` (≈ 13.2% of a square)
- Head: **open V**, two separate strokes, no fill, no triangle
- Wing length: `o / 2.75` (≈ 36.4% of a square)
- Wing angle: **±π/5 = ±36°** from the shaft (72° between wings)
- Colour comes from `strokeStyle`; `fill` is never used

### Start square

```js
var Om = o / 2.75 / 6;                     // o / 16.5
cvas_ind = function (er, eO, ee) {
  er.lineWidth = Om;
  er.beginPath();
  er.roundRect(eO + Om / 2, ee + Om / 2, o - Om, o - Om, 25);
  er.stroke();
};
```

Rounded square, corner radius `25`, stroke width `o / 16.5`. Drawn only when
the start square is highlighted.

### Captured-piece markers

Unrounded `rect` at the same `Om` thickness:

- Blue `rgb(0, 0, 200)`
- Red `rgb(200, 0, 0)`

Premium-only (`rM`) and behind the related setting.

### Palette

| Mode | Colour |
|---|---|
| Default / ENGINE (HUNT) | `rgb(128, 0, 0)` |
| NEURAL (NURL) | `rgb(204, 204, 0)` |
| FUSION (HBRY) | `rgb(255, 255, 0)` |
| Thinking engine | `rgb(72, 61, 139)` + pulse |
| Threat second arrow (`r2 == 1`) | `rgb(204, 85, 0)` |

HUMAN (HUMN) colour choices:

| # | Colour | # | Colour |
|---|---|---|---|
| 1 | `rgb(160, 82, 45)` | 5 | `rgb(255, 128, 0)` |
| 2 | `rgb(188, 143, 143)` | 6 | `rgb(221, 160, 221)` |
| 3 | `rgb(0, 139, 139)` | 7 | `rgb(45, 0, 80)` |
| 4 | `rgb(250, 128, 114)` | 8 | `rgb(60, 179, 113)` |

STYLE (STYK) colours:

| # | Colour |
|---|---|
| 1 | `rgb(130, 180, 255)` |
| 2 | `rgb(30, 144, 255)` |
| 3 | `rgb(34, 139, 34)` |
| 4 | `rgb(178, 34, 34)` |
| 5 | `rgb(200, 0, 100)` |

The premium "random colour" option generates HSL, for example the full spectrum
`hsl(Math.random() * 360, 100%, 45%)`; some variants constrain hue to 15–135°
and lightness to 25–55%.

### Opacity and pulse

- Normal: `canvas.style.opacity = Oi / 100`
- While the engine thinks (`N == true`): colour becomes `rgb(72, 61, 139)` and
  the opacity multiplier cycles **0.35 → 0.75 → 1.15**, then repeats. This is
  the original breathing arrow.
- Multiple lines share one canvas; each arrow keeps its own `strokeStyle` and
  `lineWidth`.

### Things that break the look

- The head is two `lineTo` strokes, not a filled triangle or SVG marker
- `lineCap` must stay `butt`; `round` and `square` are not original
- `hue-rotate` affects the arrow and its shadow; changing tint changes colour
- The shadow is 1px black; larger shadows are visibly wrong

---

## Repository map

| Path | Description |
|---|---|
| `manifest.json` | MV3 manifest — `storage` + `debugger` only |
| `assets/upo.js` | Runtime popup, byte-identical to `deobf/upo.deob.js` |
| `assets/tne.js` | Runtime content script = deobf + 2 unlock tokens |
| `assets/rgn.js` | Runtime worker, byte-identical to `deobf/rgn.deob.js` |
| `assets/unlock.js` | Local premium/login/account shim |
| `assets/local.html` | Bundled offline info page for popup links |
| `assets/edn.html`, `ain.css`, `font.ttf`, PNGs | Original popup shell and assets |
| `deobf/upo.deob.js` | Deobfuscated popup source |
| `deobf/tne.deob.js` | Deobfuscated content script source (9.5 MB) |
| `deobf/rgn.deob.js` | Deobfuscated worker source |
| `deobf/deobfuscate2.cjs` | AST deobfuscator (literal folding only) |
| `deobf/build-runtime.cjs` | Reproducible runtime build with guards |
| `deobf/verify.cjs` | Invariant verification |
| `deobf/preview/` | Popup preview without loading the extension |
| `deobf/peek.cjs`, `scan.cjs`, `peek16.cjs`, `grab.cjs` | Source exploration helpers |

---

## Build and verify

```bash
node deobf/build-runtime.cjs   # assets/upo.js, assets/tne.js, assets/rgn.js
node deobf/verify.cjs          # all invariants
```

Expected final line: `ALL CHECKS PASSED`.

Build order:

1. `assets/upo.js` ← `deobf/upo.deob.js` (byte-identical)
2. `assets/tne.js` ← `deobf/tne.deob.js` + 2 unlock tokens
3. `assets/rgn.js` ← `deobf/rgn.deob.js` (byte-identical)

`verify.cjs` checks, among others:

- manifest v28.5, popup/content/worker entries
- permissions exactly `storage` + `debugger`, no `host_permissions`
- font TTF header and PNG signatures
- runtime = deobf + exactly 2 unlock tokens
- no `127.0.0.1`, `45494`, `ws://`, `wss://`, `socket.io` or remote auth IP in
  any shipped file
- `server/`, `license.deob.js`, `vendor/`, `socket.io.min.js` absent
- popup links resolve to `assets/local.html` (8 call sites)
- HUMAN candidate collector, level curve, MultiPV search, cache reset
- STYLE gate and both unlock tokens present; original defaults kept in deobf
- anti-debug calls absent
- chess.com selector fix and `.fbt` underflow guard
- arrow invariants (`z-index 9998`, shaft/head formulas, HUNT colour)
- syntax of every shipped JS file

---

## Popup preview

The popup can be previewed without loading the extension:

```bash
node deobf/preview/serve.cjs
```

Open <http://127.0.0.1:8765/deobf/preview/index.html>.

`index.html` stubs `chrome.storage` and loads the real `assets/unlock.js` and
`assets/upo.js`, so the original font, icons and colours render exactly as they
do in the browser. The preview server is a development tool and is not part of
the extension; the packaged extension never opens a socket.

---

## Install

1. Open `chrome://extensions`
2. Enable **Developer mode**
3. **Load unpacked** → select this repository folder
4. If a previous copy exists, reload it (or remove and re-add to clear the
   font/icon cache). Keep Developer mode on; `chrome.runtime.reload()` can
   otherwise disable the extension.
5. Open the popup — no login wall, all controls live and coloured
6. Open lichess or chess.com and play

Nothing to start, nothing to sign into, nothing to download.

---

## Verified live

Headless Brave, extension loaded unpacked over CDP.

| Test | Result |
|---|---|
| lichess `/tv`, HUNT | `d1d4`, `+9.53`, `state_function: YES`, arrow `#800000` |
| chess.com computer, HUNT | `e2e4`, `+1.03`, `state_function: YES`, arrow `#800000` |
| lichess `/tv`, STYLE 3 | 4 strokes `#228b22`, width 10.18, z-index 9998 |
| lichess `/tv`, HUMAN 1 | `d5e3`, `+4.42`, sienna `#a0522d` |
| lichess `/tv`, HUMAN 8 | `h7g7`, `+5.88`, sea green `#3cb371` |
| Popup offline | no login wall; `Player / 3 days ago / Premium / MANAGE MEMBERSHIP` |
| MANAGE MEMBERSHIP | opens `chrome-extension://…/assets/local.html` |

Canvas measurements:

- lichess 616×616, `lineWidth 10.18` (77 / 7.5625), `strokeStyle #800000`
- chess.com 672×672, `lineWidth 11.107` (84 / 7.5625), `strokeStyle #800000`

No `Runtime.exceptionThrown` on either site.

---

## Notes

- The `deobf/*.deob.js` files are the source of truth. `assets/` is generated;
  editing it by hand is overwritten on the next build.
- `localSession()` only supplies the session flags the auth server used to send.
  Game reading, move detection, engine analysis and drawing are the original
  deobfuscated code.
- Premium is gated by `rM`, STYLE by `rc`. Both are fixed in the build and
  `verify.cjs` guarantees nothing else differs.
- The preview server on `127.0.0.1:8765` exists only for viewing the popup
  outside the extension; it is not loaded by `manifest.json`.
- Upstream: Chess Assist 28.5, © ENDGAME SOFTWARE, LLC. This repository is a
  local preservation and analysis build.
