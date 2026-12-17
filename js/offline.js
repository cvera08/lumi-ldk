/* Lumi LDK - playing without internet
   Saves a build on the device through sw.js. Off on "localhost", so edits show
   up right away while developing; use 127.0.0.1 to try it. */
(function (LUMI) {
  'use strict';

  var supported = 'serviceWorker' in navigator && 'caches' in window &&
    window.location.hostname !== 'localhost';

  /* index.html is saved last, so if it is there everything is. */
  function has(build) {
    return window.caches.match('index.html', { cacheName: 'lumi-ldk-' + build }).then(function (hit) { return !!hit; });
  }

  function complete(build, worker) {
    return has(build).then(function (yes) {
      if (yes) return true;
      return new Promise(function (resolve) {
        var line = new MessageChannel();
        line.port1.onmessage = function (e) { resolve(e.data); };
        setTimeout(function () { resolve(false); }, 20000);
        worker.postMessage('save', [line.port2]);
      }).then(function (ok) { return ok && has(build); });
    });
  }

  /** Resolves true once that whole build is saved and in charge. Never rejects. */
  function save(build) {
    if (!supported) return Promise.resolve(false);
    return navigator.serviceWorker.register('sw.js?v=' + build).then(function (reg) {
      var worker = [reg.installing, reg.waiting, reg.active].filter(function (w) {
        return w && w.scriptURL.split('?v=')[1] === String(build);
      })[0];
      if (!worker) return false;
      return new Promise(function (resolve) {
        function look() {
          if (worker.state === 'activated') resolve(true);
          else if (worker.state === 'redundant') resolve(false);
        }
        worker.addEventListener('statechange', look);
        look();
      }).then(function (ok) { return ok && complete(build, worker); });
    }).catch(function () { return false; });
  }

  LUMI.offline = {
    save: save,
    /** True when this page came from the saved copy. */
    active: function () { return supported && !!navigator.serviceWorker.controller; }
  };

})(window.LUMI = window.LUMI || {});
