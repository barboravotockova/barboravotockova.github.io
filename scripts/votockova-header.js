/**
 * SYNCED FROM:  smweb-connection-kit/library/frontend/js/site-header.js (unchanged copy) — do not edit in a project; fix in the connection kit and re-sync
 * LAYER:        PATTERN
 * COPY TO:      public/scripts/votockova-header.js   (after site-core.js, `defer`, in base.blade.php)
 * REPLACE:      the CONFIG selectors below if your header markup differs from
 *               blade/base.blade.php; or define `window.SITE_HEADER_CONFIG = {…}` (merged
 *               shallowly per group) in an inline script before this file
 * EXPLAINED IN: playbooks/05-header-footer-nav.md (Content-site header, header theme, mobile sheet)
 *               initNavToggle, initNavAccordion, initHeaderLayout, initHeaderScroll, initLangSwitch
 *
 * Five header behaviours, each optional (a missing element just switches it off):
 *
 *  1. MENU TOGGLE — button[aria-expanded] toggles the nav panel (`hidden`). Esc and a click
 *     OUTSIDE THE WHOLE HEADER close it (the panel and the pills on it look like one surface; if
 *     only the panel counted, a click on the language pill would close the menu). On phones the
 *     panel is a full-screen sheet: every other child of <body> gets `inert` (not only <main> —
 *     the login modal and the skip link hang off <body> too), the admin `#panel` never does, and
 *     only the `inert` this script set is removed again. The background is pinned with
 *     SiteCore.scrollLock (iOS ignores overflow: hidden).
 *  2. SECOND-LEVEL ACCORDION (phones, panel only) — column titles stay LINKS to their landing
 *     page; a separate chevron button next to each toggles the list. At most one branch open;
 *     the branch of the current page (`a[aria-current]`, `a[data-current-branch]`) opens on every
 *     menu open. `inert` is set on a closing branch IMMEDIATELY, not after the height animation
 *     (otherwise Tab lands in a list that is visually collapsing). Switched by matchMedia
 *     `change`, not a debounced resize (that keeps the mobile variant alive for a whole window
 *     drag).
 *  3. ACTIONS INTO THE SHEET (phones) — the language switch and similar actions are MOVED (not
 *     cloned) into the panel. A clone would duplicate an intext id: two editable places for one
 *     value, and a duplicate key makes publishing fail (reference/admin-editor-and-login.md §6).
 *  4. HEADER THEME UNDER A TRANSPARENT FIXED BAR — sets `is-over-light` / `is-over-dark` on
 *     <body> from what is actually painted UNDER THE LOGO, read live by hit-test in three points
 *     across the logo, LAYER BY LAYER (`elementsFromPoint`), not by walking ancestors (ancestors
 *     returned the page background where a dark photo card lay on top of it):
 *       - the first element with an OPAQUE background colour decides by WCAG luminance — this
 *         recognises untagged dark bands and even a dark card inside a light section;
 *       - a photo (img/video/url() background) cannot be measured: `data-header-theme="dark"` on
 *         an ancestor (a hero with a scrim) says dark, otherwise the result is "photo" (unknown)
 *         and the bar keeps its scrim;
 *       - majority of the three points; a tie or ≥ 2 photo points = unknown.
 *     Live hit-test (no cached ranges): pinned sections, lazy images and AJAX swaps move the
 *     sections after `load`. Done in rAF on scroll.
 *  5. LANGUAGE SWITCH — a disclosure button[aria-expanded] + list[hidden]; Esc and outside click
 *     close it.
 *
 * Optional: `scrim.hideOnScrollDown` toggles a class on <body> by scroll direction (off by default
 * — the origin install removed it after client feedback; keep it only if the design wants it).
 *
 * THE MENU IS RENDERED TWICE (header panel + footer sitemap, same `<x-menu view=…>`): every query
 * here is scoped to the panel (CONFIG.nav) so the footer copy is never touched. Do the same in
 * SCSS: `.main-nav .main-nav__col`, never a bare `.main-nav__col` (playbook 05).
 */
