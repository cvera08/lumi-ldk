/* ============================================================
   Lumi LDK - emoji confetti (same idea as memory-ldk)
   ============================================================ */
(function (LUMI) {
  'use strict';

  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  LUMI.confetti = function (emojis, count) {
    var layer = document.getElementById('confetti');
    if (!layer || reduced) return;
    for (var i = 0; i < (count || 34); i++) {
      var bit = document.createElement('span');
      bit.className = 'confetti-bit';
      bit.textContent = emojis[Math.floor(Math.random() * emojis.length)];
      bit.style.left = (Math.random() * 100) + '%';
      bit.style.fontSize = (16 + Math.random() * 24) + 'px';
      bit.style.animationDuration = (2.2 + Math.random() * 2.2) + 's';
      bit.style.animationDelay = (Math.random() * 0.9) + 's';
      bit.addEventListener('animationend', function () { this.remove(); });
      layer.appendChild(bit);
    }
  };

  /** A few sparkles right where something was picked up. */
  LUMI.sparkle = function (el, glyph) {
    var layer = document.getElementById('confetti');
    if (!layer || !el || reduced) return;
    var rect = el.getBoundingClientRect();
    for (var i = 0; i < 6; i++) {
      var bit = document.createElement('span');
      bit.className = 'spark-bit';
      bit.textContent = glyph || '✨';
      bit.style.left = (rect.left + rect.width / 2) + 'px';
      bit.style.top = (rect.top + rect.height / 2) + 'px';
      bit.style.setProperty('--dx', (Math.random() * 80 - 40) + 'px');
      bit.style.setProperty('--dy', (-20 - Math.random() * 50) + 'px');
      bit.addEventListener('animationend', function () { this.remove(); });
      layer.appendChild(bit);
    }
  };

})(window.LUMI = window.LUMI || {});
