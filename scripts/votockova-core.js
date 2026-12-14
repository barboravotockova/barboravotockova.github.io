/**
 * SYNCED FROM:  smweb-connection-kit/library/frontend/js/site-core.js (unchanged copy) — do not edit in a project; fix in the connection kit and re-sync
 * LAYER:        PATTERN
 * COPY TO:      public/scripts/votockova-core.js   (load FIRST of the site scripts, `defer`)
 * REPLACE:      BP_LG if the project's large breakpoint is not 992 px; ENTER_ANIMATION_PREFIX
 *               if the header/hero intro keyframes use another name prefix
 * EXPLAINED IN: playbooks/16-motion-and-interactive-components.md (Editor-safe JS contract),
 *               reference/admin-editor-and-login.md §7 (render states and guards)
 *               (scroll lock, intro-class removal, lightbox, re-render wiring)
 *
 * Shared plumbing for every other site module. No dependencies, no bundler, ES5-ish so it runs
 * as a plain deferred <script>. Exposes `window.SiteCore`:
 *
 *   SiteCore.BP_LG                  large breakpoint in px (same value as $bp-lg in SCSS)
 *   SiteCore.isEditor()             a logged-in editor: the admin SPA mounted `#panel`
 *   SiteCore.isEditing()            editing is switched ON: some element is contenteditable
 *   SiteCore.reducedMotion()        prefers-reduced-motion: reduce
 *   SiteCore.register(fn)           run fn on DOMContentLoaded AND after every `re-render`
 *                                   (coalesced to one call per animation frame)
 *   SiteCore.onEditingChange(fn)    fn(isEditing) whenever editing is switched on/off
 *   SiteCore.scrollLock             { lock(), unlock(skipRestore), isLocked() } — iOS-safe
 *
 * WHICH GUARD FOR WHAT (the three render states, reference/admin-editor-and-login.md §7):
 *   - `isEditing()` for in-place effects (motion, autoplay, typewriter, parallax) and for
 *     anything that would fight the cursor. Editing is switched on AFTER load, so watch it with
 *     `onEditingChange` — do not decide once at startup.
 *   - `isEditor()` (#panel) only for modules that REBUILD or MOVE content nodes. #panel exists for
 *     every logged-in editor, even one who is only browsing; guarding effects on it means the
 *     client never sees their own site's motion until they log out.
 *   - Never `body.blurred` — the panel sets it for its sub-pages, not for inline editing.
 *
 * THE `re-render` EVENT (core, resources/admin/Panel.vue):
 *   - dispatched with `window.dispatchEvent(new CustomEvent('re-render'))` after every publish or
 *     cancel, when the panel has rewritten the innerHTML of every intext. It is dispatched on
 *     WINDOW without `bubbles` — a `document` listener never fires and shows no error.
 *   - it is NOT dispatched on page load unless the master's page.js is loaded. A content site
 *     that dropped page.js (playbook 08) must init on DOMContentLoaded AND listen for re-render.
 *     `register()` does both.
 *   - several saves in a row fire it several times; `register()` coalesces them.
 *   - your own AJAX swaps (library/app/ajax-listing) dispatch the same event, so one listener
 *     covers both.
 */
