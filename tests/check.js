/* Lumi LDK - sanity checks. Run with: node tests/check.js
   No test runner, nothing to install. */
'use strict';

var fs = require('fs');
var path = require('path');
var vm = require('vm');

var ROOT = path.join(__dirname, '..');
var failures = 0, passed = 0;

function check(name, cond, detail) {
  if (cond) { passed++; return; }
  failures++;
  console.log('✗ ' + name + (detail ? '  — ' + detail : ''));
}

/* Load the browser scripts into a fake window. */
var sandbox = { console: console };
sandbox.window = sandbox;
vm.createContext(sandbox);
['js/content.js', 'js/engine.js', 'js/robot.js', 'js/diploma.js'].forEach(function (f) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), sandbox, { filename: f });
});
var LUMI = sandbox.LUMI;
var E = LUMI.engine;

/* ---------------- the levels ---------------- */

var ids = {};
LUMI.WORLDS.forEach(function (world) {
  check(world.id + ' has 6 levels', world.levels.length === 6);
  world.levels.forEach(function (level) {
    var tag = level.id;
    check(tag + ' id unique', !ids[tag]); ids[tag] = true;

    var w = level.rows[0].length;
    check(tag + ' rows are rectangular', level.rows.every(function (r) { return r.length === w; }));
    check(tag + ' fits a phone (max 8 wide)', w <= 8);
    check(tag + ' only known tiles', level.rows.join('').split('').every(function (ch) {
      return /[.SHTR~s1-9]/.test(ch) || (level.items && level.items[ch]);
    }), level.rows.join('|'));

    var text = level.rows.join('');
    check(tag + ' exactly one start', text.split('S').length === 2);

    if (level.find) {
      check(tag + ' has no goal tile (find level)', text.indexOf('H') < 0);
      level.find.forEach(function (word) {
        check(tag + ' find word "' + word + '" is in the word bank', !!LUMI.WORDS[word]);
        var letters = Object.keys(level.items).filter(function (k) { return level.items[k] === word; });
        check(tag + ' find word "' + word + '" is on the map', letters.some(function (k) { return text.indexOf(k) >= 0; }));
      });
      Object.keys(level.items).forEach(function (k) {
        check(tag + ' item ' + k + ' is a known word', !!LUMI.WORDS[level.items[k]]);
      });
    } else {
      check(tag + ' exactly one goal tile', text.split('H').length === 2);
    }
    if (world.id === 'cave') check(tag + ' cave level has a target', typeof level.target === 'number' && level.target <= 20);
    if (world.hide) check(tag + ' memory level hides words', !!level.find);

    /* The level's own solution must win, inside its block limit. */
    var program = E.programFromMoves(level.solution, world.repeat);
    var res = E.run(level, program);
    check(tag + ' solution wins', res.ok, res.reason);
    check(tag + ' solution fits the block limit', program.length <= level.max, program.length + ' > ' + level.max);
    check(tag + ' the solution uses every move', res.steps.length === level.solution.length,
      res.steps.length + ' of ' + level.solution.length);
    check(tag + ' par matches the solution', E.par(level, world) === program.length);
    if (!world.repeat) check(tag + ' no repeat blocks before the sky', program.every(function (b) { return b.n === 1; }));

    /* The search agrees the level is winnable, and never beats us by a lot. */
    var best = E.solve(level);
    check(tag + ' solver finds a way', best !== null);
    if (best) check(tag + ' solver path is not longer than ours', best.length <= level.solution.length);

    /* In the sky, the block limit is the lesson: it must be too small without repeats. */
    if (world.id === 'sky') check(tag + ' needs repeats', best && best.length > level.max, best && best.length + ' moves');
  });
});

/* ---------------- the rules ---------------- */

var W = LUMI.WORLDS;
function P(moves, repeat) { return E.programFromMoves(moves, repeat); }

var r1 = E.run(W[0].levels[3], P('RRR'));
check('bumping a tree stops the run', !r1.ok && r1.reason === 'bump' && r1.bump.what === 'T', JSON.stringify(r1.bump));
check('bump points at the guilty block', r1.bump.block === 1);

var r2 = E.run(W[0].levels[0], P('LL'));
check('walking off the map is a bump', r2.reason === 'bump' && r2.bump.what === 'edge');

var r3 = E.run(W[0].levels[0], P('RR'));
check('stopping short says notHome', r3.reason === 'notHome');

check('empty program says empty', E.run(W[0].levels[0], []).reason === 'empty');

var r4 = E.run(W[1].levels[3], P('RRRR'));
check('reaching the basket without fruit says fruits', r4.reason === 'fruits' && r4.fruitsLeft === 2);

var r5 = E.run(W[3].levels[1], P('RRRR', true));
check('wrong gem sum says sum', r5.reason === 'sum' && r5.sum === 0);

var r6 = E.run(W[3].levels[2], P('RRRRRDDDD', true));
check('another path gives another sum', r6.reason === 'sum' && r6.sum === 5, r6.sum);

