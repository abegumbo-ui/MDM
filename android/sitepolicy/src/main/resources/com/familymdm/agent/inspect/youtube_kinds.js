// "Kinds of videos": a video of a kind the parent closed (Music, Sports...) does not play. YouTube writes the kind into every video's own data, in
// English whatever language the page is in, so it is read right here on the phone; nobody else is asked. A video or a channel the parent allowed
// always plays.
//  1. A closed video's data is emptied before the player gets it: no picture and no sound, not in a list or a preview either.
//  2. The page of a closed video is covered, in the look of the phone's other "closed" pages, with one button to ask for it.
//  3. While the kind is not known yet the video waits. When YouTube does not say it at all, the video stays closed.
// Runs in our YouTube icon, in our Browser and, through Inspection, in Chrome and the other browsers. The page is built without innerHTML,
// because YouTube forbids that on some of its pages.
(function () {
  window.__mdmKindsData = __MDM_DATA__;
  if (window.__mdmKinds) return;
  window.__mdmKinds = true;

  var kinds = {}, owners = {}, looked = {}, since = {}, sent = {};

  /** "Film & Animation", "Film &amp; Animation" -> "film animation". */
  function plain(k) {
    return String(k || '').toLowerCase().replace(/\\+u0026|\\+x26|&amp;/g, ' ').replace(/[^a-z]+/g, ' ').trim();
  }
  function data() {
    var d = window.__mdmKindsData || {}, r = { off: {}, v: {}, c: {}, ask: d.ask || '', look: d.look || {} };
    (d.off || []).forEach(function (x) { r.off[plain(x[0])] = x[1]; });
    (d.videos || []).forEach(function (x) { r.v[x] = 1; });
    (d.channels || []).forEach(function (x) { r.c[String(x).toLowerCase()] = 1; });
    return r;
  }

  /** null: it may play. undefined: not known yet. Otherwise the words for why not ('' = YouTube does not say what it is). */
  function closed(id, D) {
    if (!id || D.v[id]) return null;
    var k = kinds[id];
    if (k === undefined) return undefined;
    if (owners[id] && D.c[owners[id]]) return null;
    if (k === '') return '';
    var name = D.off[plain(k)];
    return name === undefined ? null : name;
  }
  function title(why) { return why ? why + ' videos are closed' : 'This video can’t be checked'; }

  // ---- the data YouTube gives its player ----
  function note(r, deep) {
    try {
      if (!r || typeof r !== 'object') return;
      if (Array.isArray(r)) { if (!deep) for (var i = 0; i < r.length && i < 8; i++) note(r[i], true); return; }
      if (r.playerResponse) note(r.playerResponse, true);
      var vd = r.videoDetails, mf = r.microformat && r.microformat.playerMicroformatRenderer;
      var id = (vd && vd.videoId) || (mf && mf.externalVideoId);
      if (!id || !mf) return;
      if (mf.category) kinds[id] = String(mf.category);
      var m = /\/(@[^\/?#]+)/.exec(String(mf.ownerProfileUrl || ''));
      if (m) owners[id] = m[1].toLowerCase();
      var why = closed(id, data());
      if (why === null || why === undefined) return;
      delete r.streamingData;
      r.playabilityStatus = { status: 'ERROR', reason: title(why), errorScreen: { playerErrorMessageRenderer: { reason: { simpleText: title(why) } } } };
    } catch (e) {}
  }
  try {
    var parse = JSON.parse;
    JSON.parse = function () { var r = parse.apply(this, arguments); note(r); return r; };
  } catch (e) {}
  try {
    var json = Response.prototype.json;
    Response.prototype.json = function () { return json.call(this).then(function (r) { note(r); return r; }); };
  } catch (e) {}
  // The first video's data comes written into the page itself. Another script of ours may watch it already: that one goes on working.
  try {
    var had = Object.getOwnPropertyDescriptor(window, 'ytInitialPlayerResponse'), first = window.ytInitialPlayerResponse;
    note(first);
    Object.defineProperty(window, 'ytInitialPlayerResponse', {
      configurable: true,
      get: function () { return had && had.get ? had.get.call(window) : first; },
      set: function (v) { note(v); if (had && had.set) had.set.call(window, v); else first = v; }
    });
  } catch (e) {}

  /** The video of this page. */
  function playing() {
    var p = location.pathname, m = /^\/(?:shorts|live|embed|v)\/([A-Za-z0-9_-]{11})(?:[\/?]|$)/.exec(p);
    if (m) return m[1];
    var u = p === '/watch' ? location.search : '';
    if (!u && /^\/embed\b/.test(p)) { var a = document.querySelector('a.ytp-title-link[href]'); u = a ? a.getAttribute('href') : ''; } // a list inside another site
    m = /[?&]v=([A-Za-z0-9_-]{11})/.exec(u);
    return m ? m[1] : null;
  }

  /** The kind was not in what the page had: YouTube's own page of the video says it. */
  function look(id) {
    if (looked[id]) return;
    looked[id] = true;
    var done = function (t) {
      if (kinds[id] !== undefined) return;
      var q = '(?:\\\\x22|")', m = new RegExp(q + 'category' + q + '\\s*:\\s*' + q + '((?:(?!\\\\x22)[^"\\n]){2,48})').exec(t) || /itemprop="genre" content="([^"]{2,48})"/.exec(t);
      var o = /ownerProfileUrl[^@\n]{3,60}@([^"\\\/?#]+)/.exec(t);
      if (o) owners[id] = '@' + o[1].toLowerCase();
      kinds[id] = m ? m[1] : '';
    };
    try {
      fetch('/watch?v=' + id + '&hl=en', { credentials: 'same-origin' }).then(function (r) { return r.text(); }).then(done, function () { done(''); });
      setTimeout(function () { done(''); }, 12000);
    } catch (e) { done(''); }
  }

  // ---- the page over a closed video ----
  function el(tag, css, text) {
    var e = document.createElement(tag);
    if (css) e.style.cssText = css;
    if (text) e.textContent = text;
    return e;
  }
  function svg(path, size) {
    var ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg'), p = document.createElementNS(ns, 'path');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', size); s.setAttribute('height', size);
    p.setAttribute('d', path); p.setAttribute('fill', 'currentColor'); s.appendChild(p);
    return s;
  }
  var PLAY = 'M8,5.14V19.14L19,12.14L8,5.14Z', LOCK = 'M17,9V7A5,5 0 0,0 7,7V9A2,2 0 0,0 5,11V19A2,2 0 0,0 7,21H17A2,2 0 0,0 19,19V11A2,2 0 0,0 17,9M9,7A3,3 0 0,1 15,7V9H9Z';
  function cover(words, id, D, final) {
    var b = document.getElementById('mdm-kind'), key = id + '|' + words + '|' + !!sent[id];
    if (b && b.getAttribute('data-k') === key) return;
    if (b) b.remove();
    var k = D.look, page = k.p || '#0B6847', ink = k.i || '#FFFFFF', soft = k.f || 'rgba(255,255,255,.14)', round = (k.r === undefined ? 18 : k.r) + 'px';
    var font = "system-ui,Roboto,'Segoe UI',sans-serif", small = window.innerHeight < 330 || window !== window.top;
    b = el('div', 'position:fixed;left:0;top:0;right:0;bottom:0;z-index:2147483647;display:flex;flex-direction:column;box-sizing:border-box;padding:' + (small ? '12px 16px' : '28px 28px 20px') + ';background:' + page + ';color:' + ink + ';font:17px/1.4 ' + font);
    b.id = 'mdm-kind';
    b.setAttribute('data-k', key);
    var main = el('div', 'flex:1;display:flex;flex-direction:column;justify-content:center;width:100%;max-width:560px;margin:0 auto');
    if (!small) {
      var mark = el('div', 'position:relative;width:93px;height:92px'), face = el('div', 'display:flex;align-items:center;justify-content:center;width:84px;height:84px;border-radius:24px;background:' + soft),
        lock = el('div', 'position:absolute;right:0;bottom:0;width:36px;height:36px;display:flex;align-items:center;justify-content:center;border-radius:18px;background:' + ink + ';color:' + page + ';border:3px solid ' + page + ';box-sizing:border-box');
      face.appendChild(svg(PLAY, 44)); lock.appendChild(svg(LOCK, 18)); mark.appendChild(face); mark.appendChild(lock);
      if (final) main.appendChild(mark);
    }
    main.appendChild(el('div', 'font-weight:700;letter-spacing:-.02em;line-height:1.08;margin-top:' + (small ? 0 : 24) + 'px;font-size:' + (small ? 18 : words.length > 26 ? 28 : 36) + 'px', words));
    b.appendChild(main);
    if (final) {
      var foot = el('div', 'width:100%;max-width:560px;margin:' + (small ? 8 : 28) + 'px auto 0;display:flex;gap:10px');
      var btn = function (text, main1, go) {
        var x = el('button', 'flex:' + (main1 ? 1 : '0 0 auto') + ';min-height:' + (small ? 38 : 54) + 'px;padding:8px 18px;border:0;border-radius:' + round + ';cursor:pointer;font:600 16px/1.2 ' + font + ';background:' + (main1 ? ink : soft) + ';color:' + (main1 ? page : ink), text);
        x.type = 'button';
        x.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); go(x); });
        foot.appendChild(x);
      };
      var inSite = window !== window.top;
      if (inSite) btn('Watch on YouTube', true, function () { window.open('https://www.youtube.com/watch?v=' + id, '_blank'); });
      else if (D.ask) btn(sent[id] ? 'Asked' : 'Ask to open it', true, function () { if (!sent[id]) ask(id, D); });
      if (!inSite) btn('Back', !D.ask, function () { if (history.length > 1) history.back(); else location.href = '/'; });
      b.appendChild(foot);
    }
    (document.body || document.documentElement).appendChild(b);
  }
  function uncover() { var b = document.getElementById('mdm-kind'); if (b) b.remove(); }

  /** The request goes to the parent like any other: through the app in our own icon and Browser, through the filter's own address in the others. */
  function ask(id, D) {
    var name = (document.title || '').replace(/^\(\d+\)\s*/, '').replace(/\s*-\s*YouTube$/, '').slice(0, 120), u = 'https://www.youtube.com/watch?v=' + id, n = name && name !== 'YouTube' ? 'Video: ' + name : '';
    sent[id] = true;
    if (D.ask === 'app') { location.href = 'mdmguard://request?u=' + encodeURIComponent(u) + '&note=' + encodeURIComponent(n); return; }
    var f = el('form', 'display:none');
    f.method = 'post'; f.action = 'https://ask.mdm.invalid/ask';
    [['u', u], ['n', n]].forEach(function (x) { var i = el('input'); i.type = 'hidden'; i.name = x[0]; i.value = x[1]; f.appendChild(i); });
    (document.body || document.documentElement).appendChild(f);
    f.submit();
  }

  function stop() {
    var v = document.querySelectorAll('video');
    for (var i = 0; i < v.length; i++) { try { if (!v[i].paused) v[i].pause(); v[i].muted = true; } catch (e) {} }
  }
  var held = false;
  function free() {
    uncover();
    if (!held) return;
    held = false;
    var v = document.querySelectorAll('video');
    for (var i = 0; i < v.length; i++) { try { v[i].muted = false; var p = v[i].play(); if (p && p.catch) p.catch(function () {}); } catch (e) {} }
  }
  function tick() {
    try {
      var id = playing();
      if (!id) { held = false; uncover(); return; }
      if (kinds[id] === undefined) note(window.ytInitialPlayerResponse);
      var D = data(), why = closed(id, D);
      if (why === null) { free(); return; }
      stop();
      if (why === undefined) {
        held = true;
        since[id] = since[id] || Date.now();
        if (Date.now() - since[id] > 700) look(id);
        if (Date.now() - since[id] > 2000) cover('Checking this video…', id, D, false);
        return;
      }
      held = false;
      cover(title(why), id, D, true);
    } catch (e) {}
  }
  setInterval(tick, 200);
  document.addEventListener('yt-navigate-finish', tick);
  document.addEventListener('play', function (e) { if (e.target && e.target.tagName === 'VIDEO') tick(); }, true);
  tick();
})();
