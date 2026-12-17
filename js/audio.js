/* ============================================================
   Lumi LDK - sound and voice
   1. speechSynthesis reads the English aloud, so a pre-reader can
      play alone. Same approach (and the same iOS unlock) as
      english-ldk.
   2. Tiny WebAudio blips, no audio files, gentle on purpose.
   ============================================================ */
(function (LUMI) {
  'use strict';

  var settings = { sound: true, voice: true };

  /* ---------------- speech ---------------- */

  var speechOK = 'speechSynthesis' in window;
  var voice = null;
  var unlocked = false;

  function pickVoice() {
    var voices = window.speechSynthesis.getVoices();
    voice = voices.filter(function (v) { return v.lang === 'en-US' && /Samantha|Google US|Aria|Jenny/i.test(v.name); })[0] ||
      voices.filter(function (v) { return v.lang === 'en-US'; })[0] ||
      voices.filter(function (v) { return v.lang && v.lang.indexOf('en') === 0; })[0] || null;
  }

  if (speechOK) {
    pickVoice();
    window.speechSynthesis.onvoiceschanged = pickVoice;
  }

  function speak(text) {
    if (!speechOK || !settings.voice || !text) return;
    window.speechSynthesis.cancel();
    var u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US';
    u.rate = 0.85;
    u.pitch = 1.1;
    if (voice) u.voice = voice;
    window.speechSynthesis.speak(u);
  }

  /* Runs on every tap. iOS only lets sound start from inside a real tap, and it
     can stop the blips later too (locked screen, a call, another app). */
  function unlock() {
    wake(true);
    if (unlocked) return;
    unlocked = true;
    if (speechOK) {
      var primer = new SpeechSynthesisUtterance('');
      primer.volume = 0;
      window.speechSynthesis.speak(primer);
    }
  }

  /* ---------------- blips ---------------- */

  var ctx = null;
  var wasAway = false;

  /* Back from the background, iOS can leave a context that never sounds again.
     The next tap starts a fresh one. */
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') wasAway = true;
  });

  function context() {
    if (ctx && ctx.state !== 'closed') return ctx;
    var Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    try { ctx = new Ctor(); } catch (e) { ctx = null; }
    return ctx;
  }

  /* Any state but "running" is silent. iOS adds its own: "interrupted". */
  function wake(fromTap) {
    if (fromTap && wasAway) {
      wasAway = false;
      if (ctx) {
        try { Promise.resolve(ctx.close()).catch(function () {}); } catch (e) { /* already closed */ }
        ctx = null;
      }
    }
    var ac = context();
    if (!ac || ac.state === 'running') return Promise.resolve();
    try { return Promise.resolve(ac.resume()).catch(function () {}); } catch (e) { return Promise.resolve(); }
  }

  function tone(freq, start, duration, type, gain) {
    var ac = context();
    if (!ac) return;
    var t0 = ac.currentTime + start;
    var osc = ac.createOscillator();
    var amp = ac.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(gain || 0.1, t0 + 0.015);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(amp);
    amp.connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  function play(notes) {
    if (!settings.sound) return;
    var ac = context();
    if (!ac) return;
    function blip() { notes.forEach(function (n) { tone(n[0], n[1], n[2], n[3], n[4]); }); }
    if (ac.state === 'running') { blip(); return; }
    /* Wait for the sound to come back, and drop the blip if it is already late:
       otherwise they pile up and all play at once. */
    var asked = Date.now();
    wake().then(function () {
      if (settings.sound && ctx && ctx.state === 'running' && Date.now() - asked < 400) blip();
    });
  }

  /* Each step climbs a pentatonic scale, so a long program sounds like a tune. */
  var SCALE = [523, 587, 659, 784, 880, 1047, 1175, 1319];

  LUMI.audio = {
    configure: function (s) { settings.sound = s.sound; settings.voice = s.voice; if (!s.voice && speechOK) window.speechSynthesis.cancel(); },
    speechOK: speechOK,
    speak: speak,
    unlock: unlock,
    tap:   function () { play([[740, 0, 0.06, 'sine', 0.05]]); },
    step:  function (i) { play([[SCALE[i % SCALE.length], 0, 0.09, 'triangle', 0.05]]); },
    pick:  function () { play([[880, 0, 0.08, 'sine', 0.09], [1175, 0.07, 0.12, 'sine', 0.08]]); },
    bump:  function () { play([[220, 0, 0.12, 'square', 0.03], [180, 0.08, 0.16, 'square', 0.025]]); },
    nope:  function () { play([[392, 0, 0.12, 'sine', 0.06], [330, 0.1, 0.18, 'sine', 0.05]]); },
    win:   function () {
      play([[523, 0, 0.14, 'sine', 0.1], [659, 0.12, 0.14, 'sine', 0.1],
            [784, 0.24, 0.14, 'sine', 0.1], [1047, 0.36, 0.4, 'sine', 0.11]]);
    }
  };

})(window.LUMI = window.LUMI || {});
