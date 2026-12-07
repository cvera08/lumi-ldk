/* ============================================================
   Lumi LDK - content
   Everything you would change to re-skin the game lives here:
   the worlds, the levels, the English words and Lumi's wardrobe.

   A level is a small map drawn with letters:

     .  grass (walkable)          S  where Lumi starts
     H  the goal of the world     T  a tree / cloud / crystal (blocked)
     R  a rock (blocked)          ~  water (blocked)
     s  a strawberry (collect all of them before the goal counts)
     1-9  a gem worth that many (the goal opens with exactly `target`)
     x y z w v u  an English word, defined per level in `items`

   `solution` is one way to win, written as moves (U D L R).
   The tests run every solution through the engine, so a level
   that cannot be won never ships.
   ============================================================ */
(function (LUMI) {
  'use strict';

  LUMI.BUILD = 4;
  LUMI.RELEASED = '2026-12-07';

  /* Words she already knows from english-ldk (first grade, Uruguay). */
  LUMI.WORDS = {
    cat:     { emoji: '🐱', say: 'the cat' },
    dog:     { emoji: '🐶', say: 'the dog' },
    fish:    { emoji: '🐟', say: 'the fish' },
    rabbit:  { emoji: '🐰', say: 'the rabbit' },
    parrot:  { emoji: '🦜', say: 'the parrot' },
    mouse:   { emoji: '🐭', say: 'the mouse' },
    snake:   { emoji: '🐍', say: 'the snake' },
    red:     { emoji: '❤️', say: 'the red heart' },
    blue:    { emoji: '💙', say: 'the blue heart' },
    green:   { emoji: '💚', say: 'the green heart' },
    yellow:  { emoji: '💛', say: 'the yellow heart' },
    pink:    { emoji: '🩷', say: 'the pink heart' },
    purple:  { emoji: '💜', say: 'the purple heart' },
    apple:   { emoji: '🍎', say: 'the apple' },
    banana:  { emoji: '🍌', say: 'the banana' },
    pear:    { emoji: '🍐', say: 'the pear' },
    orange:  { emoji: '🍊', say: 'the orange' }
  };

  LUMI.NUMBERS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven',
    'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen',
    'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];

  LUMI.numberWord = function (n) {
    return LUMI.NUMBERS[n] || String(n);
  };

  LUMI.DIRS = {
    U: { word: 'up',    arrow: '↑' },
    D: { word: 'down',  arrow: '↓' },
    L: { word: 'left',  arrow: '←' },
    R: { word: 'right', arrow: '→' }
  };

  /* Lumi's colors are English color words too: tapping one says it. */
  LUMI.COLORS = [
    { id: 'purple', hex: '#b388ff' },
    { id: 'pink',   hex: '#ff8fc8' },
    { id: 'green',  hex: '#5fd3b3' },
    { id: 'blue',   hex: '#7cc4ff' },
    { id: 'yellow', hex: '#ffd166' }
  ];

  /* One accessory per finished world. They stack: each one has its own
     place on Lumi (`at`), so she can wear all of them at once. */
  LUMI.ACCESSORIES = [
    { id: 'none',     emoji: '',   word: 'nothing',    world: 0, at: null },
    { id: 'bow',      emoji: '🎀', word: 'a bow',      world: 1, at: 'head-left' },
    { id: 'flower',   emoji: '🌸', word: 'a flower',   world: 2, at: 'head-right' },
    { id: 'scarf',    emoji: '🧣', word: 'a scarf',    world: 3, at: 'neck' },
    { id: 'backpack', emoji: '🎒', word: 'a backpack', world: 4, at: 'side' },
    { id: 'glasses',  emoji: '🕶️', word: 'sunglasses', world: 5, at: 'face' },
    { id: 'crown',    emoji: '👑', word: 'a crown',    world: 6, at: 'top' }
  ];

  /*
   * Every accessory comes in several looks (all English color words).
   * An emoji cannot be repainted, so a look is a tint: a filter that turns
   * its hue (the same math as CSS hue-rotate, see LUMI.tint in robot.js),
   * or, for the glasses, a different emoji. The first look is the original.
   */
  var HUES = { red: 0, orange: 30, yellow: 58, green: 130, blue: 210, purple: 275, pink: 330 };
  var TWEAKS = { red: { sat: 1.7 }, orange: { sat: 1.9, bright: 1.05 }, yellow: { sat: 1.7, bright: 1.3 },
    green: { sat: 1.1 }, blue: { sat: 1.15 } };

  function colors(base, names) {
    return names.map(function (n, i) {
      if (i === 0) return { id: n, word: n, spec: null };
      if (n === 'white') return { id: n, word: n, spec: { gray: 1, bright: 1.3 } };
      if (n === 'silver') return { id: n, word: n, spec: { gray: 1, bright: 1.12 } };
      var t = TWEAKS[n] || {};
      return { id: n, word: n, spec: { hue: (HUES[n] - base + 360) % 360, sat: t.sat || 1, bright: t.bright || 1 } };
    });
  }

  var LOOKS = {
    bow:      colors(345, ['pink', 'red', 'purple', 'blue', 'green', 'yellow']),
    flower:   colors(335, ['pink', 'white', 'purple', 'blue', 'yellow', 'orange']),
    scarf:    colors(0,   ['red', 'pink', 'purple', 'blue', 'green', 'yellow']),
    backpack: colors(0,   ['red', 'pink', 'purple', 'blue', 'green', 'orange']),
    glasses:  [{ id: 'black', word: 'sunglasses', spec: null }, { id: 'round', word: 'round glasses', emoji: '👓', spec: null }],
    crown:    colors(45,  ['gold', 'silver', 'pink', 'blue'])
  };
  LUMI.ACCESSORIES.forEach(function (a) { a.looks = LOOKS[a.id] || []; });

  LUMI.WORLDS = [
    {
      id: 'garden', icon: '🌸', name: 'The Garden', skill: 'Arrows',
      repeat: false, goal: '🏡', goalWord: 'home', wall: '🌳', wallWord: 'a tree',
      theme: 'garden',
      tip: 'Tap the arrows to make a path. Then tap Go!',
      levels: [
        { rows: ['....', 'S..H', '....'], solution: 'RRR', max: 6 },
        { rows: ['S...', '....', '....', 'H...'], solution: 'DDD', max: 6 },
        { rows: ['S...', '....', '...H'], solution: 'RRRDD', max: 8 },
        { rows: ['S.T.', '..T.', '....', '..TH'], solution: 'DDRRRD', max: 8 },
        { rows: ['...H', '.TTT', '....', 'S...'], solution: 'UUURRR', max: 8 },
        { rows: ['H.T..', '..T..', '..T.S', '.....'], solution: 'DLLLLUUU', max: 10 }
      ]
    },
    {
      id: 'farm', icon: '🍓', name: 'The Farm', skill: 'Plan ahead',
      repeat: false, goal: '🧺', goalWord: 'basket', wall: '🌻', wallWord: 'a sunflower',
      theme: 'farm',
      tip: 'Get all the strawberries first. Then go to the basket!',
      levels: [
        { rows: ['S.s.H'], solution: 'RRRR', max: 6 },
        { rows: ['S...', '.s..', '...s', 'H...'], solution: 'DRDRRDLLL', max: 11 },
        { rows: ['S~s', '.~.', '.H.'], solution: 'DDRRUUDDL', max: 11 },
        { rows: ['s.R.s', 'S...H'], solution: 'UDRRRRUD', max: 10 },
        { rows: ['.~~~.', '.s.s.', 'S...H'], solution: 'RURRDR', max: 8 },
        { rows: ['H...s', '.RRR.', 's.S..'], solution: 'LLRRRRUULLLL', max: 14 }
      ]
    },
    {
      id: 'sky', icon: '☁️', name: 'The Sky', skill: 'Repeat & count',
      repeat: true, goal: '🌈', goalWord: 'rainbow', wall: '☁️', wallWord: 'a cloud',
      theme: 'sky',
      tip: 'Tap a block, then tap + to repeat it. Two, three, four…',
      levels: [
        { rows: ['S.....H'], solution: 'RRRRRR', max: 2 },
        { rows: ['S....', '.....', '.....', '.....', '....H'], solution: 'RRRRDDDD', max: 2 },
        { rows: ['S...T', 'TTT..', 'H....'], solution: 'RRRDDLLL', max: 3 },
        { rows: ['......', '.S....', '......', '......', '......', '....H.'], solution: 'DDDDRRR', max: 2 },
        { rows: ['S.....', 'TTTTT.', 's.....', '.TTTTT', 's....H'], solution: 'RRRRRDDLLLLLDDRRRRR', max: 5 },
        { rows: ['S.......', 'TTTTTTT.', '........', '.TTTTTTT', '........', 'TTTTTTT.', 'H.......'],
          solution: 'RRRRRRRDDLLLLLLLDDRRRRRRRDDLLLLLLL', max: 7 }
      ]
    },
    {
      id: 'cave', icon: '💎', name: 'The Gem Cave', skill: 'Add up',
      repeat: true, goal: '🎁', goalWord: 'gift', wall: '🪨', wallWord: 'a rock',
      theme: 'cave',
      tip: 'Every gem has a number. Get the right number, then open the gift!',
      levels: [
        { rows: ['S2.3H'], solution: 'RRRR', max: 3, target: 5 },
        { rows: ['.1.2.', 'S...H', '.3...'], solution: 'URRRRD', max: 4, target: 3 },
        { rows: ['S..2..', '.RRRR.', '4....3', '.RRRR.', '...1.H'], solution: 'DDRRRRRDD', max: 4, target: 7 },
        { rows: ['S2222', '....2', 'H....'], solution: 'RRRRDDLLLL', max: 4, target: 10 },
        { rows: ['S.5...', '.RRRR.', '4....H', '.RRRR.', '2...3.'], solution: 'DDDDRRRRRUU', max: 5, target: 9 },
        { rows: ['S2.2.2.', '.......', '3.3.3.H'], solution: 'RDDRRRRR', max: 5, target: 8 }
      ]
    },
    {
      id: 'park', icon: '🐱', name: 'The Pet Park', skill: 'Listen',
      repeat: true, goal: null, wall: '🌳', wallWord: 'a tree',
      theme: 'park',
      tip: 'Listen! Where does Lumi go?',
      levels: [
        { rows: ['x.S.y'], items: { x: 'cat', y: 'dog' }, find: ['dog'], solution: 'RR', max: 4 },
        { rows: ['x...y', '.....', '..S..', '.....', 'z...w'],
          items: { x: 'fish', y: 'rabbit', z: 'mouse', w: 'parrot' }, find: ['rabbit'], solution: 'UURR', max: 4 },
        { rows: ['x.T.y', '..T..', 'S....', 'z...w'],
          items: { x: 'red', y: 'blue', z: 'green', w: 'yellow' }, find: ['yellow'], solution: 'RRRRD', max: 4 },
        { rows: ['x..T..y', '...T...', 'S..T..z', '.......'],
          items: { x: 'pink', y: 'purple', z: 'apple' }, find: ['purple'], solution: 'DRRRRRRUUU', max: 4 },
        { rows: ['x.....', '..TT..', 'S....y', '..TT..', 'z.....'],
          items: { x: 'dog', y: 'cat', z: 'fish' }, find: ['fish', 'cat'], solution: 'DDRRRRRUU', max: 5 },
        { rows: ['x...y.', '......', '..S...', '......', 'z...w.'],
          items: { x: 'apple', y: 'banana', z: 'pear', w: 'orange' }, find: ['banana', 'pear', 'apple'],
          solution: 'UURRDDDDLLLLUUUU', max: 8 }
      ]
    },
    {
      id: 'forest', icon: '🧠', name: 'Memory Forest', skill: 'Remember',
      repeat: true, goal: null, wall: '🌲', wallWord: 'a tree',
      theme: 'forest', hide: true,
      tip: 'Look and remember! Then the bushes hide everything.',
      levels: [
        { rows: ['x...y', '..S..'], items: { x: 'cat', y: 'dog' }, find: ['cat'], solution: 'ULL', max: 4 },
        { rows: ['x...y', '.....', '..S..', '.....', 'z...w'],
          items: { x: 'parrot', y: 'snake', z: 'mouse', w: 'rabbit' }, find: ['mouse'], solution: 'DDLL', max: 4 },
        { rows: ['x.y.z', '.....', 'S....', '.....'],
          items: { x: 'red', y: 'blue', z: 'green' }, find: ['blue'], solution: 'RRUU', max: 4 },
        { rows: ['x.T.y', '..T..', 'S...z'],
          items: { x: 'apple', y: 'banana', z: 'pear' }, find: ['banana'], solution: 'RRRRUU', max: 4 },
        { rows: ['x....y', '......', '..S...', '......', 'z....w'],
          items: { x: 'cat', y: 'dog', z: 'rabbit', w: 'fish' }, find: ['dog', 'rabbit'],
          solution: 'UURRRDDDDLLLLL', max: 6 },
        { rows: ['x..T..y', '...T...', 'S......', '...T...', 'z..T..w'],
          items: { x: 'red', y: 'yellow', z: 'pink', w: 'purple' }, find: ['yellow', 'purple', 'pink'],
          solution: 'RRRRRRUUDDDDUULLLLLLDD', max: 8 }
      ]
    }
  ];

  /* Give every level an id and a back reference to its world. */
  LUMI.WORLDS.forEach(function (world, wi) {
    world.index = wi;
    world.levels.forEach(function (level, li) {
      level.id = world.id + '-' + (li + 1);
      level.index = li;
      level.world = wi;
    });
  });

  LUMI.CHEERS = ['Well done!', 'Great job!', 'You did it!', 'Super!', 'Yay! Amazing!'];

})(window.LUMI = window.LUMI || {});
