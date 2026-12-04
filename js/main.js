/* Lumi LDK - entry point */
(function (LUMI) {
  'use strict';
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', LUMI.ui.init);
  else LUMI.ui.init();
})(window.LUMI = window.LUMI || {});
