// A "Download" button on a YouTube video page or a YouTube Music song page (the YouTube / Music icons and the Browser,
// inside the MDM app). It opens mdmguard://download?u=<this page>, which the app answers by starting the download.
// On YouTube Music the file is the song's sound only (&k=music).
(function () {
  if (window.__mdmDownload) return;
  window.__mdmDownload = true;
  var music = location.hostname === 'music.youtube.com';
  function build() {
    var b = document.getElementById('mdm-dl');
    var watch = location.pathname === '/watch' && /[?&]v=[A-Za-z0-9_-]{11}/.test(location.search);
    if (!watch) { if (b) b.remove(); return; }
    if (!b) {
      b = document.createElement('a');
      b.id = 'mdm-dl';
      b.textContent = music ? '⬇' : '⬇  Download';
      if (music) b.setAttribute('aria-label', 'Download song');
      // On Music the player's own buttons fill the bottom, so it is a round one at the top, left of the three dots.
      b.style.cssText = 'position:fixed;' + (music ? 'right:60px;top:10px;width:40px;height:40px;line-height:40px;text-align:center;border-radius:20px;background:rgba(255,255,255,.14);' : 'right:14px;bottom:76px;padding:12px 18px;border-radius:24px;background:#4F46E5;box-shadow:0 2px 8px rgba(0,0,0,.3);') + 'z-index:2147483000;color:#fff;font-family:Roboto,Arial,sans-serif;font-weight:500;font-size:' + (music ? 18 : 15) + 'px;text-decoration:none';
      (document.body || document.documentElement).appendChild(b);
    }
    b.href = 'mdmguard://download?u=' + encodeURIComponent(location.href) + (music ? '&k=music' : '');
  }
  build();
  setInterval(build, 700);
})();
