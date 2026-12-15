/* dc-lite: a tiny renderer for the Dublin Digital Studios page template.
   Renders {{holes}}, <sc-for>, <sc-if>, on* handlers and ref callbacks,
   and patches the live DOM in place on every state change. No dependencies. */
(function () {
  'use strict';

  function DCLogic(props) { this.props = props || {}; this.state = {}; }
  DCLogic.prototype.setState = function (update) {
    var patch = typeof update === 'function' ? update(this.state, this.props) : update;
    this.state = Object.assign({}, this.state, patch || {});
    if (this.__schedule) this.__schedule();
  };
  DCLogic.prototype.forceUpdate = function () { if (this.__schedule) this.__schedule(); };
  window.DCLogic = DCLogic;

  var WHOLE = /^\s*\{\{\s*([^}]+?)\s*\}\}\s*$/;
  var HOLE = /\{\{\s*([^}]+?)\s*\}\}/g;
  var SVG = 'http://www.w3.org/2000/svg';
  var EVENTS = {
    onclick: 'click', onchange: 'input', oninput: 'input', onsubmit: 'submit',
    onmouseenter: 'mouseenter', onmouseleave: 'mouseleave',
    onpointerenter: 'pointerenter', onpointerleave: 'pointerleave',
    ontouchstart: 'touchstart', ontouchend: 'touchend'
  };

  function lookup(path, scope) {
    path = path.trim();
    if (path === 'true') return true;
    if (path === 'false') return false;
    if (path === 'null') return null;
    if (/^-?\d+(\.\d+)?$/.test(path)) return Number(path);
    if (/^'.*'$|^".*"$/.test(path)) return path.slice(1, -1);
    var parts = path.split('.'), v = scope;
    for (var i = 0; i < parts.length; i++) { if (v == null) return undefined; v = v[parts[i]]; }
    return v;
  }
  function interp(str, scope) {
    return str.replace(HOLE, function (m, p) { var v = lookup(p, scope); return v == null ? '' : String(v); });
  }

  /* Build a fresh (detached) DOM tree from the template for the current values. */
  function build(tplParent, scope, out) {
    var kids = tplParent.childNodes;
    for (var i = 0; i < kids.length; i++) {
      var c = kids[i];
      if (c.nodeType === 3) { out.appendChild(document.createTextNode(interp(c.data, scope))); continue; }
      if (c.nodeType !== 1) continue;
      var tag = c.localName;
      if (tag === 'helmet') continue;
      if (tag === 'sc-for') {
        var lm = (c.getAttribute('list') || '').match(WHOLE);
        var list = lm ? lookup(lm[1], scope) : null;
        var as = c.getAttribute('as') || 'item';
        if (list && list.length) {
          for (var k = 0; k < list.length; k++) {
            var s = Object.create(scope); s[as] = list[k]; s.$index = k;
            build(c, s, out);
          }
        }
        continue;
      }
      if (tag === 'sc-if') {
        var vm = (c.getAttribute('value') || '').match(WHOLE);
        if (vm && lookup(vm[1], scope)) build(c, scope, out);
        continue;
      }
      var el = c.namespaceURI === SVG ? document.createElementNS(SVG, tag) : document.createElement(tag);
      var t = {}, h = {}, ref = null;
      for (var a = 0; a < c.attributes.length; a++) {
        var name = c.attributes[a].name, val = c.attributes[a].value;
        if (name.indexOf('dc-') === 0) name = name.slice(3); /* dc-href / dc-src keep template holes out of crawlers' link lists */
        if (name.indexOf('hint-') === 0) continue;
        var m = val.match(WHOLE);
        if (name === 'ref') { ref = m ? lookup(m[1], scope) : null; continue; }
        if (EVENTS[name] && m) { h[EVENTS[name]] = lookup(m[1], scope); continue; }
        if (m) {
          var v = lookup(m[1], scope);
          if (v === true) t[name] = '';
          else if (v === false || v == null || typeof v === 'function' || typeof v === 'object') continue;
          else t[name] = String(v);
        } else {
          t[name] = interp(val, scope);
        }
      }
      for (var n in t) el.setAttribute(n, t[n]);
      el.__t = t; el.__h = h; el.__ref = ref;
      build(c.content || c, scope, el);
      out.appendChild(el);
    }
  }

  function bindEvents(el) {
    if (!el.__l) el.__l = {};
    for (var ev in el.__h) {
      if (el.__l[ev]) continue;
      el.__l[ev] = true;
      (function (type) {
        el.addEventListener(type, function (e) { var f = el.__h && el.__h[type]; if (typeof f === 'function') f(e); });
      })(ev);
    }
  }
  function mountTree(node) {
    if (node.nodeType !== 1) return;
    if (node.__h) bindEvents(node);
    for (var i = 0; i < node.childNodes.length; i++) mountTree(node.childNodes[i]);
    if (typeof node.__ref === 'function') node.__ref(node);
  }
  function unmountTree(node) {
    if (node.nodeType !== 1) return;
    for (var i = 0; i < node.childNodes.length; i++) unmountTree(node.childNodes[i]);
    if (typeof node.__ref === 'function') node.__ref(null);
  }

  function sameKind(a, b) {
    if (a.nodeType !== b.nodeType) return false;
    if (a.nodeType === 3) return true;
    return a.nodeType === 1 && a.localName === b.localName && a.namespaceURI === b.namespaceURI;
  }

  /* Patch the live element to match the freshly built one, keeping the live node. */
  function patch(live, next) {
    var prev = live.__t || {}, nt = next.__t || {};
    for (var n in nt) if (prev[n] !== nt[n]) live.setAttribute(n, nt[n]);
    for (var p in prev) if (!(p in nt)) live.removeAttribute(p);
    live.__t = nt;
    live.__h = next.__h || {};
    bindEvents(live);
    var oldRef = live.__ref;
    live.__ref = next.__ref;
    patchChildren(live, next);
    if (next.__ref !== oldRef) {
      if (typeof oldRef === 'function') oldRef(null);
      if (typeof next.__ref === 'function') next.__ref(live);
    }
  }
  function patchChildren(live, next) {
    var a = Array.prototype.slice.call(live.childNodes);
    var b = Array.prototype.slice.call(next.childNodes);
    var i;
    for (i = 0; i < b.length; i++) {
      var nb = b[i], la = a[i];
      if (la && sameKind(la, nb)) {
        if (la.nodeType === 3) { if (la.data !== nb.data) la.data = nb.data; }
        else patch(la, nb);
      } else {
        if (la) { unmountTree(la); live.replaceChild(nb, la); }
        else live.appendChild(nb);
        mountTree(nb);
      }
    }
    for (; i < a.length; i++) { unmountTree(a[i]); live.removeChild(a[i]); }
  }

  window.dcLiteMount = function (Component, tplEl, rootEl, props) {
    var inst = new Component(props || {});
    var queued = false;
    function render() {
      queued = false;
      var vals = inst.renderVals();
      var holder = document.createElement('div');
      build(tplEl.content, vals, holder);
      patchChildren(rootEl, holder);
    }
    inst.__schedule = function () {
      if (queued) return;
      queued = true;
      (window.queueMicrotask || function (f) { Promise.resolve().then(f); })(render);
    };
    render();
    if (typeof inst.componentDidMount === 'function') inst.componentDidMount();
    window.addEventListener('pagehide', function () {
      if (typeof inst.componentWillUnmount === 'function') inst.componentWillUnmount();
    });
    return inst;
  };
})();