var cave4 = W[3].levels[1];
var both = E.run(cave4, P('DRRRRU', true));
check('there can be more than one right answer', both.ok);

var park5 = W[4].levels[4];
var wrongOrder = E.run(park5, [{ d: 'R', n: 5 }]);
check('visiting the second word first does not count', !wrongOrder.ok && wrongOrder.found === 0);

var gemTwice = E.run({ rows: ['S2H'], target: 4 }, [{ d: 'R', n: 1 }, { d: 'L', n: 1 }, { d: 'R', n: 2 }]);
check('a gem is only collected once', gemTwice.sum === 2 && !gemTwice.ok);

check('repeat blocks merge runs', JSON.stringify(P('RRRDD', true)) === '[{"d":"R","n":3},{"d":"D","n":2}]');
check('no repeats means one block per move', P('RRRDD', false).length === 5);
check('moves round-trip', E.movesFromProgram(P('UURRRL', true)) === 'UURRRL');

check('three stars: first try, short program', E.stars(W[0].levels[0], W[0], 1, 3) === 3);
check('two stars: many tries', E.stars(W[0].levels[0], W[0], 5, 3) === 2);
check('one star: many tries and a long program', E.stars(W[0].levels[0], W[0], 5, 6) === 1);

check('number words', LUMI.numberWord(7) === 'seven' && LUMI.numberWord(20) === 'twenty');
check('robot svg draws', /<svg/.test(LUMI.robotSVG('#fff')));
var places = LUMI.ACCESSORIES.filter(function (a) { return a.at; }).map(function (a) { return a.at; });
check('every accessory has its own place, so they stack', places.every(function (p, i) { return places.indexOf(p) === i; }) &&
  places.length === LUMI.ACCESSORIES.length - 1);
var both = LUMI.robotHTML('pink', ['bow', 'flower', 'nope'], '');
check('Lumi can wear two things at once', /at-head-left/.test(both) && /at-head-right/.test(both) && (both.match(/robot-acc/g) || []).length === 2);
check('robotHTML still takes a single id', /at-top/.test(LUMI.robotHTML('pink', 'crown', '')));
check('the diploma picture knows where every accessory goes', LUMI.ACCESSORIES.every(function (a) {
  return !a.at || !!LUMI.ACC_PLACES[a.at];
}));
var css = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');
Object.keys(LUMI.ACC_PLACES).forEach(function (at) {
  check('styles.css places .at-' + at, css.indexOf('.at-' + at) >= 0);
});
check('a standalone Lumi carries its own mood', /xmlns=/.test(LUMI.robotSVG('#fff', 'happy')) &&
  /eyes-open,\.eyes-oops\{display:none\}/.test(LUMI.robotSVG('#fff', 'happy')));

/* ---------------- accessory colors ---------------- */

function near(a, b) { return a.every(function (v, i) { return Math.abs(v - b[i]) < 1e-3; }); }
check('no tint is the identity', near(LUMI.tint.matrix(null), [1, 0, 0, 0, 1, 0, 0, 0, 1]));
check('hue 360 is the identity', near(LUMI.tint.matrix({ hue: 360 }), [1, 0, 0, 0, 1, 0, 0, 0, 1]));
check('grayscale makes gray', (function () {
  var px = LUMI.tint.pixels([255, 0, 0, 255], { gray: 1 });
  return Math.abs(px[0] - px[1]) < 1 && Math.abs(px[1] - px[2]) < 1 && px[3] === 255;
})());
check('hue-rotate keeps alpha and clamps', (function () {
  var px = LUMI.tint.pixels([255, 255, 255, 7], { hue: 120, bright: 2 });
  return px[3] === 7 && px.slice(0, 3).every(function (v) { return v >= 0 && v <= 255; });
})());
check('red turned 120° is mostly green', (function () {
  var px = LUMI.tint.pixels([255, 0, 0, 255], { hue: 120 });
  return px[1] > px[0] && px[1] > px[2];
})());
check('css filter string', LUMI.tint.css({ hue: 90, sat: 1.3, bright: 1.1 }) === 'hue-rotate(90deg) saturate(1.3) brightness(1.1)' &&
  LUMI.tint.css(null) === '');
LUMI.ACCESSORIES.forEach(function (a) {
  if (!a.emoji) return;
  check(a.id + ' comes in several looks', a.looks.length >= 2);
  check(a.id + ' first look is the original', !a.looks[0].spec && !a.looks[0].emoji);
  var ids = a.looks.map(function (l) { return l.id; });
  check(a.id + ' look ids are unique', ids.every(function (id, i) { return ids.indexOf(id) === i; }));
  a.looks.forEach(function (l) {
    check(a.id + ' ' + l.id + ' has an English word', typeof l.word === 'string' && /^[a-z ]+$/.test(l.word));
    if (l.spec && l.spec.hue) check(a.id + ' ' + l.id + ' hue is 0..359', l.spec.hue > 0 && l.spec.hue < 360);
  });
});
var bow = LUMI.ACCESSORIES.filter(function (a) { return a.id === 'bow'; })[0];
check('accLook falls back to the original', LUMI.accLook(bow, { bow: 'nope' }).id === 'pink' && LUMI.accLook(bow, null).id === 'pink');
check('accLook finds the picked one', LUMI.accLook(bow, { bow: 'blue' }).id === 'blue');
check('a tinted accessory carries its filter', /filter:hue-rotate/.test(LUMI.robotHTML('pink', ['bow'], '', { bow: 'blue' })));
var glasses = LUMI.ACCESSORIES.filter(function (a) { return a.id === 'glasses'; })[0];
check('a look can swap the emoji', /👓/.test(LUMI.robotHTML('pink', ['glasses'], '', { glasses: 'round' })));
check('the original look has no filter', !/filter:/.test(LUMI.robotHTML('pink', ['bow', 'crown'], '', {})));
check('glasses keep their place', glasses.at === 'face');

