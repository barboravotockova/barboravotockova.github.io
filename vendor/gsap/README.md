# GSAP (vendored)

Animation library used by the motion engine `public/scripts/<site>-motion.js` (the `data-motion="…"`
attributes in the templates). Self-hosted — the site loads nothing from other servers.

- **Version:** 3.15.0 — core `gsap.min.js` (72 927 B, about 28 kB gzip) and plugin
  `ScrollTrigger.min.js` (44 575 B, about 18 kB gzip). **Core and plugin must be the same version** —
  a mismatched plugin silently does not register.
- **Source:** the official npm package, two files copied unchanged from its `dist/` folder:
  ```
  npm pack gsap@3.15.0          (in an empty temporary folder, outside the project)
  tar -xzf gsap-3.15.0.tgz
  copy package/dist/gsap.min.js and package/dist/ScrollTrigger.min.js here
  ```
  SHA-256 `gsap.min.js` 92bb9a96476f983d212a2bc4f54c889039c1696dd4461d40a736860938570fbb,
  `ScrollTrigger.min.js` b0b14d67b55b0c43c756ac0b106cfcb09d0879945f6ead64451065b0672916a2.
- **Licence:** GreenSock "Standard" no-charge licence — <https://gsap.com/standard-license>. It covers
  websites and client presentations; it does not cover a product that is itself sold.

## How it is loaded and why

`templates/base.blade.php` loads, all with `defer`, in this order: `site-core.js` → `site-header.js` →
`gsap.min.js` → `ScrollTrigger.min.js` → `site-motion.js` → page scripts (`@stack('scripts')`).
Deferred scripts run in document order, so the engine always finds `window.gsap` and
`window.ScrollTrigger`. Two tags, not one concatenated file (each parse stays under the 50 ms
long-task threshold on a slow phone).

GSAP is always optional: without it (blocked, 404, no JS) `site-motion.js` does nothing and the page
is fully visible and static. If the site has no scroll motion, delete the three motion lines from
`base.blade.php` (and these files).

Measured on a real install (smweb-connection-kit `library/frontend/vendor-notes.md`): LCP unchanged,
CLS unchanged, about +60 ms Total Blocking Time on a 6× throttled phone CPU; 117.5 kB on the wire per
page (46.3 kB gzipped).
