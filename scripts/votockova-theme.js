/**
 * Přepínač světlého / tmavého režimu (tlačítko [data-theme-toggle] v hlavičce).
 * Bez uložené volby je výchozí tmavý režim (Bára 2026-12-14; dřív podle systému, jinak světlý).
 * Uložená volba (localStorage "theme": "light" | "dark") se zapíše jako data-theme na <html>.
 * aria-pressed na tlačítku = tmavý režim zapnutý.
 */
(function () {
    'use strict';
    var root = document.documentElement;
    var media = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
    var timer = null;

    try {
        var saved = window.localStorage.getItem('theme');
        root.setAttribute('data-theme', saved === 'light' ? 'light' : 'dark');
    } catch (e) { root.setAttribute('data-theme', 'dark'); }

    function isDark() {
        var t = root.getAttribute('data-theme');
        if (t) { return t === 'dark'; }
        return !!(media && media.matches);
    }

    function sync() {
        var buttons = document.querySelectorAll('[data-theme-toggle]');
        for (var i = 0; i < buttons.length; i++) {
            buttons[i].setAttribute('aria-pressed', isDark() ? 'true' : 'false');
        }
    }

    function toggle() {
        var next = isDark() ? 'light' : 'dark';
        root.classList.add('is-theme-switching');
        root.setAttribute('data-theme', next);
        try { window.localStorage.setItem('theme', next); } catch (e) {}
        sync();
        clearTimeout(timer);
        timer = setTimeout(function () { root.classList.remove('is-theme-switching'); }, 400);
        // Lišta hlavičky si znovu změří, co je pod ní (barvy sekcí se změnily).
        window.dispatchEvent(new Event('scroll'));
    }

    // Delegace kliknutí: funguje i po přesunu tlačítka do mobilního menu a po překreslení v editoru.
    document.addEventListener('click', function (e) {
        var btn = e.target.closest && e.target.closest('[data-theme-toggle]');
        if (btn) { toggle(); }
    });
    if (media && media.addEventListener) { media.addEventListener('change', sync); }

    if (window.SiteCore && window.SiteCore.register) { window.SiteCore.register(sync); }
    else { sync(); }
}());