/* ---------------- the diploma PDF ---------------- */

var fakeJpeg = new Uint8Array([0xff, 0xd8, 1, 2, 3, 0xff, 0xd9]);
var pdf = LUMI.diploma.pdfFromJPEG(fakeJpeg, 1240, 1754);
var pdfText = Buffer.from(pdf).toString('latin1');
check('pdf starts with a header', pdfText.indexOf('%PDF-1.4') === 0);
check('pdf ends with %%EOF', /%%EOF\n$/.test(pdfText));
check('pdf embeds the jpeg bytes', pdfText.indexOf(Buffer.from(fakeJpeg).toString('latin1')) > 0);
var startxref = Number(pdfText.match(/startxref\n(\d+)/)[1]);
check('startxref points at the xref table', pdfText.substr(startxref, 4) === 'xref');
var xrefRows = pdfText.slice(startxref).split('\n').slice(3, 8);
xrefRows.forEach(function (row, i) {
  var at = Number(row.slice(0, 10));
  check('xref offset of object ' + (i + 1) + ' is right', pdfText.substr(at, (i + 1 + ' 0 obj').length) === (i + 1) + ' 0 obj', row);
});
check('pdf image length matches', pdfText.indexOf('/Length ' + fakeJpeg.length + ' ') > 0);
check('diploma file name uses the name', LUMI.diploma.fileName('Liz Sophia Vera', 'pdf') === 'Lumi-diploma-Liz-Sophia-Vera.pdf');
check('diploma file name without a name', LUMI.diploma.fileName('', 'png') === 'Lumi-diploma.png');
check('one accessory per world', W.every(function (w, i) {
  return LUMI.ACCESSORIES.some(function (a) { return a.world === i + 1; });
}));

/* ---------------- the page wiring ---------------- */

var html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
var ui = fs.readFileSync(path.join(ROOT, 'js/ui.js'), 'utf8');

var refs = [];
html.replace(/(?:src|href)="([^"#?]+)(\?v=([^"]+))?"/g, function (_, file, q, v) { refs.push({ file: file, v: v }); });
refs.forEach(function (ref) {
  if (/^https?:/.test(ref.file)) return;
  check('index.html file exists: ' + ref.file, fs.existsSync(path.join(ROOT, ref.file)));
  if (/\.(js|css)$/.test(ref.file)) check(ref.file + ' carries ?v=BUILD', ref.v === String(LUMI.BUILD), ref.v + ' vs ' + LUMI.BUILD);
});

var order = refs.filter(function (r) { return /^js\//.test(r.file); }).map(function (r) { return r.file; });
check('content loads before engine', order.indexOf('js/content.js') < order.indexOf('js/engine.js'));
check('ui loads after everything it uses', ['js/engine.js', 'js/robot.js', 'js/audio.js', 'js/storage.js', 'js/confetti.js', 'js/diploma.js']
  .every(function (f) { return order.indexOf(f) >= 0 && order.indexOf(f) < order.indexOf('js/ui.js'); }));
check('main loads last', order[order.length - 1] === 'js/main.js');

/* ---------------- offline copy ---------------- */

var sw = { location: { search: '?v=' + LUMI.BUILD }, addEventListener: function () {} };
sw.self = sw;
vm.createContext(sw);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8'), sw, { filename: 'sw.js' });
var saved = sw.filesIn(html);
check('offline copy has every file of the page', saved.length === refs.length && refs.every(function (r) {
  return saved.indexOf(r.file + (r.v ? '?v=' + r.v : '')) >= 0;
}), saved.join(' '));
check('offline copy is of this build', sw.CACHE === 'lumi-ldk-' + LUMI.BUILD);
check('offline loads before ui', order.indexOf('js/offline.js') >= 0 && order.indexOf('js/offline.js') < order.indexOf('js/ui.js'));

var used = {};
ui.replace(/\$\('([\w-]+)'\)/g, function (_, id) { used[id] = true; });
Object.keys(used).forEach(function (id) {
  check('index.html has #' + id, html.indexOf('id="' + id + '"') >= 0);
});

console.log((failures ? '✗ ' : '✓ ') + passed + ' passed, ' + failures + ' failed');
process.exit(failures ? 1 : 0);
