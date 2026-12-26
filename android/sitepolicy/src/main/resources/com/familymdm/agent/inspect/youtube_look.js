// Our YouTube icon only: makes YouTube's phone page sit like the YouTube app.
//  - A video page starts with the player right under the status bar (no logo bar, no "Open App"), with an arrow to leave it, and with its sound on.
//  - "You" shows what is on this phone (the downloads) instead of a page that asks to sign in.
// __MDM_DATA__ is replaced with {"signIn":false,"dl":true,"downloads":[{"v":"id","t":"Title","i":"pic","c":"channel","d":seconds}],"ask":false}.
(function (data) {
  if (window.__lgLook) { window.__lgLook(data); return; }
  data = data || {};
  var st = document.createElement('style');
  st.id = 'lg-look-css';
  st.textContent = [
    // the video page
    'html.lg-watch ytm-mobile-topbar-renderer,html.lg-watch .mobile-topbar-header-background{display:none!important}',
    'html.lg-watch #player-container-id{top:0!important}',
    'html.lg-watch .page-container{margin-top:-48px!important}',
    'html.lg-watch ytm-engagement-panel,html.lg-watch panel-container{top:auto}',
    'html.lg-nosign .mobile-topbar-header-sign-in-button,html.lg-watch .mobile-topbar-header-sign-in-button{display:none!important}',
    '#lg-down{display:none;position:absolute;left:0;top:0;width:48px;height:48px;padding:12px;border:0;background:none;color:#fff;z-index:60;box-sizing:border-box}',
    '#lg-down svg{width:24px;height:24px;fill:#fff;display:block;filter:drop-shadow(0 0 2px rgba(0,0,0,.6))}',
    '#player-control-overlay.fadein #lg-down{display:block}',
    // YouTube's big white "tap to unmute" square is not needed: the sound is on
    'html.lg-watch .ytp-unmute,html.lg-shorts .ytp-unmute{display:none!important}',
    'html.lg-shorts ytm-home-logo{visibility:hidden}', // the app shows no logo over a Short
    // "You"
    '#lg-you{position:fixed;left:0;right:0;top:48px;z-index:3;overflow-y:auto;background:#0f0f0f;color:#f1f1f1;font-family:Roboto,Arial,sans-serif;box-sizing:border-box;padding-bottom:24px}',
    '#lg-you *{box-sizing:border-box}',
    '#lg-you svg{width:24px;height:24px;fill:currentColor;display:block;flex:none}',
    '#lg-you .hd{display:flex;align-items:center;padding:14px 16px 12px;color:inherit;text-decoration:none}',
    '#lg-you .hd b{flex:1;font-size:18px;font-weight:700}',
    '#lg-you .hd span{border:1px solid #3f3f3f;border-radius:16px;height:32px;line-height:30px;padding:0 13px;font-size:14px;font-weight:500}',
    '#lg-you .row{display:flex;gap:12px;overflow-x:auto;padding:0 16px;scrollbar-width:none}',
    '#lg-you .row::-webkit-scrollbar{display:none}',
    '#lg-you .c{flex:none;width:150px;color:inherit;text-decoration:none}',
    '#lg-you .th{position:relative;height:84px;border-radius:8px;background:#272727 center/cover}',
    '#lg-you .th i{position:absolute;right:4px;bottom:4px;background:rgba(0,0,0,.6);border-radius:4px;padding:1px 4px;font:500 12px Roboto,Arial,sans-serif;color:#fff}',
    '#lg-you .t{font-size:13px;line-height:18px;margin-top:8px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}',
    '#lg-you .s{font-size:12px;line-height:16px;color:#aaa;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '#lg-you .no{padding:2px 16px 6px;font-size:14px;line-height:20px;color:#aaa}',
    '#lg-you .l{display:flex;align-items:center;gap:22px;height:48px;padding:0 16px;color:inherit;text-decoration:none;font-size:16px}',
    '#lg-you .l:active,#lg-you .c:active,#lg-you .hd:active{opacity:.6}',
    '#lg-you hr{border:0;border-top:1px solid rgba(255,255,255,.12);margin:18px 0 6px}',
  ].join('');
  (document.head || document.documentElement).appendChild(st);

  var P = {
    down: 'M12 15.4l-6.7-6.7 1.4-1.4 5.3 5.3 5.3-5.3 1.4 1.4z',
    ask: 'M12 4c4.4 0 8 3.6 8 8s-3.6 8-8 8H4v-8c0-4.4 3.6-8 8-8zm0 2a6 6 0 00-6 6v6h6a6 6 0 000-12zm-1 3h2v2h2v2h-2v2h-2v-2H9v-2h2z',
  };
  function svg(d) {
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    s.setAttribute('viewBox', '0 0 24 24'); p.setAttribute('d', d); s.appendChild(p); return s;
  }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function link(cls, href) { var a = el('a', cls); a.href = href; return a; }
  function len(s) { s = Math.round(s); var h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = ('0' + (s % 60)).slice(-2); return h ? h + ':' + ('0' + m).slice(-2) + ':' + x : m + ':' + x; }

  // ---- the video page: an arrow to leave it, where the app has it
  var sounded = '';
  function watch() {
    var over = document.getElementById('player-control-overlay');
    if (over && !document.getElementById('lg-down')) {
      var b = el('button'); b.id = 'lg-down'; b.setAttribute('aria-label', 'Back'); b.appendChild(svg(P.down));
      b.addEventListener('click', function (e) { e.stopPropagation(); e.preventDefault(); if (history.length > 1) history.back(); else location.href = 'https://m.youtube.com/'; }, true);
      over.appendChild(b);
    }
    // The sound: only the mute YouTube puts on by itself, once per video. Whoever mutes it afterwards keeps it muted.
    var mp = document.getElementById('movie_player'), id = (/[?&]v=([\w-]{11})/.exec(location.search) || [])[1] || location.pathname;
    if (mp && mp.unMute && sounded !== id && mp.getPlayerState && mp.getPlayerState() === 1) {
      sounded = id;
      if (mp.isMuted() || document.querySelector('.ytp-unmute')) { mp.unMute(); if (mp.getVolume && mp.getVolume() === 0) mp.setVolume(100); }
    }
  }

  // ---- "You"
  function isYou() { return /^\/feed\/(you|library)\b/.test(location.pathname) || location.pathname === '/account'; }
  function signedIn() { return !!document.querySelector('ytm-mobile-topbar-renderer img, ytm-pivot-bar-item-renderer img'); }
  function you() {
    var box = document.getElementById('lg-you');
    if (!isYou() || signedIn()) { if (box) box.remove(); return; }
    var bar = document.querySelector('ytm-pivot-bar-renderer'), low = bar ? Math.max(0, innerHeight - bar.getBoundingClientRect().top) : 0;
    var key = JSON.stringify(data);
    if (box && box.__key === key) { box.style.bottom = low + 'px'; return; }
    if (box) box.remove();
    box = el('div'); box.id = 'lg-you'; box.__key = key; box.style.bottom = low + 'px';
    var list = data.downloads || [];
    if (data.dl || list.length) {
      var h = link('hd', 'mdmguard://downloads'); h.appendChild(el('b', '', 'Downloads')); h.appendChild(el('span', '', 'View all')); box.appendChild(h);
      if (list.length) {
        var r = el('div', 'row');
        list.slice(0, 12).forEach(function (v) {
          var a = link('c', 'mdmguard://play?id=' + v.v), th = el('div', 'th');
          th.style.backgroundImage = 'url("' + String(v.i || 'https://i.ytimg.com/vi/' + v.v + '/mqdefault.jpg').replace(/["\\\n]/g, '') + '")';
          if (v.d) th.appendChild(el('i', '', len(v.d)));
          a.appendChild(th); a.appendChild(el('div', 't', v.t || 'Video')); if (v.c) a.appendChild(el('div', 's', v.c)); r.appendChild(a);
        });
        box.appendChild(r);
      } else box.appendChild(el('div', 'no', 'Videos you download play here without internet.'));
    }
    if (data.ask) { box.appendChild(el('hr')); var q = link('l', 'mdmguard://ask'); q.appendChild(svg(P.ask)); q.appendChild(el('span', '', 'Ask for a channel or video')); box.appendChild(q); }
    // Our links are ours: kept away from the page, which would take them for its own.
    box.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a'); if (!a) return;
      e.preventDefault(); e.stopPropagation(); location.href = a.href;
    }, true);
    document.body.appendChild(box);
  }

  // "Watch in YouTube app" pop-ups: there is no YouTube app to go to. Closed with their own X; if that does nothing, put out of sight.
  var turn = 0;
  function noAppBox() {
    if (turn++ % 3) return;
    var l = document.querySelectorAll('button,a');
    for (var i = 0; i < l.length; i++) {
      if (!/^\s*(watch|open|continue|try it|view)( it)? in (the )?(youtube )?app\s*$|^\s*(get|use) the( youtube)? app\s*$/i.test(l[i].textContent || '')) continue;
      var r = l[i].getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      var box = l[i].parentElement, x = null;
      while (box && box !== document.body && !x) {
        var bs = box.querySelectorAll('button');
        for (var k = 0; k < bs.length && !x; k++) if (bs[k] !== l[i] && !(bs[k].textContent || '').trim()) x = bs[k];
        if (!x) box = box.parentElement;
      }
      if (x && !x.__lgTried) { x.__lgTried = true; x.click(); return; }
      while (box && box.parentElement && box.parentElement !== document.body && getComputedStyle(box).position !== 'fixed') box = box.parentElement;
      if (box && box !== document.body && getComputedStyle(box).position === 'fixed') { box.style.setProperty('display', 'none', 'important'); document.body.style.overflow = ''; }
      return;
    }
  }

  function tick() {
    var h = document.documentElement;
    h.classList.toggle('lg-watch', location.pathname === '/watch');
    h.classList.toggle('lg-nosign', !data.signIn);
    var short = /^\/shorts\//.test(location.pathname);
    h.classList.toggle('lg-shorts', short);
    if (short || location.pathname === '/watch') watch();
    you();
    noAppBox();
  }
  window.__lgLook = function (d) { if (d) data = d; tick(); };
  tick();
  setInterval(tick, 400);
})(__MDM_DATA__);