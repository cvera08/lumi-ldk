/* ============================================================
   Lumi LDK - the diploma as a file
   A home-screen web app on iPhone cannot print (window.print does
   nothing there), so the diploma is drawn on a canvas and handed to
   the iOS share sheet as a PDF or a picture: Save to Files, AirDrop,
   WhatsApp, Print, a printer app...

   The PDF is written by hand (one page, one JPEG): no library, works
   offline, and `pdfFromJPEG` is pure so the tests can check it.
   ============================================================ */
(function (LUMI) {
  'use strict';

  var W = 1240, H = 1754;              // A4 at 150 dpi
  var FONT = '"Avenir Next", "Nunito", "Trebuchet MS", Arial, sans-serif';
  var EMOJI = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';

  /* ---------------- PDF (pure) ---------------- */

  function ascii(s) {
    var out = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) out[i] = s.charCodeAt(i) & 0xff;
    return out;
  }

  /** One A4 page with the JPEG filling it. Returns the PDF bytes. */
  function pdfFromJPEG(jpeg, imgW, imgH) {
    var pw = 595.28, ph = 841.89;
    var content = 'q ' + pw + ' 0 0 ' + ph + ' 0 0 cm /Im0 Do Q';
    var parts = [], offsets = [], length = 0;
    function push(bytes) { parts.push(bytes); length += bytes.length; }
    function obj(n, body) { offsets[n] = length; push(ascii(n + ' 0 obj\n' + body + '\nendobj\n')); }

    push(ascii('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n'));
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
    obj(3, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + pw + ' ' + ph + '] ' +
      '/Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>');
    offsets[4] = length;
    push(ascii('4 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + imgW + ' /Height ' + imgH +
      ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpeg.length + ' >>\nstream\n'));
    push(jpeg);
    push(ascii('\nendstream\nendobj\n'));
    obj(5, '<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream');

    var xref = length;
    var table = 'xref\n0 6\n0000000000 65535 f \n';
    for (var i = 1; i <= 5; i++) table += ('0000000000' + offsets[i]).slice(-10) + ' 00000 n \n';
    push(ascii(table + 'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n'));

    var out = new Uint8Array(length), at = 0;
    parts.forEach(function (p) { out.set(p, at); at += p.length; });
    return out;
  }

  function dataURLBytes(url) {
    var bin = atob(url.split(',')[1]);
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  /* ---------------- drawing ---------------- */

  function fitFont(ctx, text, weight, max, min, width, family) {
    var size = max;
    for (; size > min; size -= 2) {
      ctx.font = weight + ' ' + size + 'px ' + (family || FONT);
      if (ctx.measureText(text).width <= width) break;
    }
    ctx.font = weight + ' ' + size + 'px ' + (family || FONT);
    return size;
  }

  function line(ctx, text, y, weight, max, color, min) {
    fitFont(ctx, text, weight, max, min || 24, W - 260);
    ctx.fillStyle = color;
    ctx.fillText(text, W / 2, y);
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  /** An emoji on its own little canvas, repainted with its tint (same colors as the page). */
  function emojiSprite(emoji, px, spec) {
    var c = document.createElement('canvas');
    c.width = c.height = Math.ceil(px * 1.4);
    var g = c.getContext('2d');
    g.font = px + 'px ' + EMOJI;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(emoji, c.width / 2, c.height / 2);
    if (spec) {
      var img = g.getImageData(0, 0, c.width, c.height);
      LUMI.tint.pixels(img.data, spec);
      g.putImageData(img, 0, 0);
    }
    return c;
  }

  function loadImage(src) {
    return new Promise(function (resolve) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { resolve(null); };
      img.src = src;
    });
  }

  /**
   * Draw the diploma. d = { name, colorHex, acc: [ids], stars, maxStars, date }
   * Resolves to a canvas that can always be exported.
   */
  function draw(d) {
    var svg = LUMI.robotSVG(d.colorHex, 'happy');
    return loadImage('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)).then(function (img) {
      var canvas = paint(d, img);
      try { canvas.toDataURL('image/png'); } catch (e) { canvas = paint(d, null); }
      return canvas;
    });
  }

  function paint(d, robotImg) {
    var canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    var ctx = canvas.getContext('2d');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#f5c86a';
    ctx.lineWidth = 10;
    roundRect(ctx, 44, 44, W - 88, H - 88, 56); ctx.stroke();
    ctx.lineWidth = 4;
    roundRect(ctx, 70, 70, W - 140, H - 140, 40); ctx.stroke();

    ctx.font = '72px ' + EMOJI;
    ctx.fillText('⭐ ⭐ ⭐', W / 2, 220);
    line(ctx, 'Congratulations!', 360, '800', 120, '#ff6fb5');
    line(ctx, '¡Felicitaciones!', 450, '700', 64, '#9b6dff');

    /* Lumi, with everything she is wearing (and the crown). */
    var size = 400, rx = (W - size) / 2, ry = 500;
    if (robotImg) ctx.drawImage(robotImg, rx, ry, size, size);
    else { ctx.font = (size * 0.8) + 'px ' + EMOJI; ctx.fillText('🤖', W / 2, ry + size * 0.85); }
    var wearing = [].concat(d.acc || []);
    if (wearing.indexOf('crown') < 0) wearing.push('crown');
    LUMI.ACCESSORIES.forEach(function (a) {
      if (!a.emoji || wearing.indexOf(a.id) < 0) return;
      var p = LUMI.ACC_PLACES[a.at];
      var look = LUMI.accLook(a, d.looks);
      var sprite = emojiSprite((look && look.emoji) || a.emoji, Math.round(p.size * size), look && look.spec);
      ctx.save();
      ctx.translate(rx + p.x * size, ry + p.y * size);
      ctx.rotate(p.rot * Math.PI / 180);
      ctx.drawImage(sprite, -sprite.width / 2, -sprite.height / 2);
      ctx.restore();
    });

    line(ctx, 'This diploma goes to', 1000, '500', 50, '#3d3259');
    line(ctx, d.name || 'Super Programmer', 1130, '800', 116, '#7b4fe0', 40);
    ctx.strokeStyle = '#b388ff';
    ctx.lineWidth = 5;
    ctx.setLineDash([22, 16]);
    ctx.beginPath(); ctx.moveTo(220, 1172); ctx.lineTo(W - 220, 1172); ctx.stroke();
    ctx.setLineDash([]);

    line(ctx, '⭐ Super Programmer 2026 ⭐', 1290, '800', 70, '#7b4fe0');
    line(ctx, 'for helping Lumi through all six worlds', 1390, '500', 48, '#3d3259');
    line(ctx, 'and for a wonderful school year.', 1450, '500', 48, '#3d3259');
    line(ctx, '⭐ ' + d.stars + ' stars of ' + d.maxStars, 1550, '700', 52, '#3d3259');
    line(ctx, d.date, 1630, '500', 44, '#8a7fa3');
    return canvas;
  }

  /* ---------------- files ---------------- */

  function fileName(name, ext) {
    var clean = (name || '').trim().replace(/[^\wÀ-ſ -]/g, '').replace(/\s+/g, '-');
    return 'Lumi-diploma' + (clean ? '-' + clean : '') + '.' + ext;
  }

  /** Synchronous on purpose: iOS only opens the share sheet straight from a tap. */
  function toFile(canvas, kind, name) {
    if (kind === 'pdf') {
      var jpeg = dataURLBytes(canvas.toDataURL('image/jpeg', 0.92));
      return new File([pdfFromJPEG(jpeg, canvas.width, canvas.height)], fileName(name, 'pdf'), { type: 'application/pdf' });
    }
    return new File([dataURLBytes(canvas.toDataURL('image/png'))], fileName(name, 'png'), { type: 'image/png' });
  }

  /** Share sheet where there is one (iPhone), a download everywhere else. */
  function share(file) {
    if (navigator.canShare && navigator.share && navigator.canShare({ files: [file] })) {
      return navigator.share({ files: [file], title: 'Lumi diploma' }).then(function () { return 'shared'; },
        function (e) { return e && e.name === 'AbortError' ? 'cancelled' : download(file); });
    }
    return Promise.resolve(download(file));
  }

  function download(file) {
    var url = URL.createObjectURL(file);
    var a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 30000);
    return 'downloaded';
  }

  LUMI.diploma = { draw: draw, toFile: toFile, share: share, pdfFromJPEG: pdfFromJPEG, fileName: fileName };

})(window.LUMI = window.LUMI || {});
