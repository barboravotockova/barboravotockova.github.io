/**
 * SYNCED FROM:  smweb-connection-kit/library/frontend/js/site-motion.js (unchanged copy) — do not edit in a project; fix in the connection kit and re-sync
 * LAYER:        PATTERN
 * COPY TO:      public/scripts/votockova-motion.js   (base.blade.php, `defer`, AFTER
 *               /vendor/gsap/gsap.min.js and /vendor/gsap/ScrollTrigger.min.js — see
 *               library/frontend/vendor-notes.md; GSAP is not shipped by the kit)
 * REPLACE:      SITE_MOTION_CONFIG (define `window.SITE_MOTION_CONFIG = {…}` in an inline script
 *               before this file, or edit DEFAULTS): the project's "foreign" selectors (elements
 *               owned by other scripts), tempo, story selectors. BP_LG if not 992.
 * EXPLAINED IN: playbooks/16-motion-and-interactive-components.md (One motion engine),
 *               scss/motion.scss (the CSS bridge), library/tools/motion-check.js (the audit)
 *
 * ONE SHARED MOTION ENGINE for the whole site (GSAP 3 + ScrollTrigger). Page builders never write
 * motion JS: they put an attribute on a TEMPLATE element (never inside intext content — intexts
 * are classless and editor-owned) and this engine serves it. Same element type = same attribute
 * everywhere on the site.
 *
 * ── FOUR INVARIANTS (each was broken once on a real install before it was written down) ──────
 *  1. NO JS = EVERYTHING VISIBLE. There is NO initial hidden state in CSS. The engine hides an
 *     element itself, per element, and only if the element is ENTIRELY BELOW THE FOLD when the
 *     engine builds. What is visible even by a pixel is never hidden, so a slow phone (script ready
 *     ~0.5 s after first paint) never blinks content away. Do not gate a hidden state on
 *     `@media (scripting: enabled)`: with a 404 on the script, half the page stays blank forever.
 *  2. THE END STATE IS THE STATIC PAGE. A finished reveal removes its marker attribute and inline
 *     variables. Scroll-linked effects rest at 0 where the frame is CENTRED in the viewport (drive-
 *     off: at the top of the page) and remove variable AND marker at rest and off-screen — even
 *     `translate: 0 0px` promotes a layer and changes rasterisation, so the page at rest must be
 *     bit-identical to the page without the engine. Values under 0.05 px count as rest.
 *  3. NO LAYOUT SHIFT. Only `opacity` and a vertical `translate` are animated — never height,
 *     margin, top or display. CLS is 0 by construction.
 *  4. ONE PROPERTY, ONE SYSTEM. The engine never writes `transform`/`translate`/`opacity` directly:
 *     it sets `--motion-o` / `--motion-y`, which motion.scss composes. Otherwise a running CSS
 *     @keyframes on the same element silently overrides the script, and GSAP's `translate: none`
 *     erases your own `translate: 0 var(--x)`. The engine CHECKS it: a target that already has its
 *     own translate, opacity < 1, an opacity/translate transition or a running animation on them
 *     in the stylesheet is skipped, with the reason in the audit.
 *
 * ── VOCABULARY (the API; keep it identical in motion.scss and tools/motion-check.js) ─────────
 *  data-motion="reveal"          one-off reveal on scroll: opacity 0 → 1 and a 10 px rise
 *                                (8 px below BP_LG), 0.56 s, `sine.out`, trigger `top 90%`.
 *                                Section heads, CTA rows, standalone blocks, panels.
 *  data-motion="stagger"         the same for ITEMS SIDE BY SIDE: targets are the element's DIRECT
 *                                CHILDREN (cards, <li>). On desktop they are phased 0.1 s apart by
 *                                their order IN THE VISUAL ROW (a row = items whose vertical ranges
 *                                overlap — vertically centred logos of different heights are one
 *                                row); a multi-row grid restarts the phase on each row; items
 *                                stacked vertically are phased by the scroll itself. Only items
 *                                that actually reveal count (a neighbour already visible delays
 *                                nobody). The whole row spreads over at most 0.3 s. No phasing on
 *                                phones.
 *  data-motion-items="<css>"     (with reveal / stagger) targets are descendants matching the
 *                                selector (`:scope > .sm_intext > *`) instead of the element or its
 *                                children. The attribute cannot go on <x-intext> itself; this is
 *                                how an intext's content is revealed without adding a wrapper.
 *  data-motion-delay="0.1"       (with reveal / stagger) a fixed group delay in seconds (× TEMPO).
 *                                Only where scroll does not phase by itself (two triggers < ~60 px
 *                                apart vertically).
 *  data-motion="drive-off"       hero content drifts up (−48 px, −32 px on phones) and fades
 *                                (opacity 1 − 0.55·p²) from `top top` to `bottom top` of its frame.
 *                                p = 0 at the top of the page = pixel-identical static state. Goes
 *                                on the hero's CONTENT wrapper, never on the photo.
 *  data-motion="parallax"        decoration moves by a·(1 − 2p) through the frame (`top bottom` →
 *                                `bottom top`), rest 0 = frame centred. Amplitude
 *                                `data-motion-amp` (desktop, default 10 px) and
 *                                `data-motion-amp-sm` (below BP_LG, default 6 px). If the frame is
 *                                visible when the engine builds, the parallax starts only after the
 *                                frame has left the viewport once — decoration never jumps in view.
 *  data-motion-frame             (with drive-off / parallax) the ancestor whose passage through the
 *                                viewport drives p. Default: nearest section/header/footer, else
 *                                the parent.
 *  data-motion="story" + data-motion-story="photo|text|button"
 *                                OPTIONAL module (a block below that you may delete): floating
 *                                photos of a "brand story" section move with the scroll at per-photo
 *                                amplitudes, capped by the real free space to the nearest text /
 *                                button / claim so they never slide under copy.
 *  data-enter                    PURE CSS (motion.scss), not this file: the first-screen intro of the
 *                                element's DIRECT CHILDREN on page load, under the `.js-enter` class
 *                                that a synchronous <head> script sets (base.blade.php). Hero content
 *                                only. The element itself does not move, so it may also carry
 *                                data-motion="drive-off". The hero heading is an LCP candidate —
 *                                that is why it is a CSS intro and never a JS reveal.
 *
 *  Runtime marker (set by the engine only while something moves, removed afterwards):
 *  data-motion-active="reveal|drive-off|shift"
 *      The DECLARATION (`data-motion`) and the RUNTIME MARKER (`data-motion-active`) are two
 *      different attributes on purpose — one attribute for both would collide.
 *
 * ── DELIBERATELY NOT ANIMATED ────────────────────────────────────────────────────────────────
 *  - Hero photos (inset: 0 inside overflow: hidden — no vertical reserve; moving them uncovers the
 *    background, scaling them re-frames the design).
 *  - The hero heading from JS (LCP) — CSS intro only.
 *  - Header and footer (chrome).
 *  - ELEMENTS OWNED BY OTHER SCRIPTS: slider tracks and cards, stacks, modal content, AJAX listing
 *    containers (its cards may animate), hotspots, lightboxes. At most the outer wrapper that
 *    script neither transforms nor hides. The engine enforces it with CONFIG.foreignInside /
 *    foreignWrap / foreignContains.
 *  - <dialog> content, [hidden], zero-size elements.
 *
 * ── EDITOR CONTRACT ─────────────────────────────────────────────────────────────────────────
 *  The engine switches OFF while any element is [contenteditable="true"] (watched by a
 *  MutationObserver, editing is switched on after load) and under prefers-reduced-motion. NOT on
 *  `#panel`: #panel exists for every logged-in editor, even one who is only browsing, and the
 *  client would never see their own site's motion until logging out (CONFIG.watchPanel flips
 *  that). The engine never writes into intext content: variables go on template wrappers, and even
 *  on `.sm_intext` the admin saves `editor.getContent()` (inner HTML), not the style attribute.
 *
 * ── AUDIT ───────────────────────────────────────────────────────────────────────────────────
 *  `window.siteMotion.audit()` returns { active, declarations, items: [{ element, status }] }: what
 *  the LAST build did with every declared element, including why it skipped one. Nothing calls it
 *  on the site; library/tools/motion-check.js does.
 */
