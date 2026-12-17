/* ============================================================
   Lumi LDK - the page
   The only file that touches the DOM. It asks the engine what a
   program does and then animates it, one step at a time.
   ============================================================ */
(function (LUMI) {
  'use strict';

  var E = LUMI.engine, A = LUMI.audio, ST = LUMI.storage;
  var STEP_MS = 420;
  var UNLOCK_ALL = /[?&]all\b/.test(window.location.search);

  function $(id) { return document.getElementById(id); }
  function sleep(ms) { return new Promise(function (res) { setTimeout(res, ms); }); }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function pick(list) { return list[Math.floor(Math.random() * list.length)]; }

  var S = {
    settings: ST.getSettings(),
    screen: 'home',
    world: null, level: null, map: null,
    program: [], selected: -1,
    tries: 0, running: false, ran: false, token: 0,
    cell: 48, cells: [], bot: null,
    lookPhase: false, hiddenItems: false, peeks: 0,
    found: 0, sum: 0, fruitsLeft: 0
  };

  /* ---------------- progress ---------------- */

  function starsOf(level) { return ST.getStars()[level.id] || 0; }
  function worldDone(wi) {
    var w = LUMI.WORLDS[wi];
    return !!w && w.levels.every(function (l) { return starsOf(l) > 0; });
  }
  function worldUnlocked(wi) { return UNLOCK_ALL || wi === 0 || worldDone(wi - 1); }
  function levelUnlocked(level) {
    if (UNLOCK_ALL) return true;
    if (!worldUnlocked(level.world)) return false;
    return level.index === 0 || starsOf(LUMI.WORLDS[level.world].levels[level.index - 1]) > 0;
  }
  function allDone() { return LUMI.WORLDS.every(function (w, i) { return worldDone(i); }); }
  function accUnlocked(acc) { return acc.world === 0 || worldDone(acc.world - 1); }
  function worldStars(wi) {
    return LUMI.WORLDS[wi].levels.reduce(function (sum, l) { return sum + starsOf(l); }, 0);
  }

  function robot(extra) { return LUMI.robotHTML(S.settings.color, S.settings.acc, extra, S.settings.looks); }

  /* ---------------- screens ---------------- */

  var BACK = { world: 'home', play: 'world', wardrobe: 'home', diploma: 'home' };

  function show(name) {
    S.screen = name;
    ['home', 'world', 'play', 'wardrobe', 'diploma'].forEach(function (n) {
      $('screen-' + n).classList.toggle('hidden', n !== name);
    });
    $('btnBack').classList.toggle('hidden', name === 'home');
    $('brand').textContent = name === 'home' ? '🤖 Lumi' :
      name === 'wardrobe' ? '🎨 Dress up' :
      name === 'diploma' ? '🎓 Diploma' :
      S.world ? S.world.icon + ' ' + S.world.name : '🤖 Lumi';
    document.body.dataset.theme = (name === 'play' || name === 'world') && S.world ? S.world.theme : 'home';
    window.scrollTo(0, 0);
    applyPendingUpdate();
  }

  function goBack() {
    stopRun();
    A.tap();
    var to = BACK[S.screen] || 'home';
    if (to === 'home') renderHome();
    if (to === 'world') renderWorld();
    show(to);
  }

  /* ---------------- home ---------------- */

  function renderHome() {
    $('heroRobot').innerHTML = robot('big wave');
    $('heroBubble').textContent = allDone() ? 'We did it! Look at your diploma! 🎓' : "Hi! I'm Lumi. Help me find my way!";
    $('btnDiploma').classList.toggle('hidden', !allDone() && !UNLOCK_ALL);

    var list = $('worldList');
    list.innerHTML = '';
    LUMI.WORLDS.forEach(function (w, wi) {
      var open = worldUnlocked(wi);
      var btn = document.createElement('button');
      btn.className = 'world-card theme-' + w.theme + (open ? '' : ' locked') + (worldDone(wi) ? ' done' : '');
      btn.innerHTML =
        '<span class="wc-icon">' + (open ? w.icon : '🔒') + '</span>' +
        '<span class="wc-text"><span class="wc-name">' + w.name + '</span>' +
        '<span class="wc-skill">' + w.skill + '</span></span>' +
        '<span class="wc-stars">⭐ ' + worldStars(wi) + '/' + (w.levels.length * 3) + '</span>';
      btn.addEventListener('click', function () {
        if (!open) {
          A.nope();
          var prev = LUMI.WORLDS[wi - 1].name;
          $('heroBubble').textContent = 'Finish ' + prev + ' first! 🔒';
          A.speak('Finish ' + prev + ' first!');
          return;
        }
        A.tap();
        S.world = w;
        renderWorld();
        show('world');
        A.speak(w.name);
      });
      list.appendChild(btn);
    });
  }

  /* ---------------- world ---------------- */

  function renderWorld() {
    var w = S.world;
    $('worldIcon').textContent = w.icon;
    $('worldName').textContent = w.name;
    $('worldSkill').textContent = w.skill;
    var grid = $('levelGrid');
    grid.innerHTML = '';
    w.levels.forEach(function (level) {
      var open = levelUnlocked(level);
      var st = starsOf(level);
      var btn = document.createElement('button');
      btn.className = 'level-btn' + (open ? '' : ' locked') + (st ? ' done' : '');
      btn.innerHTML = '<span class="lv-num">' + (open ? level.index + 1 : '🔒') + '</span>' +
        '<span class="lv-stars">' + (st ? '⭐'.repeat(st) + '<i>' + '☆'.repeat(3 - st) + '</i>' : '&nbsp;') + '</span>';
      btn.addEventListener('click', function () {
        if (!open) { A.nope(); return; }
        A.tap();
        openLevel(w.index, level.index);
      });
      grid.appendChild(btn);
    });
  }

  /* ---------------- play: setup ---------------- */

  function openLevel(wi, li) {
    stopRun();
    S.world = LUMI.WORLDS[wi];
    S.level = S.world.levels[li];
    S.map = E.parse(S.level);
    S.program = [];
    S.selected = -1;
    S.tries = 0;
    S.ran = false;
    S.lookPhase = !!S.world.hide;
    S.hiddenItems = false;
    S.peeks = 2;
    show('play');
    /* Everything around the board first: the board takes whatever height is left. */
    S.fruitsLeft = S.map.fruits; S.sum = 0; S.found = 0;
    renderGoal();
    renderProgram();
    renderControls();
    setCoach(li === 0 && !S.lookPhase ? '💬 ' + S.world.tip : '');
    renderBoard();
    resetRunState();

    var g = goalSentence();
    if (S.lookPhase) {
      setCoach('👀 Look and remember! Then tap the button.');
      A.speak('Look and remember! ' + g.say);
    } else {
      setCoach(li === 0 ? '💬 ' + S.world.tip : '');
      A.speak(g.say);
    }
  }

  /**
   * As big as fits: never wider than the screen, and never so tall that the
   * arrows fall below the fold (an iPhone SE has very little height).
   */
  function cellSize() {
    var wrap = $('boardWrap');
    var byWidth = Math.floor(Math.min(wrap.clientWidth || 340, 520) / S.map.w);
    var board = $('board');
    board.style.height = '0px';
    var others = $('screen-play').offsetHeight + document.querySelector('.topbar').offsetHeight + 28;
    var byHeight = Math.floor((window.innerHeight - others) / S.map.h);
    return Math.max(28, Math.min(64, byWidth, byHeight));
  }

  function renderBoard() {
    var board = $('board');
    var map = S.map, level = S.level, world = S.world;
    board.innerHTML = '';
    S.cell = cellSize();
    board.style.setProperty('--cell', S.cell + 'px');
    board.style.width = (S.cell * map.w) + 'px';
    board.style.height = (S.cell * map.h) + 'px';
    board.innerHTML = '';
    board.classList.toggle('items-hidden', false);
    S.cells = [];

    for (var r = 0; r < map.h; r++) {
      S.cells.push([]);
      for (var c = 0; c < map.w; c++) {
        var ch = map.grid[r][c];
        var cell = document.createElement('div');
        cell.className = 'cell' + ((r + c) % 2 ? ' alt' : '');
        cell.style.left = (c * S.cell) + 'px';
        cell.style.top = (r * S.cell) + 'px';
        var inner = '';
        if (ch === 'T') { cell.classList.add('wall'); inner = world.wall; }
        else if (ch === 'R') { cell.classList.add('wall'); inner = '🪨'; }
        else if (ch === '~') { cell.classList.add('water'); inner = '<span class="ripple">〰️</span>'; }
        else if (ch === 'H') { cell.classList.add('goal-cell'); inner = world.goal; }
        else if (ch === 's') { cell.classList.add('loot'); inner = '🍓'; }
        else if (/[1-9]/.test(ch)) { cell.classList.add('loot', 'gem'); inner = '<span class="gem-num">' + ch + '</span>'; }
        else if (level.items && level.items[ch]) {
          var word = level.items[ch];
          cell.classList.add('item');
          cell.dataset.word = word;
          inner = '<span class="item-emoji">' + LUMI.WORDS[word].emoji + '</span><span class="bush">🌿</span>';
        }
        cell.innerHTML = inner;
        board.appendChild(cell);
        S.cells[r].push(cell);
      }
    }

    var bot = document.createElement('div');
    bot.className = 'bot';
    bot.innerHTML = robot('on-board');
    board.appendChild(bot);
    S.bot = bot;
    placeRobot(map.start.r, map.start.c, true);
  }

  function placeRobot(r, c, instant) {
    var bot = S.bot;
    if (!bot) return;
    if (instant) bot.classList.add('no-anim');
    bot.style.transform = 'translate(' + (c * S.cell) + 'px,' + (r * S.cell) + 'px)';
    if (instant) { void bot.offsetWidth; bot.classList.remove('no-anim'); }
  }

  function mood(m, dir) {
    var el = S.bot && S.bot.querySelector('.robot');
    if (!el) return;
    el.classList.remove('happy', 'oops', 'look-U', 'look-D', 'look-L', 'look-R');
    if (m) el.classList.add(m);
    if (dir) el.classList.add('look-' + dir);
  }

  /** Put the board back to how the level started (robot home, loot back). */
  function resetRunState() {
    S.found = 0; S.sum = 0; S.fruitsLeft = S.map.fruits;
    S.cells.forEach(function (row) {
      row.forEach(function (cell) { cell.classList.remove('taken', 'trail', 'revealed', 'found'); });
    });
    $('board').classList.toggle('items-hidden', S.hiddenItems);
    placeRobot(S.map.start.r, S.map.start.c, true);
    mood(null);
    S.ran = false;
    markBlocks(-1);
    renderMeter();
  }

  /* ---------------- play: the goal ---------------- */

  function goalSentence() {
    var level = S.level, world = S.world;
    if (level.find) {
      var says = level.find.map(function (w) { return LUMI.WORDS[w].say; });
      var sentence = 'Go to ' + says.join(', then ') + '!';
      return { text: sentence, say: sentence };
    }
    if (world.id === 'farm' || (S.map.fruits && world.id === 'sky')) {
      return {
        text: 'Get all the strawberries 🍓 then go to the ' + world.goalWord + ' ' + world.goal + '!',
        say: 'Get all the strawberries, then go to the ' + world.goalWord + '!'
      };
    }
    if (level.target != null) {
      var n = LUMI.numberWord(level.target);
      return {
        text: 'Get <b>' + n + '</b> gems 💎 (' + level.target + '). Then open the gift 🎁!',
        say: 'Get ' + n + ' gems. Then open the gift!'
      };
    }
    if (world.id === 'garden') return { text: 'Go home! 🏡', say: 'Go home!' };
    return { text: 'Go to the ' + world.goalWord + '! ' + world.goal, say: 'Go to the ' + world.goalWord + '!' };
  }

  function renderGoal() {
    var g = goalSentence();
    var level = S.level;
    if (level.find) {
      $('goalText').innerHTML = 'Go to ' + level.find.map(function (w, i) {
        return '<span class="word-chip" data-i="' + i + '">' + LUMI.WORDS[w].say + '</span>';
      }).join(' <span class="then">then</span> ');
    } else {
      $('goalText').innerHTML = g.text;
    }
    renderMeter();
  }

  function renderMeter() {
    var meter = $('goalMeter'), level = S.level;
    var html = '';
    if (level.target != null) html = '💎 <b>' + S.sum + '</b> / ' + level.target;
    else if (S.map.fruits) html = '🍓 <b>' + (S.map.fruits - S.fruitsLeft) + '</b> / ' + S.map.fruits;
    meter.innerHTML = html;
    meter.classList.toggle('hidden', !html);
    meter.classList.toggle('over', level.target != null && S.sum > level.target);
    meter.classList.toggle('exact', level.target != null && S.sum === level.target);
    var chips = $('goalText').querySelectorAll('.word-chip');
    for (var i = 0; i < chips.length; i++) chips[i].classList.toggle('found', i < S.found);
  }

  /* ---------------- play: the program ---------------- */

  function editable() { return !S.running && !S.lookPhase; }

  function renderProgram() {
    var box = $('program');
    box.innerHTML = '';
    for (var i = 0; i < S.level.max; i++) {
      var b = S.program[i];
      if (b) {
        var btn = document.createElement('button');
        btn.className = 'block arrow-' + b.d + (i === S.selected ? ' selected' : '');
        btn.dataset.i = i;
        btn.innerHTML = '<b>' + LUMI.DIRS[b.d].arrow + '</b>' + (b.n > 1 ? '<span class="times">×' + b.n + '</span>' : '');
        btn.setAttribute('aria-label', LUMI.DIRS[b.d].word + (b.n > 1 ? ' ' + b.n + ' times' : ''));
        btn.addEventListener('click', onBlockTap);
        box.appendChild(btn);
      } else {
        var slot = document.createElement('span');
        slot.className = 'slot';
        box.appendChild(slot);
      }
    }
    $('programCount').textContent = S.program.length + ' / ' + S.level.max;
    renderBlockTools();
  }

  function renderBlockTools() {
    var show = S.selected >= 0 && editable();
    $('blockTools').classList.toggle('hidden', !show);
    $('programTitle').classList.toggle('hidden', show);
    if (!show) return;
    var b = S.program[S.selected];
    var rep = S.world.repeat;
    $('btnMinus').classList.toggle('hidden', !rep);
    $('btnPlus').classList.toggle('hidden', !rep);
    $('repeatLabel').classList.toggle('hidden', !rep);
    $('repeatLabel').innerHTML = '×' + b.n + ' <small>' + LUMI.numberWord(b.n) + '</small>';
  }

  function renderControls() {
    $('palette').classList.toggle('disabled', !editable());
    $('memoryCover').classList.toggle('hidden', !S.lookPhase);
    $('btnPeek').classList.toggle('hidden', !S.world.hide || S.lookPhase);
    $('btnPeek').textContent = '👀 ' + S.peeks;
    $('btnPeek').disabled = S.peeks <= 0 || S.running;
    $('btnHint').disabled = S.running || S.lookPhase;
    $('btnUndo').disabled = !editable() || !S.program.length;
    $('btnClear').disabled = !editable() || !S.program.length;
    $('btnGo').disabled = S.lookPhase;
    $('btnGo').innerHTML = S.running ? '⏹ Stop' : '▶ Go!';
    $('btnGo').classList.toggle('stop', S.running);
  }

  function afterEdit() {
    if (S.ran) { resetRunState(); setCoach(''); }
    renderProgram();
    renderControls();
  }

  function addBlock(d) {
    if (!editable()) return;
    if (S.program.length >= S.level.max) {
      A.nope();
      flash($('programCount'));
      say(S.world.repeat ? 'No more room! Tap a block and use + to repeat it.' : 'No more room! Try a shorter path.');
      return;
    }
    S.program.push({ d: d, n: 1 });
    S.selected = S.world.repeat ? S.program.length - 1 : -1;
    A.tap();
    A.speak(LUMI.DIRS[d].word);
    afterEdit();
  }

  function onBlockTap(e) {
    if (!editable()) return;
    var i = Number(e.currentTarget.dataset.i);
    S.selected = S.selected === i ? -1 : i;
    A.tap();
    renderProgram();
  }

  function changeRepeat(delta) {
    var b = S.program[S.selected];
    if (!b || !editable()) return;
    var n = Math.max(1, Math.min(9, b.n + delta));
    if (n === b.n) { A.nope(); return; }
    b.n = n;
    A.tap();
    A.speak(LUMI.numberWord(n));
    afterEdit();
  }

  function deleteBlock() {
    if (S.selected < 0 || !editable()) return;
    S.program.splice(S.selected, 1);
    S.selected = -1;
    A.tap();
    afterEdit();
  }

  function undo() {
    if (!editable() || !S.program.length) return;
    S.program.pop();
    S.selected = -1;
    A.tap();
    afterEdit();
  }

  function clearAll() {
    if (!editable() || !S.program.length) return;
    S.program = [];
    S.selected = -1;
    A.tap();
    afterEdit();
  }

  function markBlocks(active, error) {
    var btns = $('program').querySelectorAll('.block');
    for (var i = 0; i < btns.length; i++) {
      btns[i].classList.toggle('active', i === active);
      btns[i].classList.toggle('error', i === error);
    }
  }

  /* ---------------- play: running ---------------- */

  function stopRun() {
    S.token++;
    if (S.running) {
      S.running = false;
      if (S.map) { resetRunState(); renderControls(); renderBlockTools(); }
    }
  }

  function runProgram() {
    if (S.running) { stopRun(); setCoach(''); return; }
    if (S.lookPhase) return;
    if (!S.program.length) {
      A.nope();
      say('Tap the arrows to make a path! 👇');
      return;
    }
    resetRunState();
    S.tries++;
    S.running = true;
    S.ran = true;
    S.selected = -1;
    renderProgram();
    renderControls();
    setCoach('');
    animate(E.run(S.level, S.program), ++S.token);
  }

  function animate(res, token) {
    var i = 0;
    function next() {
      if (token !== S.token) return;
      if (i >= res.steps.length) { finish(res); return; }
      var st = res.steps[i];
      markBlocks(st.block);
      var blockBtn = $('program').querySelectorAll('.block')[st.block];
      if (blockBtn && S.program[st.block].n > 1) {
        var t = blockBtn.querySelector('.times');
        if (t) t.textContent = (st.rep + 1) + '/' + S.program[st.block].n;
      }
      if (st.bump) {
        mood('oops', st.dir);
        S.bot.classList.add('bump-' + st.dir);
        A.bump();
        setTimeout(function () { S.bot && S.bot.classList.remove('bump-' + st.dir); }, 400);
      } else {
        mood(null, st.dir);
        placeRobot(st.r, st.c);
        A.step(i);
        var cell = S.cells[st.r][st.c];
        cell.classList.add('trail');
        if (st.fruit) { S.fruitsLeft = st.fruitsLeft; pickUp(cell); }
        if (st.gem) { S.sum = st.sum; pickUp(cell); }
        if (st.word) {
          cell.classList.add('revealed');
          if (st.found) { S.found = st.found; cell.classList.add('found'); LUMI.sparkle(cell, '💖'); A.pick(); }
        }
        renderMeter();
      }
      i++;
      setTimeout(next, STEP_MS);
    }
    setTimeout(next, 150);
  }

  function pickUp(cell) {
    setTimeout(function () { cell.classList.add('taken'); }, 120);
    LUMI.sparkle(cell);
    A.pick();
  }

  function finish(res) {
    S.running = false;
    renderProgram();
    renderControls();
    if (res.ok) { win(); return; }

    mood('oops');
    var b = res.bump;
    if (b) markBlocks(-1, b.block);
    var msg = failMessage(res);
    setCoach(msg.text);
    A.nope();
    A.speak(msg.say);
  }

  function failMessage(res) {
    var level = S.level, world = S.world;
    switch (res.reason) {
      case 'bump': {
        var what = res.bump.what;
        var thing = what === 'edge' ? 'the end of the map' : what === 'R' ? 'a rock' : what === '~' ? 'water' : world.wallWord;
        var icon = what === 'edge' ? '🚧' : what === 'R' ? '🪨' : what === '~' ? '💧' : world.wall;
        return { text: 'Oops! ' + cap(thing) + '! ' + icon + ' Look at the pink block.', say: 'Oops! ' + cap(thing) + '!' };
      }
      case 'notHome': {
        var where = world.goalWord === 'home' ? 'home' : 'at the ' + world.goalWord;
        return { text: 'Almost! Lumi is not ' + where + ' yet. ' + world.goal + ' Count the squares!',
          say: 'Almost! Lumi is not ' + where + ' yet.' };
      }
      case 'fruits':
        return { text: 'Get all the strawberries! ' + res.fruitsLeft + ' more 🍓',
          say: 'Get all the strawberries! ' + LUMI.numberWord(res.fruitsLeft) + ' more.' };
      case 'sum': {
        var t = level.target, s = res.sum;
        var hint = s > t ? 'Too many!' : 'Not enough!';
        return { text: hint + ' Lumi has ' + s + ' 💎. The gift needs ' + t + '.',
          say: hint + ' Lumi has ' + LUMI.numberWord(s) + ' gems. The gift needs ' + LUMI.numberWord(t) + '.' };
      }
      case 'find': {
        var want = LUMI.WORDS[level.find[res.found]].say;
        var here = res.at ? "That's " + LUMI.WORDS[res.at].say + '! ' : '';
        return { text: here + 'Find ' + want + '!', say: here + 'Find ' + want + '!' };
      }
      default:
        return { text: 'Try again! 💪', say: 'Try again!' };
    }
  }

  /* ---------------- play: winning ---------------- */

  function win() {
    var level = S.level, world = S.world;
    var wasDone = worldDone(world.index), wasAll = allDone();
    var stars = E.stars(level, world, S.tries, S.program.length);
    ST.saveStars(level.id, stars);
    var nowDone = worldDone(world.index);
    if (allDone() && !wasAll) finishedOn();

    mood('happy');
    A.win();
    LUMI.confetti(['⭐', '💖', '✨', world.icon, '🤖'], 40);

    var cheer = pick(LUMI.CHEERS);
    $('winRobot').innerHTML = robot('big happy');
    $('winTitle').textContent = cheer;
    var starsHtml = '';
    for (var i = 0; i < 3; i++) starsHtml += '<span class="' + (i < stars ? 'on' : 'off') + '" style="animation-delay:' + (0.25 + i * 0.25) + 's">' + (i < stars ? '⭐' : '☆') + '</span>';
    $('winStars').innerHTML = starsHtml;

    var parN = E.par(level, world);
    var why = ['<li>⭐ You did it!</li>'];
    why.push(S.tries <= 2 ? '<li>⭐ Good thinking! You planned it.</li>' : '<li class="off">☆ Next time: plan it, then try once or twice.</li>');
    why.push(S.program.length <= parN ? '<li>⭐ Short program!</li>' : '<li class="off">☆ Can you do it with ' + parN + ' blocks?</li>');
    $('winWhy').innerHTML = why.join('');

    var extra = '';
    if (nowDone && !wasDone) {
      var acc = LUMI.ACCESSORIES.filter(function (a) { return a.world === world.index + 1; })[0];
      extra = '🎉 ' + world.name + ' complete! Lumi got ' + acc.word + ' ' + acc.emoji + '<br>Time for a little rest? 🔋';
    }
    if (allDone() && !wasAll) extra = '🎓 You finished all the worlds! Look at your diploma!';
    $('winExtra').innerHTML = extra;

    var last = level.index === world.levels.length - 1;
    $('btnNext').textContent = allDone() && !wasAll ? '🎓 Diploma' : last ? 'Map 🗺️' : 'Next ▶';
    $('btnNext').dataset.to = allDone() && !wasAll ? 'diploma' : last ? 'world' : 'next';

    setTimeout(function () {
      $('winOverlay').classList.remove('hidden');
      A.speak(cheer);
    }, 500);
  }

  function closeWin() { $('winOverlay').classList.add('hidden'); }

  /* ---------------- play: help ---------------- */

  function showHint() {
    if (S.running || S.lookPhase) return;
    A.tap();
    if (S.ran) { resetRunState(); }
    var r = S.map.start.r, c = S.map.start.c;
    var moves = S.level.solution.split('');
    var DR = { U: -1, D: 1, L: 0, R: 0 }, DC = { U: 0, D: 0, L: -1, R: 1 };
    var dots = [];
    moves.forEach(function (d, i) {
      r += DR[d]; c += DC[d];
      var dot = document.createElement('span');
      dot.className = 'hint-dot';
      dot.textContent = i + 1;
      dot.style.left = (c * S.cell) + 'px';
      dot.style.top = (r * S.cell) + 'px';
      dot.style.animationDelay = (i * 0.12) + 's';
      $('board').appendChild(dot);
      dots.push(dot);
    });
    say('Follow the dots! Count the squares. 👣');
    setTimeout(function () { dots.forEach(function (d) { d.remove(); }); }, 2600 + moves.length * 120);
  }

  function peek() {
    if (S.peeks <= 0 || S.running) return;
    S.peeks--;
    A.tap();
    $('board').classList.remove('items-hidden');
    renderControls();
    setTimeout(function () { if (S.hiddenItems) $('board').classList.add('items-hidden'); }, 1800);
  }

  function ready() {
    S.lookPhase = false;
    S.hiddenItems = true;
    $('board').classList.add('items-hidden');
    A.tap();
    renderControls();
    say('Now, ' + goalSentence().say.charAt(0).toLowerCase() + goalSentence().say.slice(1));
  }

  /* ---------------- coach ---------------- */

  function setCoach(text) { $('coach').innerHTML = text || '&nbsp;'; }
  function say(text) {
    setCoach(text);
    A.speak(text.replace(/[^\w\s.,!?'+-]/g, ''));
  }
  function flash(el) {
    el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
  }

  /* ---------------- wardrobe ---------------- */

  function renderWardrobe() {
    $('wardrobeRobot').innerHTML = robot('big');
    var sw = $('swatches');
    sw.innerHTML = '';
    LUMI.COLORS.forEach(function (c) {
      var b = document.createElement('button');
      b.className = 'swatch' + (S.settings.color === c.id ? ' selected' : '');
      b.innerHTML = '<i style="background:' + c.hex + '"></i><span>' + c.id + '</span>';
      b.addEventListener('click', function () {
        S.settings = ST.saveSettings({ color: c.id });
        A.tap(); A.speak(c.id);
        renderWardrobe();
      });
      sw.appendChild(b);
    });
    var al = $('accList');
    al.innerHTML = '';
    var wearing = S.settings.acc;
    LUMI.ACCESSORIES.forEach(function (a) {
      var open = accUnlocked(a) || UNLOCK_ALL;
      var on = a.id === 'none' ? !wearing.length : wearing.indexOf(a.id) >= 0;
      var b = document.createElement('button');
      b.className = 'acc' + (on ? ' selected' : '') + (open ? '' : ' locked');
      var icon = !open ? '<span class="acc-emoji">🔒</span>' :
        a.emoji ? LUMI.accHTML(a, LUMI.accLook(a, S.settings.looks), 'acc-emoji') : '<span class="acc-emoji">🚫</span>';
      b.innerHTML = (on ? '<span class="acc-check">✓</span>' : '') + icon + '<span>' +
        (open ? a.word : 'World ' + a.world) + '</span>';
      b.addEventListener('click', function () {
        if (!open) { A.nope(); A.speak('Finish world ' + LUMI.numberWord(a.world) + '!'); return; }
        var next;
        if (a.id === 'none') next = [];
        else if (on) next = wearing.filter(function (id) { return id !== a.id; });
        else next = wearing.concat(a.id);
        S.settings = ST.saveSettings({ acc: next });
        A.tap();
        if (a.id === 'none' || !on) A.speak(a.word);
        renderWardrobe();
      });
      al.appendChild(b);
    });
    renderLooks();
  }

  /* One row per thing she is wearing: every color it comes in, drawn as the
     thing itself in that color. Tapping one says the color in English. */
  function renderLooks() {
    var box = $('looksList');
    box.innerHTML = '';
    var worn = LUMI.ACCESSORIES.filter(function (a) {
      return S.settings.acc.indexOf(a.id) >= 0 && a.looks && a.looks.length > 1;
    });
    $('looksTitle').classList.toggle('hidden', !worn.length);
    worn.forEach(function (a) {
      var current = LUMI.accLook(a, S.settings.looks);
      var row = document.createElement('div');
      row.className = 'look-row';
      a.looks.forEach(function (look) {
        var b = document.createElement('button');
        b.className = 'look' + (look === current ? ' selected' : '');
        b.setAttribute('aria-label', look.word);
        b.innerHTML = LUMI.accHTML(a, look, 'look-emoji') + '<small>' + look.id + '</small>';
        b.addEventListener('click', function () {
          var looks = {};
          Object.keys(S.settings.looks).forEach(function (k) { looks[k] = S.settings.looks[k]; });
          looks[a.id] = look.id;
          S.settings = ST.saveSettings({ looks: looks });
          A.tap(); A.speak(look.word);
          renderWardrobe();
        });
        row.appendChild(b);
      });
      box.appendChild(row);
    });
  }

  /* ---------------- diploma ---------------- */

  /* The diploma keeps the day she finished, not the day it is opened. */
  function finishedOn() {
    if (!S.settings.finishedOn) S.settings = ST.saveSettings({ finishedOn: new Date().toISOString().slice(0, 10) });
    var p = S.settings.finishedOn.split('-');
    return new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' });
  }

  function diplomaData() {
    var color = LUMI.COLORS.filter(function (c) { return c.id === S.settings.color; })[0] || LUMI.COLORS[0];
    return {
      name: (S.settings.name || '').trim(),
      colorHex: color.hex,
      acc: S.settings.acc,
      looks: S.settings.looks,
      stars: LUMI.WORLDS.reduce(function (sum, w, i) { return sum + worldStars(i); }, 0),
      maxStars: LUMI.WORLDS.reduce(function (sum, w) { return sum + w.levels.length * 3; }, 0),
      date: finishedOn()
    };
  }

  /* Long names shrink instead of being cut off. */
  var measureCtx = null;
  function fitName() {
    var input = $('diplomaName');
    var text = input.value || input.placeholder;
    measureCtx = measureCtx || document.createElement('canvas').getContext('2d');
    measureCtx.font = '800 28px ' + getComputedStyle(input).fontFamily;
    var room = input.clientWidth - 12;
    var size = Math.floor(28 * room / Math.max(1, measureCtx.measureText(text).width));
    input.style.fontSize = Math.max(14, Math.min(28, size)) + 'px';
  }

  /* The picture is drawn ahead of time, so the tap can open the share sheet at once. */
  var diplomaCanvas = null, diplomaTimer = null;
  function prepareDiplomaFile() {
    diplomaCanvas = null;
    clearTimeout(diplomaTimer);
    diplomaTimer = setTimeout(function () {
      LUMI.diploma.draw(diplomaData()).then(function (c) { diplomaCanvas = c; });
    }, 300);
  }

  function saveDiploma(kind) {
    A.tap();
    if (!diplomaCanvas) { $('diplomaStatus').textContent = 'One moment… ⏳'; prepareDiplomaFile(); return; }
    var file;
    try { file = LUMI.diploma.toFile(diplomaCanvas, kind, S.settings.name); } catch (e) {
      $('diplomaStatus').textContent = 'Oops! Try again.'; return;
    }
    $('diplomaStatus').textContent = '';
    LUMI.diploma.share(file).then(function (how) {
      if (how === 'downloaded') $('diplomaStatus').textContent = 'Saved: ' + file.name + ' ✓';
    });
  }

  function renderDiploma() {
    var d = diplomaData();
    $('diplomaRobot').innerHTML = LUMI.robotHTML(S.settings.color, S.settings.acc.concat('crown'), 'big happy', S.settings.looks);
    $('diplomaName').value = S.settings.name || '';
    $('diplomaTotal').textContent = '⭐ ' + d.stars + ' stars of ' + d.maxStars;
    $('diplomaDate').textContent = d.date;
    $('diplomaStatus').textContent = '';
    requestAnimationFrame(fitName);
    prepareDiplomaFile();
  }

  /* ---------------- updates ----------------
     A home-screen app has no reload button, so the game looks for a newer
     build itself: when it opens and whenever it comes back to the front.
     It never reloads in the middle of a level. */

  var pendingBuild = 0;

  function latestBuild() {
    return fetch(window.location.pathname + '?check=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.text() : ''; })
      .then(function (html) {
        var m = html.match(/content\.js\?v=(\d+)/);
        return m ? Number(m[1]) : 0;
      });
  }

  function reloadInto(build, manual) {
    var key = 'ldk.lumi.reloadedFor';
    try {
      if (!manual && window.sessionStorage.getItem(key) === String(build)) return false;
      window.sessionStorage.setItem(key, String(build));
    } catch (e) { /* private mode: reload anyway */ }
    window.location.replace(window.location.pathname + '?v=' + build + (UNLOCK_ALL ? '&all' : ''));
    return true;
  }

  function applyPendingUpdate() {
    if (pendingBuild > LUMI.BUILD && S.screen !== 'play') reloadInto(pendingBuild, false);
  }

  function checkForUpdate(manual) {
    if (manual) $('updateStatus').textContent = 'Buscando…';
    latestBuild().then(function (build) {
      if (build > LUMI.BUILD) {
        if (manual) $('updateStatus').textContent = 'Actualizando a la versión ' + build + '…';
        /* Download it completely first. If that fails, the saved copy stays. */
        LUMI.offline.save(build).then(function (saved) {
          if (!saved && LUMI.offline.active()) {
            if (manual) $('updateStatus').textContent = 'No se pudo bajar. Probá más tarde.';
            return;
          }
          pendingBuild = build;
          if (manual) reloadInto(build, true);
          else applyPendingUpdate();
        });
      } else if (manual) {
        $('updateStatus').textContent = '✓ Ya tenés la última versión (' + LUMI.BUILD + ')';
      }
    }, function () {
      if (manual) $('updateStatus').textContent = 'Sin internet ahora. Probá más tarde.';
    });
  }

  /* ---------------- settings ---------------- */

  function renderToggles() {
    $('btnSound').textContent = S.settings.sound ? '🔊' : '🔇';
    $('btnVoice').textContent = S.settings.voice ? '🗣️' : '🤐';
    $('btnSound').classList.toggle('off', !S.settings.sound);
    $('btnVoice').classList.toggle('off', !S.settings.voice);
    $('btnSay').classList.toggle('hidden', !S.settings.voice || !A.speechOK);
    A.configure(S.settings);
  }

  /* ---------------- wiring ---------------- */

  function init() {
    renderToggles();
    $('buildNo').textContent = LUMI.BUILD + ' · ' + LUMI.RELEASED;

    document.addEventListener('click', function () { A.unlock(); }, true);

    $('btnBack').addEventListener('click', goBack);
    $('btnSound').addEventListener('click', function () {
      S.settings = ST.saveSettings({ sound: !S.settings.sound }); renderToggles(); A.tap();
    });
    $('btnVoice').addEventListener('click', function () {
      S.settings = ST.saveSettings({ voice: !S.settings.voice }); renderToggles(); A.speak('Hello!');
    });

    $('heroRobot').addEventListener('click', function () {
      var line = pick(["Hi! I'm Lumi!", "Beep boop! Let's play!", 'I like you!', 'Ready? Let’s go!']);
      $('heroBubble').textContent = line;
      A.pick(); A.speak(line);
      var r = $('heroRobot').querySelector('.robot');
      if (r) { r.classList.remove('jump'); void r.offsetWidth; r.classList.add('jump'); }
    });

    $('btnWardrobe').addEventListener('click', function () { A.tap(); renderWardrobe(); show('wardrobe'); A.speak('Dress up Lumi!'); });
    $('btnDiploma').addEventListener('click', function () { A.tap(); renderDiploma(); show('diploma'); A.speak('Congratulations!'); });
    $('diplomaName').addEventListener('input', function () {
      S.settings = ST.saveSettings({ name: this.value });
      fitName();
      prepareDiplomaFile();
    });
    $('btnPdf').addEventListener('click', function () { saveDiploma('pdf'); });
    $('btnPng').addEventListener('click', function () { saveDiploma('png'); });
    $('btnUpdate').addEventListener('click', function () { A.tap(); checkForUpdate(true); });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') checkForUpdate(false);
    });

    var resetArmed = false;
    $('btnReset').addEventListener('click', function () {
      if (!resetArmed) {
        resetArmed = true;
        this.textContent = '¿Seguro? Tocá de nuevo para borrar todo';
        var btn = this;
        setTimeout(function () { resetArmed = false; btn.textContent = 'Borrar el progreso'; }, 4000);
        return;
      }
      ST.reset();
      S.settings = ST.getSettings();
      resetArmed = false;
      this.textContent = 'Borrar el progreso';
      renderHome();
    });

    var arrows = $('palette').querySelectorAll('.arrow');
    for (var i = 0; i < arrows.length; i++) {
      arrows[i].addEventListener('click', function () { addBlock(this.dataset.dir); });
    }
    $('btnPlus').addEventListener('click', function () { changeRepeat(1); });
    $('btnMinus').addEventListener('click', function () { changeRepeat(-1); });
    $('btnDelBlock').addEventListener('click', deleteBlock);
    $('btnUndo').addEventListener('click', undo);
    $('btnClear').addEventListener('click', clearAll);
    $('btnGo').addEventListener('click', runProgram);
    $('btnHint').addEventListener('click', showHint);
    $('btnPeek').addEventListener('click', peek);
    $('btnReady').addEventListener('click', ready);
    $('btnSay').addEventListener('click', function () { A.speak(goalSentence().say); });

    $('btnAgain').addEventListener('click', function () {
      closeWin(); A.tap();
      openLevel(S.world.index, S.level.index);
    });
    $('btnNext').addEventListener('click', function () {
      closeWin(); A.tap();
      var to = this.dataset.to;
      if (to === 'next') openLevel(S.world.index, S.level.index + 1);
      else if (to === 'diploma') { renderDiploma(); show('diploma'); A.speak('Congratulations!'); }
      else { renderWorld(); show('world'); }
    });

    /* Keyboard, for grown-ups testing on a laptop. */
    document.addEventListener('keydown', function (e) {
      if (S.screen !== 'play' || e.target.tagName === 'INPUT') return;
      var map = { ArrowUp: 'U', ArrowDown: 'D', ArrowLeft: 'L', ArrowRight: 'R' };
      if (map[e.key]) { e.preventDefault(); addBlock(map[e.key]); }
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); runProgram(); }
      else if (e.key === 'Backspace') { e.preventDefault(); undo(); }
    });

    var resizeTimer = null;
    window.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        if (S.screen === 'play' && !S.running && S.map) {
          renderBoard(); resetRunState();
        }
      }, 200);
    });

    renderHome();
    show('home');
    checkForUpdate(false);
    LUMI.offline.save(LUMI.BUILD).then(function (saved) {
      $('offlineStatus').textContent = saved ? '✈️ Lista para jugar sin internet ✓' : '✈️ Todavía no está lista para jugar sin internet. Abrila de nuevo con wifi.';
    });
  }

  LUMI.ui = { init: init };

})(window.LUMI = window.LUMI || {});