(function () {
    'use strict';

    var CONFIG = {
        bpLg: 992,
        header: '.site-header',                 // OUTER header element (sticky/fixed)
        toggle: '.nav-toggle',
        nav: '#main-nav',
        brand: '.site-header__brand',
        accordion: {
            col: '.main-nav__col',
            title: '.main-nav__title',
            list: '.main-nav__list',
            buttonClass: 'main-nav__branch',
            current: 'a[aria-current], a[data-current-branch]',
            // Chevron drawn inside the generated button (decorative).
            icon: '<svg width="13" height="8" viewBox="0 0 13 8" aria-hidden="true" focusable="false">'
                + '<path d="M1 1l5.5 5.5L12 1" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>'
        },
        actions: {
            element: '.site-header__actions',
            bar: '.site-header__inner',
            slotClass: 'main-nav__actions',
            media: '(max-width: 767.98px)'
        },
        theme: {
            lightClass: 'is-over-light',
            darkClass: 'is-over-dark'
        },
        scrim: {
            hideOnScrollDown: false,
            hiddenClass: 'is-scrim-hidden',
            topZone: 40,                        // near the top the scrim always stays
            delta: 6                            // smaller movement is finger jitter, not intent
        },
        lang: {
            toggle: '.lang-switch__toggle',
            menu: '#lang-menu'
        }
    };

    // Shallow per-group merge of a project override.
    (function merge(over) {
        if (!over) { return; }
        Object.keys(over).forEach(function (k) {
            if (over[k] && typeof over[k] === 'object' && CONFIG[k] && typeof CONFIG[k] === 'object') {
                Object.keys(over[k]).forEach(function (kk) { CONFIG[k][kk] = over[k][kk]; });
            } else {
                CONFIG[k] = over[k];
            }
        });
    }(window.SITE_HEADER_CONFIG));

    function lock() { if (window.SiteCore) { window.SiteCore.scrollLock.lock(); } }
    function unlock() { if (window.SiteCore) { window.SiteCore.scrollLock.unlock(); } }

    function reducedMotion() {
        return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    }

    function onMedia(mq, fn) {
        if (mq.addEventListener) { mq.addEventListener('change', fn); }
        else if (mq.addListener) { mq.addListener(fn); }          // Safari < 14
    }

    /* ================================================================
     *  1. Menu toggle
     * ================================================================ */
    function initNavToggle() {
        var toggle = document.querySelector(CONFIG.toggle);
        var nav = document.querySelector(CONFIG.nav);
        // OUTER header: compared with the children of <body> below — the inner bar never
        // matches and the header itself (with the close button) would become inert.
        var header = document.querySelector(CONFIG.header);
        if (!toggle || !nav) { return; }

        var inerted = [];

        function underSheet() {
            return Array.prototype.filter.call(document.body.children, function (el) {
                if (el === header || el.id === 'panel') { return false; }
                return !/^(SCRIPT|STYLE|NOSCRIPT|LINK|TEMPLATE)$/.test(el.tagName);
            });
        }

        function setOpen(open) {
            toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
            nav.hidden = !open;
            document.body.classList.toggle('nav-open', open);

            // Only on phones is the panel a full-screen sheet.
            var sheet = open && window.innerWidth < CONFIG.bpLg;

            // Remove exactly what WE set — never strip `inert` another script placed.
            inerted.forEach(function (el) { el.removeAttribute('inert'); });
            inerted = [];
            if (sheet) {
                inerted = underSheet().filter(function (el) { return !el.hasAttribute('inert'); });
                inerted.forEach(function (el) { el.setAttribute('inert', ''); });
                lock();
            } else {
                unlock();
            }

            nav.dispatchEvent(new CustomEvent(open ? 'nav-open' : 'nav-close'));
        }

        toggle.addEventListener('click', function () {
            setOpen(toggle.getAttribute('aria-expanded') !== 'true');
        });

        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
                setOpen(false);
                toggle.focus();
            }
        });

        document.addEventListener('click', function (e) {
            if (toggle.getAttribute('aria-expanded') !== 'true') { return; }
            var inside = header ? header.contains(e.target) : (nav.contains(e.target) || toggle.contains(e.target));
            if (!inside) { setOpen(false); }
        });

        // Crossing to desktop with the sheet open: release the lock and inert.
        onMedia(window.matchMedia('(min-width: ' + CONFIG.bpLg + 'px)'), function (mq) {
            if (mq.matches && toggle.getAttribute('aria-expanded') === 'true') { setOpen(true); }
        });
    }

    /* ================================================================
     *  2. Second-level accordion (phones, panel only)
     * ================================================================ */
    function initNavAccordion() {
        var nav = document.querySelector(CONFIG.nav);
        var A = CONFIG.accordion;
        if (!nav) { return; }

        var branches = [];
        var n = 0;
        Array.prototype.forEach.call(nav.querySelectorAll(A.col), function (col) {
            var title = col.querySelector(A.title);
            var list = col.querySelector(A.list);
            if (!title || !list || !list.querySelector('li')) { return; }     // parent without children = plain link
            n += 1;
            if (!list.id) { list.id = 'main-nav-branch-' + n; }
            branches.push({ title: title, list: list, btn: null, end: null });
        });
        if (!branches.length) { return; }

        function animate(b, open) {
            var list = b.list;
            if (b.end) { list.removeEventListener('transitionend', b.end); b.end = null; }

            if (reducedMotion()) {
                list.hidden = !open;
                if (open) { list.removeAttribute('inert'); } else { list.setAttribute('inert', ''); }
                list.style.height = '';
                return;
            }
            if (open) {
                list.hidden = false;
                list.removeAttribute('inert');
                list.style.height = '0px';
            } else {
                // inert NOW — `hidden` only lands after the animation.
                list.setAttribute('inert', '');
                list.style.height = list.scrollHeight + 'px';
            }
            void list.offsetHeight;             // force reflow so both heights are not merged
            list.style.height = open ? (list.scrollHeight + 'px') : '0px';

            b.end = function (e) {
                if (e.propertyName !== 'height') { return; }
                list.removeEventListener('transitionend', b.end);
                b.end = null;
                list.style.height = '';
                if (!list.getAttribute('style')) { list.removeAttribute('style'); }
                if (!open) { list.hidden = true; }
            };
            list.addEventListener('transitionend', b.end);
        }

        function toggle(b, open) {
            if (open) {
                branches.forEach(function (o) {
                    if (o !== b && o.btn && o.btn.getAttribute('aria-expanded') === 'true') {
                        o.btn.setAttribute('aria-expanded', 'false');
                        animate(o, false);
                    }
                });
            }
            b.btn.setAttribute('aria-expanded', open ? 'true' : 'false');
            animate(b, open);
        }

        // On EVERY open: show the current page's branch (the visitor may have opened another one).
        function align() {
            branches.forEach(function (b) {
                if (!b.btn) { return; }
                var here = !!b.list.querySelector(A.current);
                if ((b.btn.getAttribute('aria-expanded') === 'true') === here) { return; }
                b.btn.setAttribute('aria-expanded', here ? 'true' : 'false');
                b.list.hidden = !here;
                b.list.style.height = '';
                if (here) { b.list.removeAttribute('inert'); } else { b.list.setAttribute('inert', ''); }
            });
        }
        nav.addEventListener('nav-open', align);

        function enable() {
            branches.forEach(function (b) {
                if (b.btn) { return; }
                var btn = document.createElement('button');
                btn.type = 'button';
                btn.className = A.buttonClass;
                btn.innerHTML = A.icon;
                btn.setAttribute('aria-controls', b.list.id);
                // Accessible name = the column title; four identical chevrons otherwise.
                btn.setAttribute('aria-label', b.title.textContent.trim());
                var here = !!b.list.querySelector(A.current);
                btn.setAttribute('aria-expanded', here ? 'true' : 'false');
                b.list.hidden = !here;
                if (!here) { b.list.setAttribute('inert', ''); }
                btn.addEventListener('click', function () {
                    toggle(b, btn.getAttribute('aria-expanded') !== 'true');
                });
                b.title.parentNode.insertBefore(btn, b.title.nextSibling);
                b.btn = btn;
            });
            nav.classList.add('has-branches');
        }

        function disable() {
            branches.forEach(function (b) {
                if (b.end) { b.list.removeEventListener('transitionend', b.end); b.end = null; }
                if (b.btn) { b.btn.parentNode.removeChild(b.btn); b.btn = null; }
                b.list.hidden = false;
                b.list.removeAttribute('inert');
                b.list.style.height = '';
            });
            nav.classList.remove('has-branches');
        }

        var mq = window.matchMedia('(max-width: ' + (CONFIG.bpLg - 0.02) + 'px)');
        function sync() { if (mq.matches) { enable(); } else { disable(); } }
        sync();
        onMedia(mq, sync);
    }

    /* ================================================================
     *  3. Header actions into the sheet on phones (MOVE, never clone)
     * ================================================================ */
    function initHeaderLayout() {
        var C = CONFIG.actions;
        var actions = document.querySelector(C.element);
        var bar = document.querySelector(C.bar);
        var nav = document.querySelector(CONFIG.nav);
        if (!actions || !bar || !nav) { return; }

        var slot = document.createElement('div');
        slot.className = C.slotClass;
        nav.appendChild(slot);

        var mq = window.matchMedia(C.media);
        function place() {
            var target = mq.matches ? slot : bar;
            if (actions.parentNode !== target) { target.appendChild(actions); }
        }
        onMedia(mq, place);
        place();
    }

    /* ================================================================
     *  4. Header theme from what is under the logo (+ optional scrim)
     * ================================================================ */
    function initHeaderTheme() {
        var header = document.querySelector(CONFIG.header);
        if (!header) { return; }
        var T = CONFIG.theme;
        var S = CONFIG.scrim;
        var body = document.body;
        var lastY = window.scrollY;
        var ticking = false;

        // WCAG relative luminance (0 = black … 1 = white).
        function luminance(r, g, b) {
            function lin(v) {
                v /= 255;
                return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
            }
            return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
        }

        // Theme from a computed background colour, or null when (almost) transparent.
        function colorTheme(css) {
            var m = /rgba?\(([^)]+)\)/.exec(css || '');
            if (!m) { return null; }
            var p = m[1].split(',');
            var a = p.length > 3 ? parseFloat(p[3]) : 1;
            if (isNaN(a) || a < 0.5) { return null; }
            return luminance(parseFloat(p[0]), parseFloat(p[1]), parseFloat(p[2])) < 0.5 ? 'dark' : 'light';
        }

        // What an element really paints: 'dark' | 'light' (opaque colour), 'photo', or null.
        // An opaque colour wins over an image on the same element (a dark band with a decorative
        // background-image is still measurably dark). Gradients are NOT photos: scrims are
        // pointer-events:none and never reach the hit-test anyway.
        function paints(el) {
            if (!el || el.nodeType !== 1) { return null; }
            var cs = window.getComputedStyle(el);
            if (cs.visibility === 'hidden' || cs.opacity === '0') { return null; }
            var c = colorTheme(cs.backgroundColor);
            if (c) { return c; }
            if (el.tagName === 'IMG' || el.tagName === 'VIDEO' || (cs.backgroundImage && cs.backgroundImage.indexOf('url(') !== -1)) {
                return 'photo';
            }
            return null;
        }

        function themeAt(x, y) {
            var stack = document.elementsFromPoint(x, y);     // topmost first = what is visible
            for (var i = 0; i < stack.length; i++) {
                var el = stack[i];
                if (el.closest && el.closest(CONFIG.header)) { continue; }
                var p = paints(el);
                if (p === 'photo') {
                    // A photo's brightness cannot be read. Trust an ancestor's tag only when it says
                    // dark (a hero with a scrim); `light` on a section says nothing about a photo
                    // INSIDE it (an article card).
                    var tagged = el.closest('[data-header-theme]');
                    return (tagged && tagged.getAttribute('data-header-theme') === 'dark') ? 'dark' : 'photo';
                }
                if (p) { return p; }
            }
            return 'light';
        }

        // Under the LOGO (what must stay legible), three points across it.
        function themeUnderBar() {
            var y = header.offsetHeight / 2;
            var brand = header.querySelector(CONFIG.brand);
            var r = brand && brand.getBoundingClientRect();
            var xs = (r && r.width > 8)
                ? [r.left + 2, (r.left + r.right) / 2, r.right - 2]
                : [(window.innerWidth || document.documentElement.clientWidth) / 2];
            var dark = 0, light = 0, photo = 0;
            xs.forEach(function (x) {
                var t = themeAt(x, y);
                if (t === 'photo') { photo++; } else if (t === 'dark') { dark++; } else { light++; }
            });
            if (photo >= 2) { return 'photo'; }
            if (dark > light) { return 'dark'; }
            if (light > dark) { return 'light'; }
            return 'photo';
        }

        function apply() {
            ticking = false;
            var y = window.scrollY;
            var theme = themeUnderBar();
            var isDark = theme !== 'light';             // unknown (photo) → light elements + scrim
            body.classList.toggle(T.lightClass, !isDark);
            body.classList.toggle(T.darkClass, isDark);

            if (S.hideOnScrollDown) {
                var diff = y - lastY;
                if (y <= S.topZone || theme === 'photo') {
                    body.classList.remove(S.hiddenClass);  // unknown background: keep the scrim
                } else if (Math.abs(diff) > S.delta && !body.classList.contains('nav-open')) {
                    body.classList.toggle(S.hiddenClass, diff > 0);
                }
            }
            lastY = y;
        }

        function schedule() {
            if (!ticking) {
                ticking = true;
                window.requestAnimationFrame(apply);
            }
        }

        window.addEventListener('scroll', schedule, { passive: true });
        window.addEventListener('resize', schedule, { passive: true });
        window.addEventListener('load', schedule);
        window.addEventListener('re-render', schedule);
        apply();
    }

    /* ================================================================
     *  5. Language switch (disclosure)
     * ================================================================ */
    function initLangSwitch() {
        var toggle = document.querySelector(CONFIG.lang.toggle);
        var menu = document.querySelector(CONFIG.lang.menu);
        if (!toggle || !menu) { return; }

        function setOpen(open) {
            toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
            menu.hidden = !open;
        }
        toggle.addEventListener('click', function () {
            setOpen(toggle.getAttribute('aria-expanded') !== 'true');
        });
        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
                setOpen(false);
                toggle.focus();
            }
        });
        document.addEventListener('click', function (e) {
            if (toggle.getAttribute('aria-expanded') === 'true' && !menu.contains(e.target) && !toggle.contains(e.target)) {
                setOpen(false);
            }
        });
    }

    function init() {
        // Layout BEFORE the accordion: it moves nodes into the panel.
        initHeaderLayout();
        initNavToggle();
        initNavAccordion();
        initHeaderTheme();
        initLangSwitch();
    }

    // Header chrome is not intext content: bind once, no re-render re-init needed.
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
