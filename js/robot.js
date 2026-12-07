/* ============================================================
   Lumi LDK - Lumi herself
   A hand-written SVG: a round robot with a screen for a face.
   Moods (happy / oops) and where she looks are CSS classes on the
   wrapper, so the drawing never has to be rebuilt mid-animation.
   ============================================================ */
(function (LUMI) {
  'use strict';

  /*
   * `standaloneMood` is for drawing Lumi outside the page (the diploma
   * picture): there is no stylesheet there, so the mood goes inside the SVG.
   */
  LUMI.robotSVG = function (hex, standaloneMood) {
    var body = hex || '#b388ff';
    var inlineStyle = standaloneMood === 'happy' ? '<style>.eyes-open,.eyes-oops{display:none}</style>' :
      standaloneMood ? '<style>.eyes-happy,.eyes-oops{display:none}</style>' : '';
    return '' +
      '<svg xmlns="http://www.w3.org/2000/svg" class="robot-svg" viewBox="0 0 100 100" width="400" height="400" aria-hidden="true">' +
        inlineStyle +
        '<line x1="50" y1="9" x2="50" y2="22" stroke="#7a6a9a" stroke-width="4" stroke-linecap="round"/>' +
        '<path class="antenna" d="M50 13 C44 7 41 2 46 0 C48 -1 50 1 50 3 C50 1 52 -1 54 0 C59 2 56 7 50 13Z" fill="#ff6fb5"/>' +
        '<rect x="30" y="73" width="40" height="13" rx="6" fill="' + body + '"/>' +
        '<rect x="30" y="73" width="40" height="13" rx="6" fill="#000" opacity=".12"/>' +
        '<circle cx="37" cy="90" r="6" fill="#6b5b8c"/>' +
        '<circle cx="63" cy="90" r="6" fill="#6b5b8c"/>' +
        '<rect x="12" y="20" width="76" height="56" rx="24" fill="' + body + '"/>' +
        '<rect x="12" y="20" width="76" height="56" rx="24" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="2"/>' +
        '<rect x="22" y="30" width="56" height="35" rx="15" fill="#3d3259"/>' +
        '<g class="eyes-open">' +
          '<ellipse cx="39" cy="45" rx="6.5" ry="7.5" fill="#fff"/>' +
          '<ellipse cx="61" cy="45" rx="6.5" ry="7.5" fill="#fff"/>' +
          '<g class="pupils">' +
            '<circle cx="39" cy="46" r="3.4" fill="#3d3259"/>' +
            '<circle cx="61" cy="46" r="3.4" fill="#3d3259"/>' +
            '<circle cx="40.5" cy="44" r="1.2" fill="#fff"/>' +
            '<circle cx="62.5" cy="44" r="1.2" fill="#fff"/>' +
          '</g>' +
        '</g>' +
        '<g class="eyes-happy" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round">' +
          '<path d="M32 47 Q39 38 46 47"/><path d="M54 47 Q61 38 68 47"/>' +
        '</g>' +
        '<g class="eyes-oops" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round">' +
          '<path d="M33 41 L42 45 L33 49"/><path d="M67 41 L58 45 L67 49"/>' +
        '</g>' +
        '<path class="mouth" d="M44 56 Q50 61 56 56" fill="none" stroke="#ff9fcf" stroke-width="3" stroke-linecap="round"/>' +
        '<circle cx="28" cy="60" r="4.5" fill="#ff9fcf" opacity=".75"/>' +
        '<circle cx="72" cy="60" r="4.5" fill="#ff9fcf" opacity=".75"/>' +
      '</svg>';
  };

  /*
   * Where each accessory sits, as a share of Lumi's width: x, y, size, tilt.
   * styles.css (.at-*) places them the same way on the page; the diploma
   * picture reads this table.
   */
  LUMI.ACC_PLACES = {
    'head-left':  { x: 0.17, y: 0.22, size: 0.26, rot: -22 },
    'head-right': { x: 0.83, y: 0.22, size: 0.26, rot: 20 },
    'top':        { x: 0.50, y: 0.09, size: 0.30, rot: 0 },
    'face':       { x: 0.50, y: 0.44, size: 0.44, rot: 0 },
    'neck':       { x: 0.50, y: 0.79, size: 0.30, rot: 0 },
    'side':       { x: 0.90, y: 0.74, size: 0.26, rot: 0 }
  };

  /** A full Lumi (drawing + everything she is wearing) to drop into any container. */
  LUMI.robotHTML = function (colorId, accIds, extraClass) {
    var color = LUMI.COLORS.filter(function (c) { return c.id === colorId; })[0] || LUMI.COLORS[0];
    var wearing = [].concat(accIds || []);
    var extras = LUMI.ACCESSORIES.filter(function (a) { return a.emoji && wearing.indexOf(a.id) >= 0; })
      .map(function (a) { return '<span class="robot-acc at-' + a.at + '">' + a.emoji + '</span>'; })
      .join('');
    return '<div class="robot ' + (extraClass || '') + '">' + LUMI.robotSVG(color.hex) + extras + '</div>';
  };

})(window.LUMI = window.LUMI || {});