(function () {
    'use strict';

    /* ================================================================
     *  CONFIGURATION — project-specific parts, overridable from
     *  window.SITE_MOTION_CONFIG (shallow merge).
     * ================================================================ */
    var DEFAULTS = {
        // Same breakpoint as $bp-lg in SCSS.
        bpLg: 992,

        // TEMPO — the ONE regulator: multiplies every duration, stagger step and group delay
        // (everything in seconds). Distances (px) stay. "One fifth slower" = 1.2, nothing else.
        // CEILING ~1.2: measured on a real install (scroll 1000 px/s, third card of a row of three),
        // at 1.35 the last card of a row finished above the top of the viewport. For much slower
        // motion move `revealStart` earlier too, do not raise only this.
        tempo: 1,

        // An element is (or is inside) something another script owns → never a target.
        // Kit modules: slider tracks, selects, dialogs, lightbox. Add the project's own
        // (stacks, cross-fade sliders, typewriters, tab panels, maps, hotspot tips…).
        foreignInside: '[data-slider-track], [data-select], [data-lightbox-dialog], dialog',
        // The element must not BE one of these (its content may animate: listing cards).
        foreignWrap: '[data-listing], #listing',
        // The element must not CONTAIN one of these (position computed from its geometry).
        foreignContains: '',

        // Guard on #panel too (a logged-in editor never sees motion). Default off — see header.
        watchPanel: false,

        // Optional story module: the claim (measured by glyphs, not by line box).
        storyClaim: '[data-story-claim]'
    };

    var CONFIG = (function (over) {
        var c = {};
        Object.keys(DEFAULTS).forEach(function (k) { c[k] = DEFAULTS[k]; });
        if (over && typeof over === 'object') {
            Object.keys(over).forEach(function (k) { c[k] = over[k]; });
        }
        return c;
    }(window.SITE_MOTION_CONFIG));

    var BP_LG = CONFIG.bpLg;
    var TEMPO = CONFIG.tempo;

    /* ================================================================
     *  REVEAL TIMING — all numbers in one place (measured, see notes)
     * ----------------------------------------------------------------
     *  "Gentler, slower" is bought with the CURVE, not the duration.
     *  Measured on GSAP 3.15 (`gsap.parseEase`; t50/t90 = share of the
     *  duration at which 50/90 % of the fade is done):
     *      power2.out  t50 0.206  t90 0.536
     *      power1.out  t50 0.293  t90 0.684
     *      sine.out    t50 0.333  t90 0.713
     *      sine.inOut  t50 0.500  t90 0.795
     *  Raising only the duration of a power2.out fade moved its perceived
     *  midpoint by 22 ms (nothing); sine.out moves it ~60 % later and
     *  halves the peak speed. inOut curves have a dead head (the element
     *  starts after you scrolled past it) — avoid them for reveals.
     *  CSS twin of sine.out: cubic-bezier(0.61, 1, 0.88, 1) ($ease-reveal).
     *
     *  ⚠️ TRAP: GSAP silently replaces an UNKNOWN ease name with
     *  power1.out. Check the name resolves (gsap.parseEase) after a change.
     * ================================================================ */
    var REVEAL_DURATION = 0.56;     // same value as $dur-reveal in SCSS; move both together
    var REVEAL_EASE = 'sine.out';
    var REVEAL_STEP_LG = 0.1;       // stagger step on desktop; the most expensive budget item
    var REVEAL_STEP_SM = 0;         // no phasing on phones: rows are vertical or off-screen
    var REVEAL_SPREAD_MAX = 0.3;    // cap of a whole row's phasing (7 logos would take 0.6 s)
    var ROW_OVERLAP = 1;            // px of vertical overlap that makes two items one row
    var REVEAL_SHIFT_LG = 10;       // rise in px; shorter path = gentler at the same duration
    var REVEAL_SHIFT_SM = 8;

    /* ----------------------------------------------------------------
     *  ⚠️ REVEAL_START AND REVEAL_THRESHOLD ARE A PAIR.
     *  Threshold 1.0 = "hide only what is ENTIRELY below the fold at
     *  build time" — invariant 1 by construction. If the threshold were
     *  0.9 with the trigger at 90 %, an element right at the edge would be
     *  PAST its trigger at build time and fire at once at the bottom edge,
     *  silently: nobody would ever see it animate. The 10 % gap gives every
     *  hidden element ≥ 84–90 px of scroll before it starts.
     *
     *  BUDGET: the trigger fires when the element's top is at start·H; from
     *  then it has start·H / scroll-speed seconds before its top leaves the
     *  screen. A row of n costs step·(n−1) + duration·t90. At 1440×900,
     *  90 % = 810 px = 0.81 s at 1000 px/s; a row of three costs 0.60 s.
     *  Measured on a real install: model 23 % reserve, measured 20 %.
     * ---------------------------------------------------------------- */
    var REVEAL_START = 'top 90%';
    var REVEAL_THRESHOLD = 1;

    // DRIVE-OFF: opacity falls QUADRATICALLY (p·p) — linear lost 6 % after one wheel click while
    // the claim was still being read. The rise stays linear (sits on the finger 1:1, no scrub).
    var DRIVEOFF_SHIFT_LG = -48;
    var DRIVEOFF_SHIFT_SM = -32;
    var DRIVEOFF_FADE = 0.55;

    // PARALLAX defaults: decoration is the largest surface in a section; the faster it moves, the
    // more it pulls attention from the text.
    var PARALLAX_AMP_LG = 10;
    var PARALLAX_AMP_SM = 6;

    /* ================================================================
     *  Building blocks
     * ================================================================ */
    var gsap = null;
    var ScrollTrigger = null;
    var ctx = null;
    var touched = [];      // nodes whose attributes/variables we wrote
    var triggers = [];     // our own triggers — frozen during a scroll lock
    var targets = [];      // reveal/drive-off targets of this build (nesting check)
    var log = [];          // audit
    var heightAtBuild = 0;

    function width() { return window.innerWidth || document.documentElement.clientWidth; }

    function all(sel, root) {
        return Array.prototype.slice.call((root || document).querySelectorAll(sel));
    }

    function describe(el) {
        var s = el.tagName.toLowerCase();
        if (el.id) { s += '#' + el.id; }
        if (el.classList.length) { s += '.' + Array.prototype.slice.call(el.classList).join('.'); }
        return s;
    }

    function note(el, state) { log.push({ el: el, state: state }); }

    // A hundredth of a pixel still makes the browser resample the element (measured on a real
    // install: 0.01 px changed 13.6 % of a section's pixels). Rest = the variable REMOVED.
    function setY(el, v) {
        if (v === null || (v > -0.05 && v < 0.05)) { el.style.removeProperty('--motion-y'); }
        else { el.style.setProperty('--motion-y', v.toFixed(2) + 'px'); }
    }

    function setO(el, o) {
        if (o === null || o > 0.999) { el.style.removeProperty('--motion-o'); }
        else { el.style.setProperty('--motion-o', o.toFixed(3)); }
    }

    /**
     * The element that has a REAL box. A visitor's intext is `display: contents` (intext.scss), so
     * getBoundingClientRect() returns zeros: "is it below the fold" would say "already visible"
     * (top 0) and the trigger would sit above the page start and fire at load. Search BREADTH-
     * FIRST, several levels (a wrapper that is itself display:contents below a breakpoint, whose
     * children are intexts, needs two levels) — the shallowest real box wins, so the trigger never
     * dives into an inner detail of the block.
     */
    function box(el) {
        var r = el.getBoundingClientRect();
        if (r.width || r.height) { return el; }
        var queue = Array.prototype.slice.call(el.children);
        while (queue.length) {
            var n = queue.shift();
            var rn = n.getBoundingClientRect();
            if (rn.width || rn.height) { return n; }
            queue.push.apply(queue, Array.prototype.slice.call(n.children));
        }
        return el;
    }

    // Not rendered at this width (itself or an ancestor display:none). display:contents has no box
    // ever; it is "not rendered" only when none of its children is.
    function notRendered(el) {
        if (el.getClientRects().length) { return false; }
        if (getComputedStyle(el).display !== 'contents') { return true; }
        for (var i = 0; i < el.children.length; i++) {
            if (!notRendered(el.children[i])) { return false; }
        }
        return true;
    }

    /**
     * Where opacity CAN be painted. A display:contents element has no box: the variable would be
     * in the DOM but change nothing. `.sm_intext` is handled by the bridge in motion.scss (the
     * variable is forwarded to its children) — touching its children here too would multiply the
     * opacity (0.5 × 0.5). For any other box-less wrapper, paint on its children (one tween, same
     * delay for all of them).
     */
    function paintTargets(el) {
        var r = el.getBoundingClientRect();
        if (r.width || r.height) { return [el]; }
        if (el.classList.contains('sm_intext')) { return [el]; }
        return Array.prototype.slice.call(el.children);
    }

    // Nodes where the value is actually rendered (for the stylesheet check).
    function rendered(el) {
        if (el.classList.contains('sm_intext') && !el.hasAttribute('data-name')) {
            return Array.prototype.slice.call(el.children);
        }
        return [el];
    }

    /**
     * Invariant 4 as a CHECK, not discipline. Returns why the element must NOT get motion, or null.
     *  - own translate in the stylesheet (the bridge would overwrite a centring translate: -50%),
     *  - own opacity < 1 (reveal/drive-off would force 1, cleanup would jump back),
     *  - a CSS transition on opacity/translate/all (would smooth GSAP's values a second time; a
     *    parallax would lag behind the finger),
     *  - a running CSS animation on opacity/translate (overrides inline values, silently).
     * Checked BEFORE marking, while the bridge applies nothing.
     */
    function stylesheetConflict(el, kind) {
        var list = rendered(el);
        for (var i = 0; i < list.length; i++) {
            var cs = getComputedStyle(list[i]);
            if (cs.translate && cs.translate !== 'none') { return 'stylesheet already has translate (' + cs.translate + ')'; }
            if (kind !== 'shift' && parseFloat(cs.opacity) < 1) { return 'stylesheet already has opacity ' + cs.opacity; }
            var props = cs.transitionProperty.split(',');
            var durs = cs.transitionDuration.split(',');
            for (var j = 0; j < props.length; j++) {
                var p = props[j].trim();
                var d = parseFloat(durs[j % durs.length]) || 0;
                if (d > 0 && (p === 'all' || p === 'opacity' || p === 'translate')) { return 'CSS transition on ' + p; }
            }
            if (list[i].getAnimations) {
                var anims = list[i].getAnimations();
                for (var k = 0; k < anims.length; k++) {
                    var kfs = anims[k].effect && anims[k].effect.getKeyframes ? anims[k].effect.getKeyframes() : [];
                    for (var m = 0; m < kfs.length; m++) {
                        if ('opacity' in kfs[m] || 'translate' in kfs[m]) {
                            return 'CSS animation ' + (anims[k].animationName || '') + ' on opacity/translate';
                        }
                    }
                }
            }
        }
        return null;
    }

    // Elements of other scripts — "never animate what another script owns" as a CHECK.
    function foreign(el) {
        if (CONFIG.foreignInside && el.closest(CONFIG.foreignInside)) {
            return 'owned by another script (' + describe(el.closest(CONFIG.foreignInside)) + ')';
        }
        if (CONFIG.foreignWrap && el.matches(CONFIG.foreignWrap)) {
            return 'owned by another script (' + describe(el) + ')';
        }
        if (CONFIG.foreignContains && el.querySelector(CONFIG.foreignContains)) {
            return 'contains an element positioned by another script';
        }
        return null;
    }

    function mark(el, kind) {
        if (touched.indexOf(el) < 0) { touched.push(el); }
        el.setAttribute('data-motion-active', kind);
    }

    function unmark(el) {
        el.removeAttribute('data-motion-active');
        el.style.removeProperty('--motion-o');
        el.style.removeProperty('--motion-y');
        el.style.removeProperty('--float-amp');        // story module
        if (!el.getAttribute('style')) { el.removeAttribute('style'); }
    }

    // A target inside (or around) another would fade twice — opacities multiply, shifts add.
    function nested(el) {
        for (var i = 0; i < targets.length; i++) {
            if (targets[i] !== el && (targets[i].contains(el) || el.contains(targets[i]))) { return true; }
        }
        return false;
    }

    function frameOf(el) {
        return (el.parentElement && (el.parentElement.closest('[data-motion-frame]')
            || el.parentElement.closest('section, header, footer'))) || el.parentElement;
    }

    function num(el, attr, fallback) {
        var v = parseFloat(el.getAttribute(attr));
        return isNaN(v) ? fallback : v;
    }

    /**
     * One-off reveal. An element ALREADY IN VIEW at build time gets NOTHING — the only defence
     * against a blink on a slow machine. First decide WHO reveals, then the order: phasing counts
     * only items that really reveal (a neighbour that stands does not delay anyone).
     */
    function reveal(elements, opts) {
        opts = opts || {};
        var desktop = width() >= BP_LG;
        var shift = desktop ? REVEAL_SHIFT_LG : REVEAL_SHIFT_SM;
        var base = (opts.delay || 0) * TEMPO;
        var items = [];

        elements.forEach(function (el) {
            var trigger = box(el);
            var r = trigger.getBoundingClientRect();
            if (!r.height && !r.width) {
                // Hidden by the stylesheet at this width is not a declaration error; the build is
                // repeated when the width crosses the breakpoint.
                note(el, notRendered(el) ? 'not rendered: display none — nothing to reveal' : 'skipped: no size');
                return;
            }
            if (r.top < window.innerHeight * REVEAL_THRESHOLD) { note(el, 'in view at build — unchanged'); return; }
            if (nested(el)) { note(el, 'skipped: nested in another reveal/drive-off target'); return; }
            var why = foreign(el);
            if (why) { note(el, 'skipped: ' + why); return; }
            var paint = paintTargets(el);
            for (var c = 0; c < paint.length; c++) {
                var conflict = stylesheetConflict(paint[c], 'reveal');
                if (conflict) { note(el, 'skipped: ' + conflict); return; }
            }
            targets.push(el);
            items.push({ el: el, trigger: trigger, r: r, paint: paint });
        });

        // Order in the VISUAL ROW: a row = union of vertical ranges overlapping by > ROW_OVERLAP.
        // (A shared top with a tolerance broke vertically centred items of different heights.)
        var rows = [];
        items.forEach(function (it) {
            for (var i = 0; i < rows.length; i++) {
                var row = rows[i];
                if (Math.min(row.bottom, it.r.bottom) - Math.max(row.top, it.r.top) > ROW_OVERLAP) {
                    row.items.push(it);
                    row.top = Math.min(row.top, it.r.top);
                    row.bottom = Math.max(row.bottom, it.r.bottom);
                    return;
                }
            }
            rows.push({ top: it.r.top, bottom: it.r.bottom, items: [it] });
        });
        rows.forEach(function (row) {
            row.items.sort(function (a, b) { return a.r.left - b.r.left; });
            var n = row.items.length;
            var step = opts.stagger && desktop ? REVEAL_STEP_LG : REVEAL_STEP_SM;
            if (n > 1) { step = Math.min(step, REVEAL_SPREAD_MAX / (n - 1)); }
            step *= TEMPO;
            row.items.forEach(function (it, i) { it.order = i; it.step = step; });
        });

        items.forEach(function (it) {
            it.paint.forEach(function (node) { mark(node, 'reveal'); });
            gsap.set(it.paint, { '--motion-o': 0, '--motion-y': shift + 'px' });
            var delay = base + it.order * it.step;
            note(it.el, 'reveal' + (delay ? ' +' + delay.toFixed(2) + ' s' : ''));
            gsap.to(it.paint, {
                '--motion-o': 1,
                '--motion-y': '0px',
                duration: REVEAL_DURATION * TEMPO,
                delay: delay,
                ease: REVEAL_EASE,
                scrollTrigger: { trigger: it.trigger, start: REVEAL_START, once: true },
                // Leave NO trace — invariant 2 by construction.
                onComplete: function () { it.paint.forEach(unmark); }
            });
        });
    }

    /**
     * A value as a function of the frame's progress through the viewport.
     *
     * Default range `top bottom` → `bottom top`, so p = 0.5 exactly when the frame is CENTRED;
     * effects write their amplitude as a·(1 − 2p) and rest at 0 by themselves. No `scrub`: parallax
     * sits on the finger 1:1 (a lag looks like the element tearing off on a phone).
     *
     * MARKER ONLY WHILE MOVING: `data-motion-active` (and with it the bridge's
     * `translate: 0 var(--motion-y)`) is set only when the value differs from rest and removed again
     * at rest and off-screen.
     *
     * CLEANUP IN THE DRAW FUNCTION, not in onToggle: ScrollTrigger calls onUpdate AFTER onToggle,
     * so cleanup done only in onToggle was immediately overwritten (measured: 13–15 differing
     * pixels at three scroll positions). Both call `draw`, so whichever is last, the result is the
     * same.
     *
     * opts.kind        'shift' (translate only) or 'drive-off' (translate + opacity)
     * opts.start/end   trigger range
     * opts.onRefresh   called after each refresh, before drawing again (geometry-dependent values)
     * opts.waitOffscreen  if the frame is IN VIEW at build, draw nothing until it has left once
     *                  (a decoration in the first screen would otherwise jump by up to a·1 half a
     *                  second after load — invariant 1).
     */
    function scrollLinked(el, frame, value, opts) {
        opts = opts || {};
        var kind = opts.kind || 'shift';
        if (touched.indexOf(el) < 0) { touched.push(el); }

        // Measured by hand BEFORE the trigger exists: ScrollTrigger.create may draw at creation.
        var fr = frame.getBoundingClientRect();
        var waiting = !!opts.waitOffscreen && fr.bottom > 0 && fr.top < window.innerHeight;

        function rest() {
            el.removeAttribute('data-motion-active');
            setY(el, null);
            setO(el, null);
            if (!el.getAttribute('style')) { el.removeAttribute('style'); }
        }

        function draw(self) {
            if (waiting) {
                if (self.isActive) { return; }
                waiting = false;
            }
            if (!self.isActive) { rest(); return; }
            var h = value(self.progress);
            var y = typeof h.y === 'number' && !(h.y > -0.05 && h.y < 0.05) ? h.y : null;
            var o = typeof h.o === 'number' && !(h.o > 0.999) ? h.o : null;
            if (y === null && o === null) { rest(); return; }
            if (el.getAttribute('data-motion-active') !== kind) { el.setAttribute('data-motion-active', kind); }
            setY(el, y);
            setO(el, o);
        }

        var st = ScrollTrigger.create({
            trigger: frame,
            start: opts.start || 'top bottom',
            end: opts.end || 'bottom top',
            onUpdate: draw,
            onToggle: draw,
            // After a refresh (window height, web font, `load`) onUpdate runs only if the progress
            // changed; a geometry-dependent value would stay stale.
            onRefresh: opts.onRefresh ? function (self) { opts.onRefresh(); draw(self); } : null
        });
        triggers.push(st);
        if (st.isActive) { draw(st); }
    }

    /* ================================================================
     *  Declaration handlers
     * ================================================================ */
    function declaredTargets(el, kind) {
        var sel = el.getAttribute('data-motion-items');
        if (sel) {
            try { return all(sel, el); } catch (e) { return []; }
        }
        if (kind === 'stagger') {
            return Array.prototype.slice.call(el.children).filter(function (c) {
                return !/^(SCRIPT|TEMPLATE|STYLE)$/.test(c.tagName);
            });
        }
        return [el];
    }

    function handleReveal(el, kind) {
        var list = declaredTargets(el, kind).filter(function (t) {
            if (t.closest('dialog, [hidden], template')) { note(t, 'skipped: in a dialog / hidden'); return false; }
            return true;
        });
        if (!list.length) { note(el, 'skipped: no targets'); return; }
        reveal(list, { stagger: kind === 'stagger', delay: num(el, 'data-motion-delay', 0) });
    }

    function handleDriveOff(el) {
        var frame = frameOf(el);
        if (!frame) { note(el, 'skipped: no frame'); return; }
        var why = foreign(el) || stylesheetConflict(el, 'drive-off');
        if (why) { note(el, 'skipped: ' + why); return; }
        if (nested(el)) { note(el, 'skipped: nested in another reveal/drive-off target'); return; }
        targets.push(el);
        // Rest is p = 0 here, not 0.5: the trigger starts when the hero starts leaving (`top top`),
        // so the top of the page — where comparison screenshots are taken — is pixel-identical.
        var y = width() >= BP_LG ? DRIVEOFF_SHIFT_LG : DRIVEOFF_SHIFT_SM;
        note(el, 'drive-off');
        scrollLinked(el, frame, function (p) {
            return { y: y * p, o: 1 - DRIVEOFF_FADE * p * p };
        }, { start: 'top top', end: 'bottom top', kind: 'drive-off' });
    }

    function handleParallax(el) {
        var frame = frameOf(el);
        if (!frame) { note(el, 'skipped: no frame'); return; }
        var why = foreign(el) || stylesheetConflict(el, 'shift');
        if (why) { note(el, 'skipped: ' + why); return; }
        var a = width() >= BP_LG ? num(el, 'data-motion-amp', PARALLAX_AMP_LG) : num(el, 'data-motion-amp-sm', PARALLAX_AMP_SM);
        var fr = frame.getBoundingClientRect();
        var inView = fr.bottom > 0 && fr.top < window.innerHeight;
        note(el, 'parallax ±' + a + ' px' + (inView ? ' (frame in view — starts after it has left once)' : ''));
        scrollLinked(el, frame, function (p) { return { y: a * (1 - 2 * p) }; }, { waitOffscreen: true });
    }

    /* ================================================================
     *  OPTIONAL MODULE: story section (floating photos)  — delete the
     *  block from here to "END STORY" and the `story` branch in
     *  buildDeclarations() if the project has no such section.
     * ----------------------------------------------------------------
     *  Photos (`data-motion-story="photo"`, up to STORY_AMP_LG.length)
     *  move by amp[i]·(1 − 2p). The design's photos sit on a canvas of
     *  FIXED height while the claim above re-wraps with the width, so a
     *  fixed amplitude would push a photo under the text on a laptop or be
     *  invisible on 1440. The amplitude is therefore CAPPED per photo by
     *  the measured free space up and down to the nearest text sharing its
     *  column: the claim (CONFIG.storyClaim, measured by GLYPHS — the line
     *  box adds an empty band below the text), `data-motion-story="text"`
     *  blocks and the link inside `data-motion-story="button"`, and the
     *  section edges (the TOP edge only when the section clips vertically).
     *  A CSS float animation (`--float-amp`, keyframes with
     *  `rotate(var(--rot)) translateY(…)`) shares the space and has
     *  priority; where it would leave < STORY_GAP px it gets a smaller
     *  inline `--float-amp`. A photo that covers text already at rest gets
     *  0 (a layout defect motion cannot fix — only not worsen).
     *  Photo 2 never exceeds its neighbours.
     * ================================================================ */
    var STORY_AMP_LG = [70, 32, -56];
    var STORY_AMP_SM = [8, 4, -6];
    var STORY_FLOAT_DEFAULT = 10;   // default --float-amp of the float keyframes
    var STORY_GAP = 4;              // minimum px between photo and text at the extreme position

    // Rest box of a photo in viewport coordinates, without float (transform) and parallax
    // (translate). offsetTop/Left are integers; for absolutely positioned photos computed
    // left/top are exact (an integer offset overstated the gap by up to 0.5 px).
    function restBox(el) {
        var parent = el.offsetParent;
        if (!parent) { return null; }
        var r = parent.getBoundingClientRect();
        var x = el.offsetLeft, y = el.offsetTop, w = el.offsetWidth, h = el.offsetHeight;
        var cs = getComputedStyle(el);
        if (cs.position === 'absolute') {
            x = parseFloat(cs.left) + parseFloat(cs.marginLeft);
            y = parseFloat(cs.top) + parseFloat(cs.marginTop);
            w = parseFloat(cs.width);
            h = parseFloat(cs.height);
            if (cs.boxSizing !== 'border-box') {
                w += parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) + parseFloat(cs.borderLeftWidth) + parseFloat(cs.borderRightWidth);
                h += parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom) + parseFloat(cs.borderTopWidth) + parseFloat(cs.borderBottomWidth);
            }
        }
        var l = r.left + parent.clientLeft + x;
        var t = r.top + parent.clientTop + y;
        return { l: l, t: t, r: l + w, b: t + h };
    }

    // A text box minus the translate a running reveal holds on its ancestors (offsetTop cannot be
    // used: a translated wrapper becomes the offsetParent of its children).
    function withoutShift(r, el, root) {
        var dx = 0, dy = 0;
        for (var u = el; u && u !== root; u = u.parentElement) {
            var t = getComputedStyle(u).translate;
            if (t && t !== 'none') {
                var c = t.split(' ');
                dx += parseFloat(c[0]) || 0;
                dy += parseFloat(c[1]) || 0;
            }
        }
        return { l: r.left - dx, r: r.right - dx, t: r.top - dy, b: r.bottom - dy };
    }

    function storyCaps(section, photos, amp) {
        var s = section.getBoundingClientRect();
        var clips = getComputedStyle(section).overflowY !== 'visible';
        var obstacles = [];

        var claim = CONFIG.storyClaim ? section.querySelector(CONFIG.storyClaim) : null;
        if (claim) {
            var c = claim.getBoundingClientRect();
            var range = document.createRange();
            range.selectNodeContents(claim);
            obstacles.push(withoutShift({ left: c.left, right: c.right, top: c.top, bottom: range.getBoundingClientRect().bottom }, claim, section));
        }
        all('[data-motion-story="text"]', section).forEach(function (el) {
            obstacles.push(withoutShift(el.getBoundingClientRect(), el, section));
        });
        all('[data-motion-story="button"]', section).forEach(function (wrap) {
            var el = wrap.querySelector('a') || wrap;
            obstacles.push(withoutShift(el.getBoundingClientRect(), el, section));
        });

        var effective = photos.map(function (el, i) {
            if (!el) { return 0; }
            // Read the stylesheet default WITHOUT our previous cap, or a cap would stick after
            // the window is widened again.
            el.style.removeProperty('--float-amp');
            var b = restBox(el);
            if (!b) { return 0; }
            var cs = getComputedStyle(el);
            var angle = (parseFloat(cs.getPropertyValue('--rot')) || 0) * Math.PI / 180;
            var w = b.r - b.l, h = b.b - b.t;
            var cx = (b.l + b.r) / 2, cy = (b.t + b.b) / 2;
            var pw = (w * Math.abs(Math.cos(angle)) + h * Math.abs(Math.sin(angle))) / 2;
            var ph = (w * Math.abs(Math.sin(angle)) + h * Math.abs(Math.cos(angle))) / 2;
            var o = { l: cx - pw, r: cx + pw, t: cy - ph, b: cy + ph };      // rotated photo: its bounding box

            var up = clips ? o.t - s.top : Infinity;
            var down = s.bottom - o.b;
            obstacles.forEach(function (x) {
                if (x.r <= o.l || x.l >= o.r) { return; }                   // other column
                if (x.b <= o.t) { up = Math.min(up, o.t - x.b); }
                else if (x.t >= o.b) { down = Math.min(down, x.t - o.b); }
                else { up = 0; down = 0; }                                  // covers text at rest
            });

            var float = parseFloat(cs.getPropertyValue('--float-amp'));
            if (isNaN(float)) { float = STORY_FLOAT_DEFAULT; }
            if (float > up - STORY_GAP) {
                float = Math.max(0, up - STORY_GAP);
                el.style.setProperty('--float-amp', float.toFixed(2) + 'px');
            }
            var cap = Math.max(0, Math.min(up - float, down) - STORY_GAP);
            return Math.max(-cap, Math.min(cap, amp[i] || 0));
        });

        // Photo 2 never outgrows its neighbours.
        if (photos[1]) {
            var n = [0, 2].filter(function (i) { return photos[i]; }).map(function (i) { return Math.abs(effective[i]); });
            if (n.length) {
                var least = Math.min.apply(null, n);
                if (Math.abs(effective[1]) > least) { effective[1] = (effective[1] < 0 ? -1 : 1) * least; }
            }
        }
        return effective;
    }

    function handleStory(section) {
        var desktop = width() >= BP_LG;
        var amp = desktop ? STORY_AMP_LG : STORY_AMP_SM;
        var photos = all('[data-motion-story="photo"]', section).slice(0, amp.length);
        if (!photos.length) { note(section, 'skipped: story without photos'); return; }

        // Caps are measured lazily at first draw and again after every refresh (the web font
        // re-wraps the claim).
        var eff = null;
        var invalidate = function () { eff = null; };

        photos.forEach(function (el, i) {
            var why = stylesheetConflict(el, 'shift');
            if (why) { note(el, 'skipped: ' + why); return; }
            if (touched.indexOf(el) < 0) { touched.push(el); }     // --float-amp cleanup
            note(el, 'story photo ' + (i + 1) + ' ±' + Math.abs(amp[i]) + ' px (before cap)');
            scrollLinked(el, section, function (p) {
                if (!eff) { eff = storyCaps(section, photos, amp); }
                return { y: eff[i] * (1 - 2 * p) };
            }, { onRefresh: invalidate });
        });
    }
    /* ======================== END STORY ============================ */

    function buildDeclarations() {
        all('[data-motion]').forEach(function (el) {
            var kind = el.getAttribute('data-motion');
            try {
                if (kind === 'reveal' || kind === 'stagger') { handleReveal(el, kind); }
                else if (kind === 'drive-off') { handleDriveOff(el); }
                else if (kind === 'parallax') { handleParallax(el); }
                else if (kind === 'story') { handleStory(el); }
                else { note(el, 'skipped: unknown kind "' + kind + '"'); }
            } catch (e) {
                // One broken element must not take down the others or the page.
                note(el, 'error: ' + e.message);
                if (window.console && console.warn) { console.warn('motion: ' + kind, e); }
            }
        });
    }

    /* ================================================================
     *  One switch — four conditions in one place, re-checked by the
     *  observers before every build.
     * ================================================================ */
    function canAnimate() {
        if (!window.gsap || !window.ScrollTrigger) { return false; }
        if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) { return false; }
        if (document.querySelector('[contenteditable="true"]')) { return false; }
        if (CONFIG.watchPanel && document.getElementById('panel')) { return false; }
        return true;
    }

    function build() {
        if (ctx || !canAnimate()) { return; }
        log = [];
        targets = [];
        ctx = gsap.context(buildDeclarations);
        heightAtBuild = document.documentElement.scrollHeight;
    }

    // ctx.revert() kills every tween/trigger created inside the context and restores the inline
    // styles GSAP wrote. What WE wrote (variables outside tweens, the marker) GSAP does not know.
    function teardown() {
        if (ctx) { ctx.revert(); ctx = null; }
        triggers = [];
        targets = [];
        touched.forEach(unmark);
        touched = [];
    }

    // Off the busy moment: built in the same task as the site's DOMContentLoaded handlers it was
    // one long task (build 40–50 ms at CPU ×6). Harmless to delay: what is in view is not hidden.
    function whenIdle(fn) {
        if (window.requestIdleCallback) { window.requestIdleCallback(fn, { timeout: 500 }); }
        else { setTimeout(fn, 0); }
    }

    var rebuildPending = false;
    function rebuild() {
        // Several saves in a row fire `re-render` several times — one rebuild per frame.
        if (rebuildPending) { return; }
        rebuildPending = true;
        window.requestAnimationFrame(function () {
            rebuildPending = false;
            teardown();
            build();
        });
    }

    /**
     * Re-measure — always the SAFE variant. A plain ScrollTrigger.refresh() scrolls to 0, measures
     * and restores the saved position: it stops an in-progress smooth anchor jump (measured: 7 of 7
     * tab jumps ended 73–5 065 px off target after a lazy image changed the height). refresh(true)
     * waits for scrollEnd.
     */
    function remeasure() {
        if (ctx) { ScrollTrigger.refresh(true); }
    }

    function start() {
        if (!window.gsap || !window.ScrollTrigger) { return; }       // library blocked / 404: page stays static
        gsap = window.gsap;
        ScrollTrigger = window.ScrollTrigger;
        gsap.registerPlugin(ScrollTrigger);

        // Mobile URL bars change the viewport HEIGHT on every scroll-direction change; the default
        // re-measured the whole page each time (33–44 ms forced layout at CPU ×6). Handle resize
        // ourselves and react to WIDTH only.
        ScrollTrigger.config({
            ignoreMobileResize: true,
            autoRefreshEvents: 'visibilitychange,DOMContentLoaded,load'
        });

        whenIdle(build);

        var lastW = width();
        var lastH = window.innerHeight;
        var t = null;
        window.addEventListener('resize', function () {
            clearTimeout(t);
            t = setTimeout(function () {
                var w = width();
                if (w !== lastW) {
                    // Across the breakpoint amplitudes and stagger change: rebuild, not re-measure.
                    lastW = w;
                    lastH = window.innerHeight;
                    rebuild();
                } else if (w >= BP_LG && Math.abs(window.innerHeight - lastH) > 4) {
                    lastH = window.innerHeight;
                    remeasure();
                }
            }, 250);
        }, { passive: true });

        // The web font re-wraps text and moves every section edge.
        if (document.fonts && document.fonts.ready) { document.fonts.ready.then(remeasure); }
        window.addEventListener('load', remeasure);

        // Document HEIGHT changes without a window resize (<details> opening, tabs, lazy images).
        // Not while a scroll lock pins the body (position: fixed collapses the height — the
        // geometry is fake); after unlocking the height returns to the measured one.
        if (window.ResizeObserver) {
            var th = null;
            new ResizeObserver(function () {
                clearTimeout(th);
                th = setTimeout(function () {
                    if (!ctx || document.body.style.position === 'fixed') { return; }
                    var h = document.documentElement.scrollHeight;
                    if (Math.abs(h - heightAtBuild) < 2) { return; }
                    heightAtBuild = h;
                    remeasure();
                }, 200);
            }).observe(document.body);
        }

        // Content re-rendered (admin publish/cancel, own AJAX swaps) — listener on WINDOW.
        window.addEventListener('re-render', rebuild);

        // Editing switched on/off.
        if (window.MutationObserver) {
            new MutationObserver(function () {
                if (canAnimate()) { if (!ctx) { rebuild(); } }
                else if (ctx) { teardown(); }
            }).observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['contenteditable'] });
        }

        var mq = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
        if (mq) {
            var onChange = function () { if (mq.matches) { teardown(); } else { rebuild(); } };
            if (mq.addEventListener) { mq.addEventListener('change', onChange); }
            else if (mq.addListener) { mq.addListener(onChange); }
        }

        // Scroll lock (menu sheet, modal): SiteCore.scrollLock pins the body with position: fixed,
        // the document scrolls to 0 and a scroll-linked effect would jump from its progress to 0 and
        // back on unlock. disable(false) FREEZES the values instead of resetting them.
        if (window.MutationObserver) {
            var locked = false;
            new MutationObserver(function () {
                var now = document.body.style.position === 'fixed';
                if (now === locked) { return; }
                locked = now;
                triggers.forEach(function (st) { if (locked) { st.disable(false); } else { st.enable(); } });
            }).observe(document.body, { attributes: true, attributeFilter: ['style'] });
        }
    }

    window.siteMotion = {
        audit: function () {
            return {
                active: !!ctx,
                declarations: all('[data-motion]').length,
                items: log.map(function (z) { return { element: describe(z.el), status: z.state }; })
            };
        }
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', start);
    } else {
        start();
    }
})();
