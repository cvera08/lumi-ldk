/* ============================================================
   Lumi LDK - engine
   The rules, with no DOM and no timers: parse a map, run a
   program on it, and say what happened step by step. The UI only
   animates what this file returns, so the tests can play every
   level in Node.
   ============================================================ */
(function (LUMI) {
  'use strict';

  var MOVES = {
    U: { dr: -1, dc: 0 },
    D: { dr: 1, dc: 0 },
    L: { dr: 0, dc: -1 },
    R: { dr: 0, dc: 1 }
  };
  var BLOCKED = { T: true, R: true, '~': true };

  function parse(level) {
    var grid = level.rows.map(function (row) { return row.split(''); });
    var map = { grid: grid, h: grid.length, w: grid[0].length, start: null, home: null, fruits: 0, loot: [] };
    for (var r = 0; r < map.h; r++) {
      for (var c = 0; c < map.w; c++) {
        var ch = grid[r][c];
        if (ch === 'S') map.start = { r: r, c: c };
        else if (ch === 'H') map.home = { r: r, c: c };
        else if (ch === 's') { map.fruits++; map.loot.push({ r: r, c: c, ch: ch }); }
        else if (/[1-9]/.test(ch)) map.loot.push({ r: r, c: c, ch: ch });
      }
    }
    return map;
  }

  function tileAt(map, r, c) {
    if (r < 0 || c < 0 || r >= map.h || c >= map.w) return null;
    return map.grid[r][c];
  }

  function wordAt(level, map, r, c) {
    var t = tileAt(map, r, c);
    return (level.items && level.items[t]) || null;
  }

  /** Did standing on this tile, with this much collected, win the level? */
  function goalMet(level, tile, fruitsLeft, sum, found) {
    if (level.find) return found === level.find.length;
    return tile === 'H' && fruitsLeft === 0 && (level.target == null || sum === level.target);
  }

  /**
   * Run a program: [{ d: 'R', n: 3 }, ...].
   * Returns every step (for the animation) and how it ended.
   */
  function run(level, program) {
    var map = parse(level);
    var r = map.start.r, c = map.start.c;
    var taken = {};
    var fruitsLeft = map.fruits, sum = 0, found = 0;
    var steps = [];
    var won = false, bump = null;

    outer:
    for (var b = 0; b < program.length; b++) {
      var block = program[b], move = MOVES[block.d];
      for (var k = 0; k < block.n; k++) {
        var nr = r + move.dr, nc = c + move.dc;
        var t = tileAt(map, nr, nc);
        if (t === null || BLOCKED[t]) {
          bump = { block: b, rep: k, what: t === null ? 'edge' : t, r: nr, c: nc };
          steps.push({ r: r, c: c, dir: block.d, block: b, rep: k, bump: bump.what });
          break outer;
        }
        r = nr; c = nc;
        var step = { r: r, c: c, dir: block.d, block: b, rep: k };
        var key = r + ',' + c;
        if (!taken[key]) {
          if (t === 's') { taken[key] = true; fruitsLeft--; step.fruit = true; step.fruitsLeft = fruitsLeft; }
          else if (/[1-9]/.test(t)) { taken[key] = true; sum += Number(t); step.gem = Number(t); step.sum = sum; }
        }
        if (level.find) {
          var word = level.items && level.items[t];
          if (word) {
            step.word = word;
            if (word === level.find[found]) { found++; step.found = found; }
          }
        }
        won = goalMet(level, t, fruitsLeft, sum, found);
        if (won) step.win = true;
        steps.push(step);
        if (won) break outer;
      }
    }

    var result = { ok: won, steps: steps, sum: sum, fruitsLeft: fruitsLeft, found: found, r: r, c: c };
    if (!won) {
      if (bump) { result.reason = 'bump'; result.bump = bump; }
      else if (!program.length) result.reason = 'empty';
      else if (level.find) { result.reason = 'find'; result.at = wordAt(level, map, r, c); }
      else if (tileAt(map, r, c) !== 'H') result.reason = 'notHome';
      else if (fruitsLeft > 0) result.reason = 'fruits';
      else result.reason = 'sum';
    }
    return result;
  }

  /** 'RRRDD' -> program. With repeats, runs of the same move become one block. */
  function programFromMoves(moves, repeat) {
    var out = [];
    moves.split('').forEach(function (d) {
      var last = out[out.length - 1];
      if (repeat && last && last.d === d) last.n++;
      else out.push({ d: d, n: 1 });
    });
    return out;
  }

  function movesFromProgram(program) {
    return program.map(function (b) { return new Array(b.n + 1).join(b.d); }).join('');
  }

  /** The block count of the level's own solution: the "short program" star. */
  function par(level, world) {
    return programFromMoves(level.solution, world.repeat).length;
  }

  /**
   * Stars: one for winning, one for thinking before trying (won in one or
   * two goes), one for a program as short as ours.
   */
  function stars(level, world, tries, blocks) {
    return 1 + (tries <= 2 ? 1 : 0) + (blocks <= par(level, world) ? 1 : 0);
  }

  /**
   * Shortest list of moves that wins, by breadth-first search over
   * (position, what was collected, which word comes next). Used by the
   * tests to prove a level is winnable and to check a level really
   * needs repeats.
   */
  function solve(level) {
    var map = parse(level);
    var lootIndex = {};
    map.loot.forEach(function (l, i) { lootIndex[l.r + ',' + l.c] = i; });

    function stateKey(s) { return s.r + ',' + s.c + ',' + s.mask + ',' + s.found; }
    var first = { r: map.start.r, c: map.start.c, mask: 0, found: 0, sum: 0, fruitsLeft: map.fruits, path: '' };
    var queue = [first], seen = {};
    seen[stateKey(first)] = true;

    while (queue.length) {
      var s = queue.shift();
      for (var d in MOVES) {
        var nr = s.r + MOVES[d].dr, nc = s.c + MOVES[d].dc;
        var t = tileAt(map, nr, nc);
        if (t === null || BLOCKED[t]) continue;
        var n = { r: nr, c: nc, mask: s.mask, found: s.found, sum: s.sum, fruitsLeft: s.fruitsLeft, path: s.path + d };
        var li = lootIndex[nr + ',' + nc];
        if (li !== undefined && !(n.mask & (1 << li))) {
          n.mask |= 1 << li;
          if (t === 's') n.fruitsLeft--; else n.sum += Number(t);
        }
        if (level.find && level.items && level.items[t] === level.find[n.found]) n.found++;
        if (goalMet(level, t, n.fruitsLeft, n.sum, n.found)) return n.path;
        var k = stateKey(n);
        if (!seen[k]) { seen[k] = true; queue.push(n); }
      }
    }
    return null;
  }

  LUMI.engine = {
    parse: parse,
    tileAt: tileAt,
    run: run,
    programFromMoves: programFromMoves,
    movesFromProgram: movesFromProgram,
    par: par,
    stars: stars,
    solve: solve
  };

})(window.LUMI = window.LUMI || {});
