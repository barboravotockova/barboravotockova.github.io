/**
 * Hlavička portfolia (vlastní skript projektu, ne z kitu):
 *  1. <body> dostane `is-scrolled`, jakmile stránka odroluje z úplného vrchu
 *     (pro styly, které se mají změnit po odrolování).
 *  2. Na úvodní stránce zvýrazní v menu položku sekce, která je právě na obrazovce
 *     (aria-current="location"). Bez JS se nic neskryje ani nerozbije.
 */
(function () {
    'use strict';
    var body = document.body;
    var ticking = false;

    function onScroll() {
        if (ticking) { return; }
        ticking = true;
        window.requestAnimationFrame(function () {
            body.classList.toggle('is-scrolled', window.scrollY > 8);
            ticking = false;
        });
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    var io = null;

    // Přes SiteCore.register: běží po načtení i po každém překreslení obsahu v editoru.
    function initActive() {
    if (io) { io.disconnect(); io = null; }
    if (!('IntersectionObserver' in window)) { return; }
    var links = Array.prototype.slice.call(document.querySelectorAll('#main-nav .main-nav__title[href*="#"]'));
    var map = {};
    links.forEach(function (a) {
        var id = a.getAttribute('href').split('#')[1];
        var sec = id && document.getElementById(id);
        if (sec) { map[id] = { link: a, section: sec }; }
    });
    var ids = Object.keys(map);
    if (!ids.length) { return; }
    var visible = {};

    function update() {
        var current = null;
        // Víc sekcí v pásu najednou: platí ta níž na stránce (ta, do které se právě vjíždí).
        ids.forEach(function (id) { if (visible[id]) { current = id; } });
        ids.forEach(function (id) {
            if (id === current) { map[id].link.setAttribute('aria-current', 'location'); }
            else { map[id].link.removeAttribute('aria-current'); }
        });
    }
    // Sekce je „aktivní“, když protíná pás kolem horní třetiny okna.
    io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) { visible[e.target.id] = e.isIntersecting; });
        update();
    }, { rootMargin: '-30% 0px -60% 0px' });
    ids.forEach(function (id) { io.observe(map[id].section); });
    }

    if (window.SiteCore && window.SiteCore.register) { window.SiteCore.register(initActive); }
    else { initActive(); }
}());

/**
 * Rozbalovací seznam projektů v menu (li[data-nav-flyout] › a.main-nav__title + .nav-flyout).
 *  - Počítač (myš): otevře se po najetí, zavře se s malou prodlevou (přejezd myší do panelu
 *    menu nezavře). Klik na „Projekty“ dál vede na sekci Projekty.
 *  - Klávesnice: otevře se při fokusu na „Projekty“, šipka dolů skočí na první projekt, šipky
 *    nahoru/dolů procházejí seznam, Esc zavře a vrátí fokus na „Projekty“, odchod Tabem zavře.
 *  - Dotyk (bez hoveru): klepnutí na „Projekty“ seznam otevře / zavře, klepnutí vedle zavře.
 * Bez JS se panel ukáže čistě v CSS (:hover / :focus-within).
 */
(function () {
    'use strict';
    var CLOSE_DELAY = 220;
    var canHover = window.matchMedia('(hover: hover) and (pointer: fine)');

    function init() {
        Array.prototype.forEach.call(document.querySelectorAll('[data-nav-flyout]'), setup);
    }

    function setup(li) {
        if (li.classList.contains('is-ready')) { return; }
        var trigger = li.querySelector('.main-nav__title');
        var panel = li.querySelector('.nav-flyout');
        if (!trigger || !panel) { return; }
        var items = Array.prototype.slice.call(panel.querySelectorAll('a'));
        var timer = null;
        var pointerDown = false;

        li.classList.add('is-ready');

        function setOpen(open) {
            clearTimeout(timer);
            if (open === li.classList.contains('is-open')) { return; }
            li.classList.toggle('is-open', open);
            trigger.setAttribute('aria-expanded', open ? 'true' : 'false');
        }

        function closeLater() {
            clearTimeout(timer);
            timer = setTimeout(function () { setOpen(false); }, CLOSE_DELAY);
        }

        // Myš
        li.addEventListener('mouseenter', function () { if (canHover.matches) { setOpen(true); } });
        li.addEventListener('mouseleave', function () {
            if (canHover.matches && !li.contains(document.activeElement)) { closeLater(); }
            else if (canHover.matches) { closeLater(); }
        });

        // Klávesnice: otevřít při fokusu z klávesnice (ne po kliknutí myší)
        trigger.addEventListener('mousedown', function () { pointerDown = true; });
        trigger.addEventListener('touchstart', function () { pointerDown = true; }, { passive: true });
        trigger.addEventListener('focus', function () {
            if (!pointerDown) { setOpen(true); }
            pointerDown = false;
        });
        li.addEventListener('focusout', function (e) {
            if (!e.relatedTarget || !li.contains(e.relatedTarget)) { setOpen(false); }
        });
        li.addEventListener('keydown', function (e) {
            var i = items.indexOf(document.activeElement);
            if (e.key === 'Escape' && li.classList.contains('is-open')) {
                e.preventDefault();
                setOpen(false);
                pointerDown = true;   // návrat fokusu po Esc panel znovu neotevře
                trigger.focus();
            } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setOpen(true);
                items[Math.min(i + 1, items.length - 1)].focus();
            } else if (e.key === 'ArrowUp' && i >= 0) {
                e.preventDefault();
                if (i === 0) { trigger.focus(); } else { items[i - 1].focus(); }
            }
        });

        // Dotyk: klepnutí na „Projekty“ přepíná seznam místo skoku na sekci
        trigger.addEventListener('click', function (e) {
            if (canHover.matches) { setOpen(false); return; }
            e.preventDefault();
            setOpen(!li.classList.contains('is-open'));
        });
        document.addEventListener('click', function (e) {
            if (li.classList.contains('is-open') && !li.contains(e.target)) { setOpen(false); }
        });

        // Po výběru projektu zavřít
        items.forEach(function (a) {
            a.addEventListener('click', function () { setOpen(false); });
        });
    }

    if (window.SiteCore && window.SiteCore.register) { window.SiteCore.register(init); }
    else { init(); }
}());
