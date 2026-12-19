/* Smoke transition between page sections.
   When the top of a new section scrolls up past ~60% of the screen, a few soft
   smoke puffs drift across the screen for about 2 seconds, once per section.
   Light: one 19 KB texture (assets/img/smoke-puff.webp, made by
   scripts/make_smoke_texture.py) used as a CSS mask, animated with transform and
   opacity only. The layer never takes clicks, adds no layout, sits under the
   sticky header, and is off for people who ask for reduced motion. */
(function () {
  'use strict';
  if (!('IntersectionObserver' in window) || !Element.prototype.animate) return;
  var reduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  if (reduce && reduce.matches) return;

  var TEX = '/assets/img/smoke-puff.webp?v=1';
  var GAP = 900;          // ms: a fast scroll past many sections plays one puff, not a pile
  var layer = null, puffs = [], lastPlay = 0, readyAt = 0, io = null, played = new WeakSet(), preloaded = false;

  function rand(a, b) { return a + Math.random() * (b - a); }

  function preload() {
    if (preloaded) return;
    preloaded = true;
    var img = new Image();
    img.decoding = 'async';
    img.src = TEX;
  }

  function build() {
    if (layer) return;
    var st = document.createElement('style');
    st.textContent =
      '.dds-smoke{position:fixed;left:0;top:0;width:100vw;height:100vh;pointer-events:none;z-index:45;overflow:hidden;display:none;contain:strict}' +
      '.dds-smoke i{position:absolute;left:0;top:0;opacity:0;will-change:transform,opacity;' +
      '-webkit-mask:url(' + TEX + ') center/contain no-repeat;mask:url(' + TEX + ') center/contain no-repeat}' +
      '@media (prefers-reduced-motion:reduce){.dds-smoke{display:none!important}}';
    document.head.appendChild(st);
    layer = document.createElement('div');
    layer.className = 'dds-smoke';
    layer.setAttribute('aria-hidden', 'true');
    for (var i = 0; i < 6; i++) { var p = document.createElement('i'); layer.appendChild(p); puffs.push(p); }
    document.body.appendChild(layer);
  }

  // Background colour of the section coming in, so the smoke shows on light and dark sections.
  function isLight(el) {
    for (var n = el; n && n.nodeType === 1; n = n.parentElement) {
      var m = getComputedStyle(n).backgroundColor.match(/[\d.]+/g);
      if (m && (m.length < 4 || +m[3] > 0.2)) return (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) / 255 > 0.55;
    }
    return true;
  }

  function play(el) {
    if (reduce && reduce.matches) return;
    build();
    var W = window.innerWidth, H = window.innerHeight, phone = W < 700;
    var light = isLight(el);
    var shade = light ? '#1f5fff' : '#4d9bff', peak = light ? 0.42 : 0.72;   // deeper blue on light sections, brighter blue on dark
    var line = Math.min(Math.max(el.getBoundingClientRect().top, H * 0.25), H * 0.8);
    var n = phone ? 4 : 6, longest = 0;
    layer.style.display = 'block';
    for (var i = 0; i < puffs.length; i++) {
      var p = puffs[i];
      if (i >= n) { p.style.display = 'none'; continue; }
      p.style.display = 'block';
      var s = phone ? rand(1.05, 1.45) * W : rand(0.4, 0.6) * W;
      var accent = i === 2;                              // one light sky-blue wisp
      p.style.width = p.style.height = s + 'px';
      p.style.background = accent ? (light ? '#4fa8ff' : '#8fd0ff') : shade;
      var fromLeft = i % 2 === 0;
      var x0 = fromLeft ? -s * rand(0.75, 0.95) : W - s * rand(0.05, 0.25);
      var x1 = fromLeft ? W * rand(0.15, 0.55) - s / 2 : W * rand(0.45, 0.85) - s / 2;
      var y0 = line + rand(-0.16, 0.16) * H - s / 2, y1 = y0 - H * rand(0.08, 0.18);
      var r0 = rand(0, 360), r1 = r0 + rand(-45, 45);
      var o = accent ? peak * 0.7 : peak * rand(0.8, 1);
      var dur = rand(1500, 2000), delay = i * 60;
      longest = Math.max(longest, dur + delay);
      p.animate([
        { transform: 'translate3d(' + x0 + 'px,' + y0 + 'px,0) rotate(' + r0 + 'deg) scale(.7)', opacity: 0 },
        { transform: 'translate3d(' + (x0 + (x1 - x0) * 0.45) + 'px,' + (y0 + (y1 - y0) * 0.45) + 'px,0) rotate(' + (r0 + (r1 - r0) * 0.45) + 'deg) scale(1)', opacity: o, offset: 0.35 },
        { transform: 'translate3d(' + x1 + 'px,' + y1 + 'px,0) rotate(' + r1 + 'deg) scale(1.3)', opacity: 0 }
      ], { duration: dur, delay: delay, easing: 'cubic-bezier(.22,.61,.36,1)', fill: 'both' });
    }
    clearTimeout(play.t);
    play.t = setTimeout(function () { layer.style.display = 'none'; }, longest + 80);
  }

  function onSee(entries) {
    var now = performance.now();
    entries.forEach(function (e) {
      var el = e.target;
      if (!e.isIntersecting || played.has(el)) return;
      played.add(el);
      // Only when the section comes up from below while scrolling down,
      // not for sections already on screen when the page opens.
      if (now < readyAt || e.boundingClientRect.top <= 0 || window.scrollY < 40) return;
      if (now - lastPlay < GAP) return;
      lastPlay = now;
      play(el);
    });
  }

  function absTop(el) { return el.getBoundingClientRect().top + window.scrollY; }

  // Each big block of the page: the top-level sections inside <main> (also those
  // inside a wrapper, but not sections nested in another section), plus the footer.
  function collect() {
    var main = document.querySelector('#dc-root main') || document.querySelector('main');
    if (!main) return [];
    var list = [];
    Array.prototype.forEach.call(main.children, function (c) { list.push(c); });
    Array.prototype.forEach.call(main.querySelectorAll('section'), function (s) {
      if (s.parentElement && !s.parentElement.closest('section') && list.indexOf(s) < 0) list.push(s);
    });
    var foots = Array.prototype.filter.call(document.querySelectorAll('footer'), function (f) { return !f.closest('main') && !f.closest('template'); });
    if (foots.length) list.push(foots[foots.length - 1]);
    list = list.filter(function (el) {
      return !/^(SCRIPT|STYLE|TEMPLATE|LINK|NOSCRIPT)$/.test(el.tagName) && el.offsetHeight >= 80;
    });
    list.sort(function (a, b) { return a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1; });
    var out = [], prev = -1e9;
    list.forEach(function (el) {
      var t = absTop(el);
      if (t < 160 || t - prev < 120) return;    // skip the top hero and blocks that start together
      prev = t;
      out.push(el);
    });
    return out;
  }

  function start() {
    if (io) io.disconnect();
    io = new IntersectionObserver(onSee, { rootMargin: '0px 0px -40% 0px', threshold: 0 });
    readyAt = performance.now() + 500;
    collect().forEach(function (el) { io.observe(el); });
  }

  function init() {
    start();
    window.addEventListener('scroll', function first() { preload(); window.removeEventListener('scroll', first); }, { passive: true });
    // The homepage is drawn by dc-lite after load, so look again when it mounts.
    var root = document.getElementById('dc-root');
    if (root && 'MutationObserver' in window) {
      var t;
      new MutationObserver(function () { clearTimeout(t); t = setTimeout(start, 250); }).observe(root, { childList: true });
    }
    // Phones resize while scrolling (address bar), so only look again when the width changes.
    var rt, lastW = window.innerWidth;
    window.addEventListener('resize', function () {
      if (window.innerWidth === lastW) return;
      lastW = window.innerWidth;
      clearTimeout(rt); rt = setTimeout(start, 400);
    }, { passive: true });
    if (reduce && reduce.addEventListener) reduce.addEventListener('change', function () { if (reduce.matches && layer) layer.style.display = 'none'; });
  }

  if (document.readyState === 'complete') init();
  else window.addEventListener('load', init);
})();
