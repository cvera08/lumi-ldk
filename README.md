# Lumi LDK 🤖💜

A first coding game for a six-year-old: help **Lumi**, a little robot, find her
way. You plan the whole path with arrow blocks first, and only then press
**Go!** and watch Lumi run it.

Same family as [`magic-math-kids`](https://github.com/cvera08/magic-math-kids),
[`memory-ldk`](https://github.com/cvera08/memory-ldk) and
[`english-ldk`](https://github.com/cvera08/english-ldk): no install, no build
step, no accounts, no ads, no tracking. Open the page and play.

It was made as an end-of-year present: more game than worksheet this time,
with the learning tucked inside.

## What she plays

Six worlds, six levels each. Every world adds one idea.

| World | Idea | What it trains |
| --- | --- | --- |
| 🌸 The Garden | arrow blocks: up, down, left, right | planning before acting, left/right |
| 🍓 The Farm | get every strawberry, then the basket | holding a goal with several parts in mind |
| ☁️ The Sky | a block can repeat: → ×5 | counting, and the first real programming idea (loops) |
| 💎 The Gem Cave | gems have numbers; the gift opens with *exactly* 7 | sums to 20, choosing between paths |
| 🐱 The Pet Park | "Go to the rabbit!" — read or listen, then go | English listening and reading |
| 🧠 Memory Forest | look, remember, the bushes hide everything, then program | working memory (the memory-ldk idea, on a map) |

### All in English, on purpose

Every word in the game is English: the menus, Lumi's lines, the arrows
(*up / down / left / right*), the numbers (*×3* is read out as "three"), the
colors in the wardrobe, and the animals, fruits and colors she looks for.
The vocabulary comes from her first-grade word bank in `english-ldk`, so the
summer becomes review without feeling like it. 🔊 reads every goal aloud
(browser speech, no audio files), so she does not need to read fluently yet.

Grown-ups get one Spanish note on the home screen (*Para grandes*).

## Built around attention, not against it

Same brief as memory-ldk: **maximum engagement, minimum distraction.**

- **Plan, then run.** Nothing moves while she builds the program. Concentration is
  the mechanic itself: picture the path, count the squares, then press Go.
- **Mistakes are information.** When Lumi bumps into a tree she stops, makes an
  "oops" face, and the guilty block shakes. The program stays, so she fixes one
  block instead of starting over. That is debugging.
- **Stars reward thinking, not speed.** ⭐ you did it · ⭐ you did it in one or two
  tries (you planned) · ⭐ your program is as short as ours. No timer, no lives,
  no countdown, no losing.
- **Help that still teaches.** 💡 shows the path as numbered dots; she still has
  to turn dots into arrows and count them.
- **A natural stopping point.** Each world ends with a reward for Lumi
  (a bow, a flower, a scarf, a backpack, sunglasses, a crown — they stack, so she can wear them all at once, and
  each comes in several colors she picks in *Dress up*, all English color words) and a gentle
  "Time for a little rest? 🔋". Rewards are cosmetic only.
- **A diploma at the end** — *Super Programmer 2026*, with her name (long names
  shrink to fit) and the day she finished. A home-screen web app on iPhone
  cannot print, so the diploma is drawn on a canvas and handed to the share
  sheet as a PDF or a picture (Save to Files, AirDrop, a printer app). The
  one-page PDF is written by hand in `js/diploma.js`: no library, works offline.

## Running it locally

```bash
git clone https://github.com/cvera08/lumi-ldk.git
cd lumi-ldk
python3 -m http.server 8000
```

Open `http://localhost:8000`. Add `?all` to the URL to unlock every world
(for grown-ups testing): `http://localhost:8000/?all`.

On a laptop the keyboard works too: arrow keys add blocks, Enter runs,
Backspace undoes.

## Project structure

```
index.html        the screens: home / world / play / dress up / diploma
styles.css        design tokens, layout, animations, print style for the diploma

js/content.js     worlds, levels, words, colors, accessories  ← edit this to add levels
js/engine.js      the rules: parse a map, run a program, stars, a solver. No DOM.
js/robot.js       Lumi, as hand-written SVG (moods are CSS classes)
js/audio.js       speechSynthesis + WebAudio blips, no files
js/storage.js     localStorage wrapper (stars and settings, on the device only)
js/confetti.js    emoji confetti and sparkles
js/diploma.js     the diploma as a PDF or picture for the share sheet
js/offline.js     saves the game on the device, through sw.js
js/ui.js          the only file that touches the DOM
js/main.js        entry point
sw.js             the offline copy: one complete cache per build

tests/check.js    node tests/check.js
```

### Adding a level

Levels are drawn with letters in `js/content.js`:

```js
{ rows: ['S.s.H'], solution: 'RRRR', max: 6 }
```

`S` start, `H` goal, `T` tree, `R` rock, `~` water, `s` strawberry, `1`–`9`
gems, and `x y z w` words defined in `items`. `solution` is one winning set of
moves and `max` is how many blocks fit. The tests play every solution through
the engine and run a breadth-first solver on every map, so a level that cannot
be won, or that does not fit its block limit, fails before it ships. In the
Sky, the test also checks that the limit is too small *without* repeats —
that is the lesson of that world.

## Tests

```bash
node tests/check.js
```

No runner, nothing to install. It checks every map, every solution, the rules
(bumps, wrong sums, missing strawberries, word order, a gem counted only once),
the stars, and the wiring between `index.html` and `ui.js` (files exist, load
order, every element id the code uses, the `?v=` cache stamp matches `BUILD`).

## Releasing

Like english-ldk: bump `BUILD` in `js/content.js` and every `?v=` in
`index.html` to the same number (the tests fail if they disagree), run the
tests, play it once in a real phone browser, push.

**Updates reach the phone by themselves.** A home-screen app has no reload
button, so every time the game opens (or comes back to the front) it fetches
`index.html` with `no-store`, reads the build number from the `?v=` stamp, and
if it is newer it reloads into it — never in the middle of a level, and at most
once per build per session, so a stale CDN can never cause a reload loop.
*Para grandes → Buscar actualización* does the same on demand. Progress lives
in `localStorage` under the same keys in every build, so updates never touch it.

**It plays without internet.** The first visit saves the whole game through
`sw.js`; from then on it always opens from that copy. *Para grandes* says when
it is ready. A new build is downloaded completely before it takes over, so a
weak signal can never leave half an update. On iPhone, open it once from the
home-screen icon while online. The worker is off on `localhost` so edits show up
right away; use `http://127.0.0.1:8000` to try it.

## Privacy

Stars and settings live in the browser's `localStorage`. No account, no server,
no analytics. Nothing leaves the device.

## License

MIT — see [LICENSE](LICENSE).

---

Made with 💜 by LDK — the three of us.
