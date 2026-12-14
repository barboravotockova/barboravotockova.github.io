/**
 * Služby (rozbalovací řádky <details name="sluzby">): když se otevře nabídka pod jinou
 * otevřenou, ta horní se zavře a stránka by „vystřelila“ nahoru (obsah nad řádkem zmizí).
 * Tady se řádek, na který člověk klikl, drží na stejném místě obrazovky,
 * dokud nedoběhne animace zavírání (Bára 2026-12-14).
 */
(function () {
    'use strict';
    var hold = null;

    document.addEventListener('click', function (e) {
        var toggle = e.target.closest && e.target.closest('.service__toggle');
        if (!toggle) { return; }
        var row = toggle.closest('.service');
        if (!row) { return; }
        var top = row.getBoundingClientRect().top;
        var until = performance.now() + 700;
        if (hold) { cancelAnimationFrame(hold); }
        (function keep() {
            var diff = row.getBoundingClientRect().top - top;
            if (Math.abs(diff) > 0.5) { window.scrollBy(0, diff); }
            if (performance.now() < until) { hold = requestAnimationFrame(keep); } else { hold = null; }
        }());
    }, true);
}());