(function () {
    'use strict';

    var BP_LG = 992;

    // Header/hero intro keyframes whose end the intro class waits for (see initEnter below).
    // motion.scss names its hero keyframes `site-enter-*`; name the header's the same way.
    var ENTER_ANIMATION_PREFIX = 'site-enter';

    function isEditor() {
        return !!document.getElementById('panel');
    }

    function isEditing() {
        return !!document.querySelector('[contenteditable="true"]');
    }

    function reducedMotion() {
        return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    }

    function ready(fn) {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', fn);
        } else {
            fn();
        }
    }

    /* ================================================================
     *  register(fn): load + every re-render, coalesced per frame
     * ================================================================ */
    var registered = [];
    var pending = false;

    function runRegistered() {
        pending = false;
        registered.forEach(function (fn) {
            try {
                fn();
            } catch (e) {
                // One broken module must not take the others down.
                if (window.console && console.warn) { console.warn('SiteCore: init failed', e); }
            }
        });
    }

    function register(fn) {
        if (typeof fn !== 'function') { return; }
        registered.push(fn);
        // First run: on DOMContentLoaded (or now, if the DOM is already parsed).
        ready(function () {
            try { fn(); } catch (e) {
                if (window.console && console.warn) { console.warn('SiteCore: init failed', e); }
            }
        });
    }

    // Listener on WINDOW — the panel dispatches there, without bubbles.
    window.addEventListener('re-render', function () {
        if (pending) { return; }
        pending = true;
        window.requestAnimationFrame(runRegistered);
    });

    /* ================================================================
     *  onEditingChange(fn)
     * ----------------------------------------------------------------
     *  The panel sets `contentEditable = true` on each `.sm_intext` when the
     *  editor presses its edit button — long after load, and WITHOUT any
     *  event. A MutationObserver filtered to that one attribute is the only
     *  reliable signal. Callbacks run only on a real flip (off→on, on→off).
     * ================================================================ */
    var editingListeners = [];
    var lastEditing = null;

    function onEditingChange(fn) {
        if (typeof fn !== 'function') { return; }
        editingListeners.push(fn);
        if (lastEditing === null) { lastEditing = isEditing(); }
    }

    if (window.MutationObserver) {
        new MutationObserver(function () {
            var now = isEditing();
            if (now === lastEditing) { return; }
            lastEditing = now;
            editingListeners.forEach(function (fn) {
                try { fn(now); } catch (e) {
                    if (window.console && console.warn) { console.warn('SiteCore: editing listener failed', e); }
                }
            });
        }).observe(document.documentElement, {
            subtree: true,
            attributes: true,
            attributeFilter: ['contenteditable']
        });
    }

    /* ================================================================
     *  Background scroll lock (mobile sheets, full-screen modals)
     * ----------------------------------------------------------------
     *  `overflow: hidden` on <body>/<html> does NOT lock background scroll
     *  in iOS Safari. The page keeps scrolling under the sheet and, after
     *  closing, stays over-scrolled into empty space below the footer. It
     *  does not show in Chromium geometry at all — only in WebKit.
     *
     *  The robust technique: pin the body with `position: fixed`, shifted
     *  by the current scroll, and restore the scroll on unlock. Keep the
     *  `overflow: hidden` CSS as the no-JS / desktop fallback.
     *
     *  Side effect other modules must know: while locked, the document
     *  scrolls to 0 and its height collapses to the viewport. The motion
     *  engine freezes its scroll triggers while `body.style.position` is
     *  `fixed` for exactly this reason.
     * ================================================================ */
    var scrollLock = (function () {
        var saved = 0;
        var locked = false;

        return {
            lock: function () {
                if (locked) { return; }
                saved = window.scrollY || document.documentElement.scrollTop || 0;
                var b = document.body;
                b.style.position = 'fixed';
                b.style.top = (-saved) + 'px';
                b.style.left = '0';
                b.style.right = '0';
                b.style.width = '100%';
                locked = true;
            },
            // `skipRestore` = release the body but do not scroll back. Used when a
            // modal is closed by an in-page anchor: the browser must jump to the
            // anchor, not back to where the modal was opened (the two jumps fight).
            unlock: function (skipRestore) {
                if (!locked) { return; }
                var b = document.body;
                b.style.position = '';
                b.style.top = '';
                b.style.left = '';
                b.style.right = '';
                b.style.width = '';
                if (!b.getAttribute('style')) { b.removeAttribute('style'); }
                locked = false;
                if (!skipRestore) {
                    // Instant, not smooth: the sheet is gone and the page must be
                    // where the visitor left it, not scroll there.
                    var html = document.documentElement;
                    var behavior = html.style.scrollBehavior;
                    html.style.scrollBehavior = 'auto';
                    window.scrollTo(0, saved);
                    html.style.scrollBehavior = behavior;
                }
            },
            isLocked: function () { return locked; }
        };
    }());

    /* ================================================================
     *  Intro class removal (`.js-enter`)
     * ----------------------------------------------------------------
     *  A synchronous inline script in <head> (base.blade.php) adds
     *  `js-enter` to <html> unless reduced motion is on, and drops it after
     *  a 1.5 s safety timeout. CSS keyframes under that class (motion.scss:
     *  `[data-enter]` children; the project's header SCSS) hold the start
     *  state from the very first frame — deferred JS cannot do that.
     *
     *  This removes the class as soon as every intro animation has
     *  finished, so nothing keeps depending on it. It waits for ALL
     *  animations whose name starts with ENTER_ANIMATION_PREFIX — removing
     *  it after the shortest one would cut the others mid-way. An intro
     *  keyframe with another name is not waited for: name them consistently.
     *
     *  Without `document.getAnimations` the safety timeout removes it.
     * ================================================================ */
    function initEnter() {
        var html = document.documentElement;
        if (!html.classList.contains('js-enter')) { return; }
        var drop = function () { html.classList.remove('js-enter'); };

        if (!document.getAnimations) { return; }

        var ours = document.getAnimations().filter(function (a) {
            return typeof a.animationName === 'string' && a.animationName.indexOf(ENTER_ANIMATION_PREFIX) === 0;
        });
        // Deferred scripts can start after the animations already ended.
        if (!ours.length) { drop(); return; }

        var left = ours.length;
        var done = function () {
            left -= 1;
            if (left === 0) { drop(); }
        };
        ours.forEach(function (a) {
            if (a.finished && a.finished.then) { a.finished.then(done, done); } else { done(); }
        });
    }

    /* ================================================================
     *  Lightbox (optional) — native <dialog>
     * ----------------------------------------------------------------
     *  Markup (one dialog per page, in the page template):
     *    <button type="button" data-lightbox data-lightbox-src="/big.jpg"
     *            aria-label="{{ __('Zobrazit fotku na celou obrazovku') }}">…</button>
     *    <dialog class="lightbox" data-lightbox-dialog aria-label="…">
     *      <img data-lightbox-img alt="">
     *      <button type="button" data-lightbox-close aria-label="…">×</button>
     *    </dialog>
     *
     *  The source is taken PREFERABLY from the real <img> next to the trigger
     *  (the photo is often an intext and the client replaces it — an attribute
     *  on the button would point to the old file), `data-lightbox-src` is the
     *  fallback. The alt comes from that photo, never from the button's label
     *  (that is the name of an action, not a description).
     *
     *  Focus trap: with a SINGLE focusable element inside a modal <dialog>,
     *  Tab falls out of it to <body> in Chrome (verified). The keydown
     *  handler cycles focus. Use `a[href]`, not `[href]` — the latter matches
     *  the <use href> of a sprite icon, which never takes focus.
     *
     *  While editing, a click in the photo belongs to the editor, not to the
     *  lightbox.
     * ================================================================ */
    function initLightbox() {
        var dialog = document.querySelector('[data-lightbox-dialog]');
        if (!dialog || typeof dialog.showModal !== 'function') { return; }
        if (dialog.getAttribute('data-lightbox-bound') === '1') { return; }
        dialog.setAttribute('data-lightbox-bound', '1');

        var img = dialog.querySelector('[data-lightbox-img]');
        var close = dialog.querySelector('[data-lightbox-close]');
        var trigger = null;

        function open(btn) {
            var box = btn.parentElement;
            var photo = box ? box.querySelector('img') : null;
            var src = (photo && (photo.currentSrc || photo.getAttribute('src'))) || btn.getAttribute('data-lightbox-src');
            if (!src || !img) { return; }
            trigger = btn;
            img.setAttribute('src', src);
            img.setAttribute('alt', (photo && photo.getAttribute('alt')) || '');
            dialog.showModal();
            if (close) { close.focus(); }
        }

        // Delegated: triggers inside intexts are new nodes after every save.
        document.addEventListener('click', function (e) {
            var btn = e.target.closest ? e.target.closest('[data-lightbox]') : null;
            if (!btn) { return; }
            if (isEditing() || btn.closest('[contenteditable="true"]')) { return; }
            e.preventDefault();
            open(btn);
        });

        if (close) {
            close.addEventListener('click', function () { dialog.close(); });
        }

        // Click on the backdrop: ::backdrop is not an element, the click lands on <dialog>.
        dialog.addEventListener('click', function (e) {
            if (e.target === dialog) { dialog.close(); }
        });

        dialog.addEventListener('keydown', function (e) {
            if (e.key !== 'Tab') { return; }
            var f = dialog.querySelectorAll('button:not([disabled]), a[href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])');
            if (!f.length) { e.preventDefault(); return; }
            var first = f[0];
            var last = f[f.length - 1];
            if (e.shiftKey && document.activeElement === first) {
                e.preventDefault();
                last.focus();
            } else if (!e.shiftKey && document.activeElement === last) {
                e.preventDefault();
                first.focus();
            }
        });

        dialog.addEventListener('close', function () {
            // Drop the big image from memory and avoid flashing the previous one next time.
            if (img) { img.setAttribute('src', ''); }
            if (trigger) {
                trigger.focus({ preventScroll: true });
                trigger = null;
            }
        });
    }

    window.SiteCore = {
        BP_LG: BP_LG,
        isEditor: isEditor,
        isEditing: isEditing,
        reducedMotion: reducedMotion,
        ready: ready,
        register: register,
        onEditingChange: onEditingChange,
        scrollLock: scrollLock
    };

    ready(function () {
        // Intro first: the sooner the class can go, the less anything waits on it.
        initEnter();
        initLightbox();
    });
})();
