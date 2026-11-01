/* @ds-bundle: {"format":4,"namespace":"Lucent","components":[]} */
/* Lucent 2 runtime (window.Lucent) — optional behaviours that CSS alone can't do. No network, no imports.
   Lucent.init(opts) turns on: system theme + Increase Contrast mapping, adaptive light/dark tone for small glass,
   pointer illumination, inactive-window recede, slider fills. Refraction stays opt-in (enableRefraction). */
(function () {
  var SVGNS = 'http' + '://www.w3.org/2000/svg';
  var doc = document, root = doc.documentElement;
  var mm = function (q) { return window.matchMedia ? window.matchMedia(q) : { matches: false, addEventListener: function () {} }; };
  var on = function (t, ev, fn, o) { t.addEventListener(ev, fn, o || false); };

  /* ── Theme: light | dark | light-hc | dark-hc, following the system unless pinned ─────────── */
  var themeMode = 'auto';
  function systemTheme() {
    var dark = mm('(prefers-color-scheme: dark)').matches, hc = mm('(prefers-contrast: more)').matches;
    return (dark ? 'dark' : 'light') + (hc ? '-hc' : '');
  }
  function applyTheme() {
    var t = themeMode === 'auto' ? systemTheme() : themeMode;
    root.setAttribute('data-theme', t);
    root.classList.toggle('lc-theme-hc', /-hc$/.test(t));
    refreshTones();
    return t;
  }
  /* mode: 'auto' | 'light' | 'dark' | 'light-hc' | 'dark-hc' */
  function setTheme(mode) { themeMode = mode || 'auto'; return applyTheme(); }

  /* ── Glass level: 0 = Clear (default) … 1 = Tinted. Mirrors iOS 26.1 Clear/Tinted and the iOS 27 slider ── */
  function setGlassLevel(v) {
    v = Math.max(0, Math.min(1, +v || 0));
    root.style.setProperty('--lc-glass-level', String(v));
    return v;
  }

  /* ── Adaptive tone: SMALL glass (bars, buttons) flips light/dark with the content beneath it.
     Large glass (sidebars, menus) never flips. Mark small glass with data-lc-adaptive; mark content
     regions with data-lc-tone="dark|light" when their luminance isn't obvious from background-color. ── */
  var adaptive = [], toneQueued = false;
  function parseRGB(s) { var m = s && s.match(/rgba?\(([^)]+)\)/); if (!m) return null; var p = m[1].split(/[ ,/]+/).map(parseFloat); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; }
  function lum(c) { var f = function (x) { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); }
  function toneBeneath(el) {
    var r = el.getBoundingClientRect(); if (!r.width) return null;
    var pts = [[0.5, 0.5], [0.15, 0.5], [0.85, 0.5]], dark = 0, n = 0;
    var prev = el.style.pointerEvents; el.style.pointerEvents = 'none';
    pts.forEach(function (p) {
      var stack = doc.elementsFromPoint(r.left + r.width * p[0], r.top + r.height * p[1]);
      for (var i = 0; i < stack.length; i++) {
        var s = stack[i];
        if (s === el || el.contains(s) || s.closest('[data-lc-adaptive]') ) continue;
        var tagged = s.closest('[data-lc-tone]');
        if (tagged) { n++; if (tagged.getAttribute('data-lc-tone') === 'dark') dark++; break; }
        var c = parseRGB(getComputedStyle(s).backgroundColor);
        if (c && c.a > 0.5) { n++; if (lum(c) < 0.25) dark++; break; }
        if (s.tagName === 'IMG' || s.tagName === 'VIDEO' || s.tagName === 'CANVAS') break;
      }
    });
    el.style.pointerEvents = prev;
    return n ? (dark / n > 0.5 ? 'dark' : 'light') : null;
  }
  function refreshTones() {
    if (toneQueued) return; toneQueued = true;
    requestAnimationFrame(function () {
      toneQueued = false;
      var base = root.getAttribute('data-theme') || '', hc = (/-hc$/.test(base) || root.classList.contains('lc-theme-hc')) ? '-hc' : '';
      adaptive.forEach(function (el) {
        var t = toneBeneath(el);
        if (t) el.setAttribute('data-theme', t + hc); else el.removeAttribute('data-theme');
      });
    });
  }
  function scanAdaptive() { adaptive = Array.prototype.slice.call(doc.querySelectorAll('[data-lc-adaptive]')); refreshTones(); }

  /* ── Pointer illumination + press flex for .lc-interactive ─────────────────────────────── */
  function onPointer(e) {
    var el = e.target.closest && e.target.closest('.lc-interactive'); if (!el) return;
    var r = el.getBoundingClientRect();
    el.style.setProperty('--lc-px', ((e.clientX - r.left) / r.width * 100).toFixed(1) + '%');
    el.style.setProperty('--lc-py', ((e.clientY - r.top) / r.height * 100).toFixed(1) + '%');
  }

  /* ── Slider fill ─────────────────────────────────────────────────────────────────────── */
  function syncSlider(s) {
    var min = +s.min || 0, max = s.max === '' ? 100 : +s.max, v = +s.value;
    s.style.setProperty('--lc-fill', ((v - min) / ((max - min) || 1) * 100) + '%');
  }
  function onInput(e) { if (e.target.classList && e.target.classList.contains('lc-slider')) syncSlider(e.target); }

  /* ── Materialize helper: show/hide a glass element with the lensing ramp ─────────────────── */
  function materialize(el, show) {
    el.classList.remove('lc-materialize', 'lc-dematerialize');
    void el.offsetWidth;
    if (show === false) {
      el.classList.add('lc-dematerialize');
      on(el, 'animationend', function h() { el.removeEventListener('animationend', h); el.hidden = true; el.classList.remove('lc-dematerialize'); });
    } else { el.hidden = false; el.classList.add('lc-materialize'); }
  }

  /* ── Refraction (Chromium only) ──────────────────────────────────────────────────────── */
  var SEL = '.lc-glass--refract', state = null;
  /* Displacement map sized to the element in px. R falls left→right and G falls top→bottom, so every rim
     samples inward like a convex lens; a blurred neutral (#808080) core leaves the middle untouched. */
  function mapURI(w, h, edge, radius) {
    var e = Math.max(4, Math.min(edge, Math.min(w, h) / 2 - 2));
    var svg =
      '<svg xmlns="' + SVGNS + '" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '">' +
      '<defs><linearGradient id="r" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#f00"/><stop offset="1" stop-color="#000"/></linearGradient>' +
      '<linearGradient id="g" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#0f0"/><stop offset="1" stop-color="#000"/></linearGradient>' +
      '<filter id="b" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="' + (e / 2.2).toFixed(1) + '"/></filter></defs>' +
      '<rect width="' + w + '" height="' + h + '" fill="#000"/>' +
      '<rect width="' + w + '" height="' + h + '" fill="url(#r)"/>' +
      '<rect width="' + w + '" height="' + h + '" fill="url(#g)" style="mix-blend-mode:screen"/>' +
      '<rect x="' + e + '" y="' + e + '" width="' + (w - 2 * e) + '" height="' + (h - 2 * e) + '" rx="' + Math.max(0, radius - e) + '" fill="#808080" filter="url(#b)"/>' +
      '</svg>';
    return 'data:image/svg+xml,' + encodeURIComponent(svg);
  }
  function isChromium() {
    var b = navigator.userAgentData && navigator.userAgentData.brands;
    if (b && b.some(function (x) { return /Chromium|Google Chrome|Microsoft Edge|Opera/.test(x.brand); })) return true;
    var ua = navigator.userAgent;
    return /(Chrome|Chromium|Edg|OPR)\/\d+/.test(ua) && !/CriOS|EdgiOS|Firefox|FxiOS/.test(ua);
  }
  function prefersSolid() { return mm('(prefers-reduced-transparency: reduce)').matches || mm('(prefers-contrast: more)').matches || /-hc$/.test(root.getAttribute('data-theme') || '') || root.classList.contains('lc-theme-hc'); }
  function update(el) {
    var id = el.getAttribute('data-lc-refract'), f = id && doc.getElementById(id);
    if (!f) return;
    var w = Math.max(1, Math.round(el.offsetWidth)), h = Math.max(1, Math.round(el.offsetHeight));
    var radius = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, o = state.opts;
    var scale = el.hasAttribute('data-refract-scale') ? +el.getAttribute('data-refract-scale') : o.scale;
    f.setAttribute('width', w); f.setAttribute('height', h);
    var img = f.firstChild, disp = f.lastChild;
    img.setAttribute('width', w); img.setAttribute('height', h);
    img.setAttribute('href', mapURI(w, h, o.edge, Math.min(radius, Math.min(w, h) / 2)));
    disp.setAttribute('scale', scale);
  }
  function attach(el) {
    if (el.hasAttribute('data-lc-refract')) return;
    var id = 'lc-refract-' + (++state.n), f = doc.createElementNS(SVGNS, 'filter');
    f.setAttribute('id', id); f.setAttribute('x', '0'); f.setAttribute('y', '0');
    f.setAttribute('filterUnits', 'userSpaceOnUse'); f.setAttribute('primitiveUnits', 'userSpaceOnUse');
    f.setAttribute('color-interpolation-filters', 'sRGB');
    var img = doc.createElementNS(SVGNS, 'feImage');
    img.setAttribute('x', '0'); img.setAttribute('y', '0'); img.setAttribute('preserveAspectRatio', 'none'); img.setAttribute('result', 'map');
    var disp = doc.createElementNS(SVGNS, 'feDisplacementMap');
    disp.setAttribute('in', 'SourceGraphic'); disp.setAttribute('in2', 'map');
    disp.setAttribute('xChannelSelector', 'R'); disp.setAttribute('yChannelSelector', 'G');
    f.appendChild(img); f.appendChild(disp); state.defs.appendChild(f);
    el.setAttribute('data-lc-refract', id);
    el.style.setProperty('--lc-refract-filter', 'url(#' + id + ')');
    update(el);
    if (state.ro) state.ro.observe(el);
  }
  function scanRefract(n) {
    if (n.matches && n.matches(SEL)) attach(n);
    if (n.querySelectorAll) Array.prototype.forEach.call(n.querySelectorAll(SEL), attach);
  }
  /* opts: { scale: px the rim bends the backdrop (default 48), edge: rim width px (default 24), force: skip checks } */
  function enableRefraction(opts) {
    opts = opts || {};
    if (!opts.force && (!isChromium() || prefersSolid())) return false;
    disableRefraction();
    var defs = doc.createElementNS(SVGNS, 'svg');
    defs.setAttribute('id', 'lc-refract-defs'); defs.setAttribute('aria-hidden', 'true');
    defs.setAttribute('width', '0'); defs.setAttribute('height', '0');
    defs.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none';
    (doc.body || root).appendChild(defs);
    state = { defs: defs, n: 0, opts: { scale: opts.scale == null ? 48 : opts.scale, edge: opts.edge == null ? 24 : opts.edge } };
    if (window.ResizeObserver) state.ro = new ResizeObserver(function (es) { es.forEach(function (e) { update(e.target); }); });
    scanRefract(doc);
    root.classList.add('lc-refraction');
    return true;
  }
  function disableRefraction() {
    if (!state) return;
    if (state.ro) state.ro.disconnect();
    Array.prototype.forEach.call(doc.querySelectorAll('[data-lc-refract]'), function (el) { el.removeAttribute('data-lc-refract'); el.style.removeProperty('--lc-refract-filter'); });
    if (state.defs.parentNode) state.defs.parentNode.removeChild(state.defs);
    root.classList.remove('lc-refraction');
    state = null;
  }

  /* ── init: wire everything once. opts: { theme: 'auto'|'light'|…|false, glassLevel: 0–1, adaptive: true, refraction: false|{…} }
     theme: false = the page manages data-theme itself (Lucent only reads it; mark increased contrast with html.lc-theme-hc). ── */
  var started = false, mo = null;
  function init(opts) {
    opts = opts || {};
    if (opts.theme === false) themeMode = null;
    else if (opts.theme) themeMode = opts.theme;
    else if (root.hasAttribute('data-theme') && !started) themeMode = root.getAttribute('data-theme');
    if (themeMode) applyTheme();
    if (opts.glassLevel != null) setGlassLevel(opts.glassLevel);
    if (!started) {
      started = true;
      ['(prefers-color-scheme: dark)', '(prefers-contrast: more)'].forEach(function (q) { var m = mm(q); if (m.addEventListener) m.addEventListener('change', function () { if (themeMode) applyTheme(); else refreshTones(); }); });
      on(doc, 'pointermove', onPointer, { passive: true });
      on(doc, 'input', onInput);
      on(window, 'scroll', refreshTones, { passive: true, capture: true });
      on(window, 'resize', refreshTones);
      on(window, 'blur', function () { root.classList.add('lc-inactive'); });
      on(window, 'focus', function () { root.classList.remove('lc-inactive'); });
      if (window.MutationObserver) {
        mo = new MutationObserver(function (ms) {
          var added = false;
          ms.forEach(function (m) { Array.prototype.forEach.call(m.addedNodes, function (nd) { if (nd.nodeType === 1) { added = true; if (state) scanRefract(nd); } }); });
          if (added) { scanAdaptive(); Array.prototype.forEach.call(doc.querySelectorAll('.lc-slider'), syncSlider); }
        });
        mo.observe(root, { childList: true, subtree: true });
      }
    }
    if (opts.adaptive !== false) scanAdaptive();
    Array.prototype.forEach.call(doc.querySelectorAll('.lc-slider'), syncSlider);
    if (opts.refraction) enableRefraction(opts.refraction === true ? {} : opts.refraction);
    return api;
  }

  var api = {
    init: init, setTheme: setTheme, setGlassLevel: setGlassLevel, refreshTones: refreshTones,
    materialize: materialize, enableRefraction: enableRefraction, disableRefraction: disableRefraction, isChromium: isChromium
  };
  window.Lucent = api;
})();
