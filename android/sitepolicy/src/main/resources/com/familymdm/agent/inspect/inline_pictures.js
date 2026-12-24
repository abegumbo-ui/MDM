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
  var AT_ONCE = 3, TRIES = 3, TINY = 1400, PHOTO = 560; // characters: anything shorter is an icon or an empty stand-in (a photo can be shorter)
  var OK = 'data-lgok', OLD = 'data-lgold';
  var DATA = /^data:image\/(?!svg)/i, BACK = /url\(\s*(['"]?)(data:image\/(?!svg)[^'")]+)\1\s*\)/i;
  var seen = new Map(), now = new Map(), waiting = [], busy = 0, asked = {}, number = 0;

  function style() {
    if (document.getElementById('lg-inline')) return;
    var s = document.createElement('style');
    s.id = 'lg-inline';
    s.textContent = 'img[src^="data:image/"]:not([src^="data:image/svg"]):not([' + OK + ']),img[src^="blob:"]:not([' + OK + ']){visibility:hidden !important}'
      + '[style*="data:image/"]:not([style*="data:image/svg"]):not([' + OK + ']){background-image:none !important}'
      + 'img[' + OLD + ']{visibility:hidden !important}';
    (document.head || document.documentElement).appendChild(s);
  }

  // The same picture is often there twice: it is looked at once.
  function key(s) { return s.length < 3000 ? s : s.length + s.slice(0, 700) + s.slice(s.length >> 1, (s.length >> 1) + 700) + s.slice(-700); }

  // Given a new address, a picture keeps showing the old one until the new one has arrived. Google first writes a small
  // copy into the page and then puts the real picture in its place, so without this the unchecked copy was seen meanwhile.
  function arrived(e) {
    var el = e.target;
    if (!el.complete) return;
    el.__mdmNew = false;
    el.removeAttribute(OLD);
    el.removeEventListener('load', arrived);
    el.removeEventListener('error', arrived);
  }
  function hold(el) {
    if (el.hasAttribute(OLD)) return;
    el.setAttribute(OLD, '');
    el.addEventListener('load', arrived);
    el.addEventListener('error', arrived);
  }

  // Has the page put something else in its place since?
  function stale(job) {
    return job.back ? job.el.style.backgroundImage.indexOf(job.src.slice(0, 200)) < 0 : job.el.getAttribute('src') !== job.from;
  }

  function show(job, out) {
    var el = job.el;
    if (job.back) {
      if (stale(job)) { look(el); return; }
      if (out) el.style.backgroundImage = 'url("' + out + '")';
      el.__mdmBack = el.style.backgroundImage;
    } else {
      if (stale(job)) { look(el); return; }
      el.__mdmNew = false;
      el.__mdmSrc = out || job.from;
      if (out) { el.removeAttribute('srcset'); el.setAttribute('src', out); }
      if (out || !el.complete) hold(el);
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
      if (stale(job)) { delete job.el.__mdmWait; look(job.el); continue; } // no work for a picture that is not there any more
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
    if (job.src.length < (/^data:image\/(jpe?g|webp|avif)/i.test(job.src) ? PHOTO : TINY)) { job.el.__mdmWait = true; delete job.el.__mdmWait; show(job, ''); return; }
    job.el.__mdmWait = true;
    waiting.push(job);
    next();
  }

  function look(el) {
    if (el.nodeType !== 1) return;
    if (el.localName === 'img' && el.__mdmNew && !/^(data|blob):/i.test(el.getAttribute('src') || '')) hold(el);
    if (el.__mdmWait) return;
    if (el.localName === 'img') {
      var src = el.getAttribute('src') || '';
      if (DATA.test(src) || src.indexOf('blob:') === 0) {
        if (el.hasAttribute(OK) && el.__mdmSrc === src) return;
        el.removeAttribute(OK);
        el.__mdmNew = true; // not looked at yet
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

  // Pictures are fetched when they come near the screen: the browser asks for a few at a time and each is checked, so
  // whatever is looked at would wait for everything above it. (Pages that say themselves how to load are left alone.)
  function lazy(el) { if (el.localName === 'img' && !el.hasAttribute('loading')) el.setAttribute('loading', 'lazy'); }

  function all(root) {
    lazy(root);
    look(root);
    if (!root.querySelectorAll) return;
    var im = root.querySelectorAll('img:not([loading])');
    for (var k = 0; k < im.length; k++) lazy(im[k]);
    var l = root.querySelectorAll('img[src^="data:image/"],img[src^="blob:"],[style*="data:image/"]');
    for (var i = 0; i < l.length; i++) look(l[i]);
  }

  // Scrolled past before they were there: they give up their place in the line and get it back when they come near again.
  var near = window.IntersectionObserver ? new IntersectionObserver(function (list) {
    for (var i = 0; i < list.length; i++) if (list[i].isIntersecting) back(list[i].target);
  }, { rootMargin: '100% 0px' }) : null, timer = 0;

  function back(el) {
    var p = el.__mdmPark;
    near.unobserve(el);
    el.__mdmPark = null;
    if (!p || el.getAttribute('src')) return; // the page put something there itself
    if (p.set) el.setAttribute('srcset', p.set);
    el.setAttribute('src', p.src);
  }

  function park() {
    timer = 0;
    var l = document.images, h = window.innerHeight || 800, far = [], open = 0;
    for (var i = 0; i < l.length; i++) {
      var el = l[i], src = el.getAttribute('src') || '';
      if (el.complete || el.__mdmPark || !src || /^(data|blob):/i.test(src) || el.parentNode && el.parentNode.localName === 'picture') continue;
      var r = el.getBoundingClientRect();
      if (!r.width && !r.height && !el.offsetParent) continue; // not shown at all: the browser does not fetch it either
      open++;
      if (r.bottom < -1.2 * h || r.top > 2.2 * h) far.push(el);
    }
    if (open < 8) return; // no line to speak of
    for (var k = 0; k < far.length; k++) {
      far[k].__mdmPark = { src: far[k].getAttribute('src'), set: far[k].getAttribute('srcset') };
      far[k].removeAttribute('srcset');
      far[k].removeAttribute('src');
      near.observe(far[k]);
    }
  }
  if (near) window.addEventListener('scroll', function () { clearTimeout(timer); timer = setTimeout(park, 150); }, { capture: true, passive: true });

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
