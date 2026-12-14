/**
 * Texty tlačítek jsou v šabloně (data-copy-mail, data-copy-tel, data-copied na .contact__details).
 * Tlačítko „Kopírovat“ u kontaktních údajů (e-mail a telefon v sekci Kontakt).
 * Tlačítka se přidávají skriptem MIMO editovatelný text (do .contact__details, vedle regionu) a jen se
 * zarovnají k řádku s údajem; text v CMS tak zůstává čistý a v režimu editace se nic nepřidává. Po kliknutí zkopíruje hodnotu a na 2 s ukáže fajfku
 * a „Zkopírováno“ (oznámí i čtečce přes aria-live).
 */
(function () {
    'use strict';
    var ICON_COPY = '<svg class="copy-btn__copy" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/></svg>';
    var ICON_OK = '<svg class="copy-btn__ok" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

    function fallbackCopy(text) {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        var ok = false;
        try { ok = document.execCommand('copy'); } catch (e) {}
        document.body.removeChild(ta);
        return ok;
    }

    function copy(text) {
        if (navigator.clipboard && window.isSecureContext) {
            return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return fallbackCopy(text); });
        }
        return Promise.resolve(fallbackCopy(text));
    }

    var placed = [];

    function position() {
        placed.forEach(function (p) {
            var box = p.box.getBoundingClientRect();
            var r = p.link.getBoundingClientRect();
            p.btn.style.top = Math.round(r.top - box.top + r.height / 2) + 'px';
            // nikdy ne přes pravý okraj (dlouhý e-mail na úzkém telefonu)
            p.btn.style.left = Math.round(Math.min(r.right - box.left, box.width - 48)) + 'px';
        });
    }

    function init() {
        placed.forEach(function (p) { p.btn.remove(); });
        placed = [];
        if (document.querySelector('[contenteditable="true"]')) { return; }
        document.querySelectorAll('.contact__details').forEach(function (box) {
            box.querySelectorAll('a[href^="mailto:"], a[href^="tel:"]').forEach(function (a) {
                var isMail = a.getAttribute('href').indexOf('mailto:') === 0;
                var value = decodeURIComponent(a.getAttribute('href').replace(/^(mailto:|tel:)/, '').split('?')[0]);
                var btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'copy-btn';
                btn.setAttribute('aria-label', box.getAttribute(isMail ? 'data-copy-mail' : 'data-copy-tel') || '');
                btn.innerHTML = ICON_COPY + ICON_OK + '<span class="copy-btn__status" aria-live="polite"></span>';
                var status = btn.querySelector('.copy-btn__status');
                var timer = null;
                btn.addEventListener('click', function () {
                    copy(value).then(function (ok) {
                        if (!ok) { return; }
                        btn.classList.add('is-copied');
                        status.textContent = box.getAttribute('data-copied') || '';
                        clearTimeout(timer);
                        timer = setTimeout(function () { btn.classList.remove('is-copied'); status.textContent = ''; }, 2000);
                    });
                });
                box.appendChild(btn);
                placed.push({ box: box, link: a, btn: btn });
            });
        });
        position();
    }

    window.addEventListener('resize', position);
    if (document.fonts && document.fonts.ready) { document.fonts.ready.then(position); }

    if (window.SiteCore && window.SiteCore.register) { window.SiteCore.register(init); }
    else if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', init); }
    else { init(); }
}());
