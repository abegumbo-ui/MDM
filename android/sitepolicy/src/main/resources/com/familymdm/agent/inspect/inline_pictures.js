// Pictures that are written into the page itself (Google's search results do this) never pass the picture check on their
// way in, because no picture is loaded. So here each one stays hidden until the phone has looked at it: it is sent to the
// phone's own filter (https://ask.mdm.invalid/picture, answered on the phone, nothing leaves it) or, in our own Browser,
// to the app behind it (MdmPics). It then shows as it is, covered, or as a "hidden picture" sign. A picture that cannot be
// checked stays hidden. Drawings (SVG) and tiny icons are left alone.
(function () {
  if (window.__mdmInline) return;
  window.__mdmInline = true;
  var bridge = window.MdmPics;
  if (bridge && window.top !== window) return; // the app can only answer the page itself, not a frame in it

  var ENDPOINT = 'https://ask.mdm.invalid/picture';
  var AT_ONCE = 3, TRIES = 3, TINY = 1400; // characters: anything shorter is an icon or an empty stand-in
  var OK = 'data-lgok';
  var DATA = /^data:image\/(?!svg)/i, BACK = /url\(\s*(['"]?)(data:image\/(?!svg)[^'")]+)\1\s*\)/i;
  var seen = new Map(), now = new Map(), waiting = [], busy = 0, asked = {}, number = 0;

  function style() {
    if (document.getElementById('lg-inline')) return;
    var s = document.createElement('style');
    s.id = 'lg-inline';
    s.textContent = 'img[src^="data:image/"]:not([src^="data:image/svg"]):not([' + OK + ']),img[src^="blob:"]:not([' + OK + ']){visibility:hidden !important}'
      + '[style*="data:image/"]:not([style*="data:image/svg"]):not([' + OK + ']){background-image:none !important}';
    (document.head || document.documentElement).appendChild(s);
  }

  // The same picture is often there twice: it is looked at once.
  function key(s) { return s.length < 3000 ? s : s.length + s.slice(0, 700) + s.slice(s.length >> 1, (s.length >> 1) + 700) + s.slice(-700); }

  function show(job, out) {
    var el = job.el;
    if (job.back) {
      var now = el.style.backgroundImage;
      if (now.indexOf(job.src.slice(0, 200)) < 0) { look(el); return; } // it changed meanwhile
      if (out) el.style.backgroundImage = 'url("' + out + '")';
      el.__mdmBack = el.style.backgroundImage;
    } else {
      if (el.getAttribute('src') !== job.from) { look(el); return; }
      el.__mdmSrc = out || job.from;
      if (out) { el.removeAttribute('srcset'); el.setAttribute('src', out); }
    }
    el.setAttribute(OK, '');
  }

  function distance(el) {
    var r = el.getBoundingClientRect(), h = window.innerHeight || 800;
    return r.bottom < 0 ? 5000 - r.bottom : r.top > h ? r.top - h : 0;
  }

  // What is on the screen goes first.
  function next() {
    while (busy < AT_ONCE && waiting.length) {
      var best = 0, d = Infinity;
      for (var i = 0; i < waiting.length && i < 80; i++) {
        var x = waiting[i].el.isConnected ? distance(waiting[i].el) : 1e9;
        if (x < d) { d = x; best = i; }
      }
      var job = waiting.splice(best, 1)[0];
      if (!job.el.isConnected) { delete job.el.__mdmWait; continue; }
      go(job);
    }
  }

  function finish(job, out, failed) {
    busy--;
    delete job.el.__mdmWait;
    // Others that waited for this same picture.
    var k = key(job.src), others = now.get(k) || [];
    now.delete(k);
    for (var i = 0; i < others.length; i++) waiting.unshift(others[i]);
    if (failed) {
      job.tries = (job.tries || 0) + 1;
      if (job.tries < TRIES) setTimeout(function () { job.el.__mdmWait = true; waiting.push(job); next(); }, 700 * job.tries);
    } else {
      if (seen.size > 600) seen.clear();
      seen.set(k, out);
      show(job, out);
    }
    next();
  }

  function go(job) {
    var k = key(job.src), had = seen.get(k), same = now.get(k);
    if (had === undefined && same) { same.push(job); return; }
    busy++;
    if (had !== undefined) { finish(job, had); return; }
    now.set(k, []);
    if (bridge) {
      var id = String(++number);
      asked[id] = job;
      try { bridge.check(id, job.src); } catch (e) { delete asked[id]; finish(job, null, true); }
      return;
    }
    fetch(ENDPOINT, { method: 'POST', body: job.src, headers: { 'Content-Type': 'text/plain' }, cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (j) { finish(job, j.src || ''); })
      .catch(function () { finish(job, null, true); });
  }

  // Our own Browser answers here.
  window.__mdmPicture = function (id, out, failed) {
    var job = asked[id];
    if (!job) return;
    delete asked[id];
    finish(job, out || '', failed);
  };

  function add(job) {
    if (job.src.length < TINY) { job.el.__mdmWait = true; delete job.el.__mdmWait; show(job, ''); return; }
    job.el.__mdmWait = true;
    waiting.push(job);
    next();
  }

  function look(el) {
    if (el.nodeType !== 1 || el.__mdmWait) return;
    if (el.localName === 'img') {
      var src = el.getAttribute('src') || '';
      if (DATA.test(src) || src.indexOf('blob:') === 0) {
        if (el.hasAttribute(OK) && el.__mdmSrc === src) return;
        el.removeAttribute(OK);
        if (src.indexOf('blob:') !== 0) { add({ el: el, src: src, from: src }); return; }
        el.__mdmWait = true;
        fetch(src).then(function (r) { return r.blob(); }).then(function (b) {
          var f = new FileReader();
          f.onload = function () {
            delete el.__mdmWait;
            var d = String(f.result);
            if (/^data:image\/svg/i.test(d)) { show({ el: el, src: d, from: src }, ''); return; }
            add({ el: el, src: d.replace(/^data:[^,;]*/, 'data:image/jpeg'), from: src });
          };
          f.readAsDataURL(b);
        }).catch(function () { delete el.__mdmWait; }); // cannot be read: stays hidden
        return;
      }
    }
    var st = el.getAttribute('style');
    if (st && st.indexOf('data:image/') >= 0) {
      if (el.hasAttribute(OK) && el.__mdmBack === el.style.backgroundImage) return;
      var m = BACK.exec(el.style.backgroundImage || '');
      if (!m) { if (el.localName !== 'img') el.setAttribute(OK, ''); return; }
      el.removeAttribute(OK);
      add({ el: el, src: m[2], back: true });
    }
  }

  function all(root) {
    look(root);
    if (!root.querySelectorAll) return;
    var l = root.querySelectorAll('img[src^="data:image/"],img[src^="blob:"],[style*="data:image/"]');
    for (var i = 0; i < l.length; i++) look(l[i]);
  }

  function start() {
    style();
    all(document.documentElement);
    new MutationObserver(function (list) {
      style();
      for (var i = 0; i < list.length; i++) {
        var m = list[i];
        if (m.type === 'attributes') look(m.target);
        else for (var k = 0; k < m.addedNodes.length; k++) if (m.addedNodes[k].nodeType === 1) all(m.addedNodes[k]);
      }
    }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['src', 'style'] });
  }
  if (document.documentElement) start(); else document.addEventListener('readystatechange', start, { once: true });
})();
