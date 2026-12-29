/* City landing pages: mobile menu, scroll progress bar, reveal on scroll,
   lazy showreel, work-strip pause button and card spotlight.
   Everything is optional: with JS off or reduced motion the page is complete. */
(function () {
  'use strict';
  var doc = document.documentElement;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Mobile menu
  var hdr = document.querySelector('.cl-hdr');
  var mbtn = hdr && hdr.querySelector('.cl-mbtn');
  if (mbtn) {
    mbtn.addEventListener('click', function () {
      var open = hdr.classList.toggle('open');
      mbtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      mbtn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && hdr.classList.contains('open')) { hdr.classList.remove('open'); mbtn.setAttribute('aria-expanded', 'false'); mbtn.focus(); }
    });
  }

  // Scroll progress bar under the header
  var bar = document.querySelector('.cl-progress');
  if (bar && !reduce) {
    var ticking = false;
    var upd = function () {
      ticking = false;
      var max = doc.scrollHeight - window.innerHeight;
      bar.style.transform = 'scaleX(' + (max > 0 ? Math.min(1, window.scrollY / max) : 0) + ')';
    };
    window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(upd); } }, { passive: true });
    upd();
  }

  // Reveal on scroll
  var els = document.querySelectorAll('.cl-rv, .cl-steps');
  if ('IntersectionObserver' in window && !reduce) {
    doc.classList.add('cl-js');
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('cl-in-view'); io.unobserve(en.target); }
      });
    }, { rootMargin: '0px 0px -10% 0px', threshold: 0.08 });
    els.forEach(function (el) { io.observe(el); });
  } else {
    els.forEach(function (el) { el.classList.add('cl-in-view'); });
  }

  // Showreel: poster first, the video loads after the page, never on data saver or reduced motion
  var v = document.querySelector('.cl-reel video[data-src]');
  if (v && !reduce) {
    var c = navigator.connection || {};
    if (!(c.saveData || /(^|-)2g$/.test(c.effectiveType || ''))) {
      var start = function () {
        var small = window.matchMedia && window.matchMedia('(max-width: 767px)').matches;
        v.src = small ? v.getAttribute('data-src-mobile') : v.getAttribute('data-src');
        var p = v.play(); if (p && p.catch) p.catch(function () {});
      };
      if (document.readyState === 'complete') setTimeout(start, 300);
      else window.addEventListener('load', function () { setTimeout(start, 300); });
    }
  }

  // Pause / play the work strips
  var strips = document.querySelector('.cl-strips');
  var pbtn = document.querySelector('.cl-pause');
  if (strips && pbtn) {
    pbtn.addEventListener('click', function () {
      var paused = strips.classList.toggle('paused');
      pbtn.setAttribute('aria-pressed', paused ? 'true' : 'false');
      pbtn.querySelector('span').textContent = paused ? 'PLAY' : 'PAUSE';
    });
  }

  // Yellow spotlight that follows the pointer on dark cards
  if (!reduce && window.matchMedia && window.matchMedia('(hover: hover)').matches) {
    document.querySelectorAll('.cl-spot').forEach(function (el) {
      el.addEventListener('pointermove', function (e) {
        var r = el.getBoundingClientRect();
        el.style.setProperty('--px', (e.clientX - r.left) + 'px');
        el.style.setProperty('--py', (e.clientY - r.top) + 'px');
      });
    });
  }
})();
