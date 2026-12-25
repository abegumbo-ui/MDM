// The family Browser and the YouTube / YouTube Music add-ons: on the home page (its own feed emptied), shows
// "Ask for ...", "My channels", "My videos" (or "Your music") -- what the parent allowed on the dashboard -- in
// YouTube's own style, with a Download button under each item when downloads are on.
// __MDM_DATA__ is replaced with {"channels":[{"h":"@x","t":"Name","i":"pic"}],"videos":[{"v":"id","t":"Title","i":"pic"}],
//   "ask":true,"downloads":[{"v":"id","t":"Title","i":"pic"}],"music":false,"dl":true,"nopics":false}.
(function (data) {
  if (window.__mdmShelf) return;
  window.__mdmShelf = true;
  if (data) { data.downloads = data.downloads || []; data.channels = data.channels || []; data.videos = data.videos || []; }
  if (!data || (!data.channels.length && !data.videos.length && !data.ask && !data.downloads.length && !data.dl)) return;
  var music = !!data.music;
  var dlOn = !!data.dl;
  var have = {};
  data.downloads.forEach(function (d) { have[d.v] = 1; });
  // Its own panel over the home page (between the top bar and bottom bar), so nothing of the page's own feed
  // can fade or hide it.
  // The same look for the home panel (#mdm-shelf, fixed) and the list under a video (#mdm-more, in the page).
  function rules(list) {
    return list.map(function (r) { return ['#mdm-shelf', '#mdm-more'].map(function (s) { return s + r[0]; }).join(',') + '{' + r[1] + '}'; }).join('');
  }
  var css = '#mdm-shelf{position:fixed;left:0;right:0;z-index:1;overflow-y:auto;font-family:Roboto,Arial,sans-serif;padding:12px 12px 24px;box-sizing:border-box;color:#0f0f0f;background:#fff;opacity:1}' +
    '#mdm-more{font-family:Roboto,Arial,sans-serif;padding:12px 12px 24px;box-sizing:border-box;color:#0f0f0f;background:#fff;opacity:1;clear:both}' +
    '#mdm-shelf.dark,#mdm-more.dark{color:#f1f1f1;background:#0f0f0f}' +
    rules([
      [' *', 'opacity:1'],
      [' h3', 'font-size:18px;font-weight:700;margin:8px 0 12px'],
      [' .ask', 'display:inline-flex;align-items:center;gap:8px;margin:4px 8px 8px 0;height:36px;padding:0 14px;border-radius:18px;background:rgba(0,0,0,.06);color:#0f0f0f;text-decoration:none;font-size:14px;font-weight:500'],
      ['.dark .ask', 'background:#272727;color:#f1f1f1'],
      [' .ask svg', 'width:20px;height:20px;fill:currentColor;display:block'],
      [' .ask:active', 'opacity:.6'],
      [' .row', 'display:flex;gap:14px;overflow-x:auto;padding-bottom:8px'],
      [' .ch', 'flex:0 0 auto;width:76px;text-align:center;color:inherit;text-decoration:none;font-size:12px'],
      [' .ch img', 'width:64px;height:64px;border-radius:50%;object-fit:cover;background:#ccc;display:block;margin:0 auto 6px'],
      [' .ch span', 'display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden'],
      [' .vids', 'display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:16px'],
      [' .vw', 'display:block'],
      [' .v', 'color:inherit;text-decoration:none'],
      [' .v img', 'width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:12px;background:#ccc;display:block'],
      // YouTube Music: square album-art cards, like the real app.
      [' .vids.m', 'grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:14px'],
      [' .vids.m .v img', 'aspect-ratio:1/1;border-radius:8px'],
      [' .vids.m .v div', 'font-size:13px;line-height:18px;margin-top:6px'],
      [' .v div', 'font-size:14px;font-weight:500;line-height:20px;margin-top:8px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden'],
      [' .dl', 'display:inline-block;margin:8px 0 2px;padding:7px 14px;border-radius:16px;background:rgba(0,0,0,.06);color:inherit;text-decoration:none;font-size:13px;font-weight:500'],
      ['.dark .dl', 'background:#272727'],
      [' .dl.done', 'background:none !important;color:#8a8a8a;padding:7px 0'],
    ]);
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }
  // Home, and for YouTube Music also Library (where the downloaded songs live).
  function chip(path, text, href) {
    var a = el('a', 'ask'), s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    s.setAttribute('viewBox', '0 0 24 24'); p.setAttribute('d', path); p.setAttribute('fill-rule', 'evenodd'); s.appendChild(p); a.appendChild(s);
    a.appendChild(el('span', null, text)); a.href = href; return a;
  }
  function isHome() { var p = location.pathname; return p === '/' || p === '' || (music && (p === '/library' || p.indexOf('/library/') === 0)); }
  function isDark() {
    var h = document.documentElement;
    return h.hasAttribute('dark') || h.hasAttribute('darker-dark-theme') || (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
  }
  function place(box) {
    var top = 0, bottom = 0;
    var head = document.querySelector('ytm-mobile-topbar-renderer, #header-bar, #masthead-container, ytmusic-nav-bar');
    if (head) top = Math.max(0, head.getBoundingClientRect().bottom);
    // The bottom bars: the tabs, and (YouTube Music) the bar of the song that is playing; the list stops above whichever is higher.
    var bars = ['ytm-pivot-bar-renderer', 'ytmusic-pivot-bar-renderer', 'ytmusic-player-bar'];
    for (var bi = 0; bi < bars.length; bi++) {
      var bar = document.querySelector(bars[bi]);
      if (!bar) continue;
      var r = bar.getBoundingClientRect();
      if (r && r.height !== 0 && r.top > 0) bottom = Math.max(bottom, innerHeight - r.top);
    }
    box.style.top = (top || 48) + 'px';
    box.style.bottom = bottom + 'px';
    box.className = isDark() ? 'dark' : '';
  }
  function addCss() {
    if (document.getElementById('mdm-shelf-css')) return;
    var st = el('style'); st.id = 'mdm-shelf-css'; st.textContent = css; (document.head || document.documentElement).appendChild(st);
  }
  function playingId() {
    var m = /[?&]v=([A-Za-z0-9_-]{11})/.exec(location.search);
    return m ? m[1] : '';
  }
  // Where an item is watched / listened to, and the address its download is made from.
  function pageOf(id) { return location.origin + '/watch?v=' + id; }
  function dlAddress(id) { return (music ? 'https://music.youtube.com/watch?v=' : 'https://www.youtube.com/watch?v=') + id; }
  function dlButton(v) {
    if (!dlOn) return null;
    if (have[v.v]) return el('span', 'dl done', 'Downloaded');
    var a = el('a', 'dl', 'Download');
    a.href = 'mdmguard://download?u=' + encodeURIComponent(dlAddress(v.v)) + (music ? '&k=music' : '');
    return a;
  }
  // One picture + title that opens the item, and (when downloads are on) its Download button under it.
  function tile(v, target, withDownload) {
    var w = el('div', 'vw');
    var a = el('a', 'v'); a.href = target;
    // "Show song pictures" off (nopics): only the title, no picture and no empty picture area.
    if (!data.nopics) { var img = el('img'); img.alt = ''; img.loading = 'lazy'; img.src = v.i || ('https://i.ytimg.com/vi/' + v.v + '/mqdefault.jpg'); a.appendChild(img); }
    a.appendChild(el('div', null, v.t || (music ? 'Song' : 'Video')));
    w.appendChild(a);
    if (withDownload) { var d = dlButton(v); if (d) w.appendChild(d); }
    return w;
  }
  // Deleting is on the Downloads page (the three dots of each line).
  function downloadedTile(v) { return tile(v, 'mdmguard://play?id=' + v.v, false); }
  function downloadedGrid() {
    var g = el('div', music ? 'vids m' : 'vids');
    data.downloads.forEach(function (v) { g.appendChild(downloadedTile(v)); });
    return g;
  }
  function channelsRow() {
    var row = el('div', 'row');
    data.channels.forEach(function (c) {
      var a = el('a', 'ch'); a.href = location.origin + '/' + c.h;
      var img = el('img'); img.alt = ''; img.loading = 'lazy'; if (c.i) img.src = c.i; a.appendChild(img);
      a.appendChild(el('span', null, c.t || c.h)); row.appendChild(a);
    });
    return row;
  }
  // Under a video / song: the other items YouTube suggests that are not allowed are gone (youtube_cover.js); here is
  // what is allowed instead, so there is something to watch next.
  function buildMore() {
    var box = document.getElementById('mdm-more');
    var watch = location.pathname === '/watch';
    var now = playingId();
    var vids = data.videos.filter(function (v) { return v.v !== now; });
    var dls = data.downloads.filter(function (v) { return v.v !== now; });
    if (!watch || (!vids.length && !data.channels.length && !dls.length)) { if (box) box.remove(); return; }
    if (box && box.isConnected && box.getAttribute('data-for') === now) { box.className = isDark() ? 'dark' : ''; return; }
    if (box) box.remove();
    addCss();
    box = el('div'); box.id = 'mdm-more'; box.setAttribute('data-for', now); box.className = isDark() ? 'dark' : '';
    if (dls.length) {
      box.appendChild(el('h3', null, 'Downloaded'));
      var dgrid = el('div', music ? 'vids m' : 'vids');
      dls.forEach(function (v) { dgrid.appendChild(downloadedTile(v)); });
      box.appendChild(dgrid);
    }
    if (vids.length) {
      box.appendChild(el('h3', null, 'More from your list'));
      var grid = el('div', music ? 'vids m' : 'vids');
      vids.forEach(function (v) { grid.appendChild(tile(v, pageOf(v.v), true)); });
      box.appendChild(grid);
    }
    if (data.channels.length) {
      box.appendChild(el('h3', null, 'My channels'));
      box.appendChild(channelsRow());
    }
    var host = document.querySelector('ytm-single-column-watch-next-results-renderer, ytm-watch, #secondary-inner, #secondary, #primary-inner') || document.body;
    if (host) host.appendChild(box);
  }
  function build() {
    buildMore();
    var box = document.getElementById('mdm-shelf');
    if (!isHome()) { if (box) box.remove(); return; }
    if (box && box.isConnected) { place(box); return; }
    var host = document.body;
    if (!host) return;
    addCss();
    box = el('div'); box.id = 'mdm-shelf';
    if (data.ask) {
      box.appendChild(chip('M11.2 5h1.6v6.200H19v1.600h-6.200V19h-1.600v-6.200H5v-1.600h6.200z', music ? 'Ask for a song, album or artist' : 'Ask for a channel or video', 'mdmguard://ask'));
    }
    if (dlOn || data.downloads.length) { // the Downloads screen: what is downloading (progress, Cancel) and what is downloaded (Play, Delete)
      box.appendChild(chip('M11.2 3.8h1.6v12.3l5.1-5.1 1.1 1.1-7 7-7-7 1.1-1.1 5.1 5.1zM5 19.4h14V21H5z', 'Downloads', 'mdmguard://downloads'));
    }
    if (data.downloads.length) {
      box.appendChild(el('h3', null, 'Downloaded'));
      box.appendChild(downloadedGrid());
    }
    if (data.channels.length) {
      box.appendChild(el('h3', null, 'My channels'));
      box.appendChild(channelsRow());
    }
    if (data.videos.length) {
      box.appendChild(el('h3', null, music ? 'Your music' : 'My videos'));
      var grid = el('div', music ? 'vids m' : 'vids');
      data.videos.forEach(function (v) { grid.appendChild(tile(v, pageOf(v.v), true)); });
      box.appendChild(grid);
    }
    if (music && !data.videos.length && !data.downloads.length) {
      box.appendChild(el('h3', null, 'Your music'));
      box.appendChild(el('div', null, 'Nothing is allowed yet. Use “Ask for a song, album or artist” above, or search, and your parent gets it.'));
    }
    host.appendChild(box);
    place(box);
  }
  build();
  setInterval(build, 500);

  // YouTube Music, "Only what I allow": playback stays inside the approved songs. When a song ends, or Next / Previous is tapped, the
  // next approved one plays (the list goes round and round); a song that is not approved is stopped and replaced by an approved one.
  if (music && data.videos.length) {
    var ids = data.videos.map(function (v) { return v.v; });
    window.__mdmApprovedIds = ids; // music_ask.js: these songs need no "Ask" button
    var step = function (from, by) { var i = ids.indexOf(from); return ids[((i < 0 ? 0 : i + by) % ids.length + ids.length) % ids.length]; };
    var play = function (id) { location.replace(location.origin + '/watch?v=' + id); };
    setInterval(function () {
      if (location.pathname !== '/watch') return;
      var cur = playingId();
      var vid = document.querySelector('video');
      if (cur && ids.indexOf(cur) < 0) { if (vid && vid.pause) vid.pause(); play(ids[0]); return; }
      if (vid && !vid.__mdmEnd) {
        vid.__mdmEnd = true;
        vid.addEventListener('ended', function (e) {
          e.stopImmediatePropagation();
          if (ids.length === 1) { vid.currentTime = 0; vid.play(); } else play(step(playingId(), 1));
        }, true);
      }
    }, 400);
    document.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('.next-button, .previous-button') : null;
      if (!b || location.pathname !== '/watch') return;
      e.preventDefault(); e.stopPropagation();
      var back = b.className.indexOf('previous-button') >= 0;
      if (ids.length === 1) { var v1 = document.querySelector('video'); if (v1) { v1.currentTime = 0; v1.play(); } } else play(step(playingId(), back ? -1 : 1));
    }, true);
  }
})(__MDM_DATA__);
