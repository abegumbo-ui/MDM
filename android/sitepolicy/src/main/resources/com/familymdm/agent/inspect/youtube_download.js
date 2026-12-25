// The Download button of a YouTube video, a Short or a YouTube Music song (the YouTube / Music icons and the Browser, inside the MDM app),
// where YouTube has its own: in the row with Like and Share. It opens mdmguard://download?u=<this page>; the app answers with its pop-up.
// The app tells how a download is getting on with __lgDl({"<video id>": {"s": "busy" | "done", "p": 0-100}}): the button shows a ring, then a check mark.
// On YouTube Music the file is the song's sound only (&k=music).
(function () {
  if (window.__mdmDownload) return;
  window.__mdmDownload = true;
  var music = location.hostname === 'music.youtube.com', state = {}, btn = null;
  var ARROW = 'M11.2 3.8h1.6v12.3l5.1-5.1 1.1 1.1-7 7-7-7 1.1-1.1 5.1 5.1zM5 19.4h14V21H5z';
  var DONE = 'M12 2a10 10 0 110 20 10 10 0 010-20zm-1.4 14.3l6.7-6.7-1.2-1.2-5.5 5.5-2.7-2.7-1.2 1.2z';
  // Built piece by piece: YouTube's pages refuse html written as text.
  function part(tag, at) { var e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (var k in at) e.setAttribute(k, at[k]); return e; }
  function box(kids) { var s = part('svg', { viewBox: '0 0 24 24', style: 'width:24px;height:24px;display:block;fill:currentColor' }); kids.forEach(function (k) { s.appendChild(k); }); return s; }
  function svg(d) { return box([part('path', { d: d })]); }
  function ring(p) {
    var c = 2 * Math.PI * 10, line = { cx: 12, cy: 12, r: 10, fill: 'none', stroke: 'currentColor', 'stroke-width': 2 };
    var back = part('circle', line), on = part('circle', line);
    back.setAttribute('stroke-opacity', '.3');
    on.setAttribute('stroke-dasharray', (Math.max(p, 12) / 100 * c).toFixed(1) + ' 99'); on.setAttribute('transform', 'rotate(-90 12 12)');
    var s = box([back, on, part('path', { d: 'M8.5 8.5h7v7h-7z' })]);
    if (!(p > 0)) s.style.animation = 'lg-spin 1s linear infinite';
    return s;
  }
  function videoId() {
    var m = location.pathname === '/watch' ? /[?&]v=([A-Za-z0-9_-]{11})/.exec(location.search) : music ? null : /^\/shorts\/([A-Za-z0-9_-]{11})/.exec(location.pathname);
    return m ? m[1] : '';
  }
  // The Share button and its row: the Download button goes right after it.
  function place(b, short) {
    if (music) { if (b.parentElement !== document.body) document.body.appendChild(b); return 'music'; }
    var share = null, all = document.querySelectorAll(short ? 'ytm-shorts-video-player button, shorts-video button, reel-action-bar-view-model button, .carousel-item button, button' : '.watch-below-the-player button, ytm-slim-video-metadata-section-renderer button, #top-level-buttons-computed button, ytd-watch-metadata button');
    for (var i = 0; i < all.length && !share; i++) {
      if (!/^share\b/i.test(all[i].getAttribute('aria-label') || '')) continue;
      var r = all[i].getBoundingClientRect();
      if (r.width > 0 && (!short || (r.top > 0 && r.bottom < innerHeight + 40))) share = all[i];
    }
    if (!share) return '';
    var item = share;
    while (item.parentElement && item.parentElement.children.length < 2) item = item.parentElement;
    if (short) { // the column on the right: one step further up, where Like, Comments and Share are under each other
      while (item.parentElement && item.parentElement.getBoundingClientRect().height < share.getBoundingClientRect().height * 2.5) item = item.parentElement;
    }
    // YouTube measures its row before it shows it, and never shows it when something is added meanwhile: wait for that (about four seconds at most).
    var raw = item.closest('[class*="Unmeasured"]');
    if (raw && (raw.__lgWait = (raw.__lgWait || 0) + 1) < 7) return b.isConnected ? 'row' : 'later';
    if (raw) { raw.style.setProperty('opacity', '1', 'important'); raw.style.setProperty('pointer-events', 'auto', 'important'); }
    if (b.previousElementSibling !== item) item.parentElement.insertBefore(b, item.nextSibling);
    return short ? 'short' : 'row';
  }
  function build() {
    var b = btn, id = videoId();
    if (!id) { if (b) { b.remove(); b.__wait = 0; } return; }
    if (!document.getElementById('lg-dl-css')) {
      var st = document.createElement('style'); st.id = 'lg-dl-css';
      st.textContent = '@keyframes lg-spin{to{transform:rotate(360deg)}}#mdm-dl{border:0;padding:0;margin:0;background:none;display:flex;align-items:center;justify-content:center;text-decoration:none;-webkit-tap-highlight-color:transparent;flex:none;box-sizing:border-box;font-family:Roboto,Arial,sans-serif}' +
        '#mdm-dl:active{opacity:.6}#mdm-dl.row{width:48px;height:48px;color:inherit}#mdm-dl.short{flex-direction:column;color:#fff;width:48px;margin:0 auto;padding:8px 0;font-size:12px;font-weight:500;line-height:18px;filter:drop-shadow(0 0 2px rgba(0,0,0,.4))}' +
        '#mdm-dl.short svg{width:32px!important;height:32px!important}#mdm-dl.music{position:fixed;right:60px;top:10px;width:40px;height:40px;border-radius:20px;background:rgba(255,255,255,.14);color:#fff;z-index:2147483000}' +
        '#mdm-dl.free{position:fixed;right:12px;bottom:72px;width:48px;height:48px;border-radius:24px;background:#272727;color:#f1f1f1;z-index:2147483000}';
      (document.head || document.documentElement).appendChild(st);
    }
    if (!b) {
      // Not a link: YouTube's page takes every link inside it for one of its own pages, and went blank on ours.
      b = btn = document.createElement('button'); b.id = 'mdm-dl'; b.type = 'button';
      ['pointerdown', 'mousedown', 'touchstart', 'touchend', 'click'].forEach(function (n) { b.addEventListener(n, function (e) { e.stopPropagation(); }, { passive: true }); });
      b.addEventListener('click', function () { location.href = b.__go; });
    }
    var short = /^\/shorts\//.test(location.pathname), where = place(b, short);
    if (where === 'later') return;
    if (!where) { // YouTube's row is not there (yet): after a few seconds a small round button instead, so there is always one
      b.__wait = (b.__wait || 0) + 1;
      if (b.__wait < 8 && !b.isConnected) return;
      where = 'free'; if (b.parentElement !== document.body) document.body.appendChild(b);
    } else b.__wait = 0;
    if (b.className !== where) b.className = where;
    if (where === 'row') { // the same colour as the buttons beside it
      var near = b.previousElementSibling && (b.previousElementSibling.querySelector('button') || b.previousElementSibling);
      if (near) { var col = getComputedStyle(near).color; if (b.style.color !== col) b.style.color = col; }
    } else if (b.style.color) b.style.color = '';
    var s = state[id] || {}, key = id + (s.s || '') + (s.p || 0) + where;
    if (b.__key !== key) {
      b.__key = key;
      b.textContent = '';
      b.appendChild(s.s === 'done' ? svg(DONE) : s.s === 'busy' ? ring(s.p || 0) : svg(ARROW));
      if (where === 'short') { var w = document.createElement('span'); w.textContent = s.s === 'done' ? 'Saved' : s.s === 'busy' ? (s.p || 0) + '%' : 'Download'; b.appendChild(w); }
      b.setAttribute('aria-label', s.s === 'done' ? 'Downloaded' : s.s === 'busy' ? 'Downloading, ' + (s.p || 0) + ' percent' : music ? 'Download song' : 'Download');
    }
    b.__go = 'mdmguard://download?u=' + encodeURIComponent(location.origin + '/watch?v=' + id) + (music ? '&k=music' : '');
  }
  window.__lgDl = function (d) { state = d || {}; build(); };
  build();
  setInterval(build, 600);
})();