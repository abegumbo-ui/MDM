// "Cover skin" for videos in the family Browser (added to each page by Guard.videoScript).
// A see-through layer is laid exactly over each video's picture (under the player's buttons); on every frame the phone's
// graphics chip paints a smooth grey shape wherever there is skin. Where that is, the phone's own model says
// several times a second (VideoSkin.java, asked by look() below); in between, and at every change of scene, the colour
// says it (the same rules as SkinMask.java), near the places the model named. A video that cannot be read (protected or from a site that forbids it) is covered
// completely. Nothing leaves the phone.
(function () {
  if (window.__mdmVideoSkin) return;
  window.__mdmVideoSkin = true;

  var CELL = 9; // how far around each point it looks, in CSS pixels: this is what makes the shape smooth
  var VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.0,1.0);}';
  var FS = [
    'precision mediump float;',
    'uniform sampler2D v,m,s;uniform vec2 size;uniform float cell,use;',
    'bool skin(vec3 c){c*=255.0;float r=c.r,g=c.g,b=c.b;',
    ' float mx=max(r,max(g,b)),mn=min(r,min(g,b));',
    ' if(!(r>95.0&&g>40.0&&b>20.0&&mx-mn>15.0&&abs(r-g)>15.0&&r>g&&r>b))return false;',
    ' float cb=128.0-0.168736*r-0.331264*g+0.5*b;float cr=128.0+0.5*r-0.418688*g-0.081312*b;',
    ' return cb>=77.0&&cb<=127.0&&cr>=133.0&&cr<=173.0;}',
    // Each point asks 21 points around it (nearer ones count more); the cover follows the outline with a soft edge.
    'void main(){float n=0.0,all=0.0;vec3 mean=vec3(0.0);',
    ' for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++){vec2 o=vec2(float(i),float(j));float d=dot(o,o);if(d>5.0)continue;',
    '  float k=1.0-d/8.0;all+=k;vec3 c=texture2D(v,(gl_FragCoord.xy+o*cell/2.0)/size).rgb;mean+=c*k;if(skin(c))n+=k;}',
    ' float t=smoothstep(0.24,0.40,n/all);',
    // m: how certain the model is of skin here (first number), and the most certain it is anywhere near (second).
    // s: the frame it looked at. Where the picture is another one by now (a hand comes into view), the colour counts until its next look.
    ' vec4 k=texture2D(m,gl_FragCoord.xy/size);vec3 was=abs(mean/all-texture2D(s,gl_FragCoord.xy/size).rgb);',
    ' float moved=smoothstep(0.07,0.13,max(was.r,max(was.g,was.b)));',
    ' float said=max(smoothstep(0.42,0.62,k.r),t*max(moved,smoothstep(0.12,0.35,k.a)));',
    ' t=mix(t,said,use);gl_FragColor=vec4(vec3(0.62)*t,t);}'
  ].join('\n');

  // A video shown full screen by itself could not carry the layer: full screen its box instead.
  try {
    var fs = function () { var p = this.parentElement; return p && p.requestFullscreen ? p.requestFullscreen() : Promise.reject(); };
    HTMLVideoElement.prototype.requestFullscreen = fs;
    HTMLVideoElement.prototype.webkitRequestFullscreen = fs;
    HTMLVideoElement.prototype.webkitEnterFullscreen = fs;
  } catch (e) {}

  // The layer sits right behind the video in the page, above its picture and under the player's own buttons and titles, and goes away with it.
  // left, top, width, height: where it has to be in the window.
  function put(layer, video, left, top, width, height) {
    if (layer.parentNode !== video.parentNode || layer.previousSibling !== video) video.parentNode.insertBefore(layer, video.nextSibling);
    var z = getComputedStyle(video).zIndex, s = layer.style;
    if (s.zIndex !== z) s.zIndex = z;
    if (width < 1) { s.width = '0'; return; }
    var now = layer.getBoundingClientRect(), k = layer.offsetWidth > 0 && now.width > 0 ? now.width / layer.offsetWidth : 1; // the player may be drawn smaller or larger
    if (!(k > 0.05 && k < 20)) k = 1;
    s.width = width / k + 'px'; s.height = height / k + 'px';
    var x = (parseFloat(s.left) || 0) + (left - now.left) / k, y = (parseFloat(s.top) || 0) + (top - now.top) / k;
    if (Math.abs(left - now.left) > 0.3) s.left = x + 'px';
    if (Math.abs(top - now.top) > 0.3) s.top = y + 'px';
  }

  // ---- asking the phone's model where the skin is ----
  var SPOTS = 64, STALE = 1100, EVERY = 130, NUDE_EVERY = 1300, SLOW = 800;
  var paper = document.createElement('canvas'), tiny = document.createElement('canvas'), waiting = {}, n = 0, off = false, misses = 0;
  paper.width = paper.height = 256; tiny.width = tiny.height = 12;

  /** Sends one picture; then(answer) gets {w, m, nude} or {}. */
  function ask(data, then) {
    var bridge = window.MdmSkin;
    if (bridge && bridge.look) {
      var id = ++n; waiting[id] = then;
      setTimeout(function () { if (waiting[id]) { delete waiting[id]; then({}); } }, 3000);
      bridge.look(String(id), data);
      return;
    }
    fetch('https://ask.mdm.invalid/skin', { method: 'POST', body: data, headers: { 'Content-Type': 'text/plain' }, cache: 'no-store' })
      .then(function (r) { return r.json(); }).then(then).catch(function () { then({}); });
  }
  if (window.MdmSkin) window.__mdmSkinSaid = function (id, a) { var f = waiting[id]; if (f) { delete waiting[id]; f(a || {}); } };

  /** A few points of the frame, to notice when the scene changes: what the model said about the one before is worth nothing then. */
  function points(video) {
    var t = tiny.getContext('2d', { willReadFrequently: true });
    t.drawImage(video, 0, 0, 12, 12);
    return t.getImageData(0, 0, 12, 12).data;
  }
  function changed(a, b) {
    if (!a || !b) return true;
    var d = 0;
    for (var i = 0; i < a.length; i += 4) d += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
    return d / (a.length / 4 * 3) > 26;
  }

  /** The model's 64 x 64 spots, each with the most certain one within a few spots beside it (somebody moves until the next answer). */
  function widened(m) {
    var raw = atob(m), a = new Uint8Array(SPOTS * SPOTS), b = new Uint8Array(SPOTS * SPOTS), out = new Uint8Array(SPOTS * SPOTS * 2), r = 5, x, y, k, most;
    for (var i = 0; i < a.length; i++) a[i] = raw.charCodeAt(i);
    for (y = 0; y < SPOTS; y++) for (x = 0; x < SPOTS; x++) { most = 0; for (k = Math.max(0, x - r); k <= Math.min(SPOTS - 1, x + r); k++) if (a[y * SPOTS + k] > most) most = a[y * SPOTS + k]; b[y * SPOTS + x] = most; }
    for (y = 0; y < SPOTS; y++) for (x = 0; x < SPOTS; x++) { most = 0; for (k = Math.max(0, y - r); k <= Math.min(SPOTS - 1, y + r); k++) if (b[k * SPOTS + x] > most) most = b[k * SPOTS + x]; out[2 * (y * SPOTS + x)] = a[y * SPOTS + x]; out[2 * (y * SPOTS + x) + 1] = most; }
    return out;
  }

  function look(video, st) {
    try { st.at = points(video); } catch (e) { return; }
    var now = Date.now(), nude = now - (st.nudeAt || 0) > NUDE_EVERY;
    if (off && !nude || st.asking || now - (st.asked || 0) < EVERY || video.readyState < 2) return;
    if (video.paused && st.still && st.known && video.currentTime === st.time && !changed(st.seen, st.at)) { st.known = now; return; } // the same still picture
    st.asking = true; st.asked = now; st.time = video.currentTime; st.still = video.paused;
    var seen = st.at, data;
    if (nude) st.nudeAt = now;
    try {
      paper.getContext('2d').drawImage(video, 0, 0, 256, 256);
      data = paper.toDataURL('image/jpeg', 0.72) + (nude ? '#n' : '');
      if (!st.draft) { st.draft = document.createElement('canvas'); st.small = document.createElement('canvas'); st.draft.width = st.draft.height = st.small.width = st.small.height = SPOTS; }
      st.draft.getContext('2d').drawImage(paper, 0, 0, SPOTS, SPOTS);
    } catch (e) { st.asking = false; return; }
    ask(data, function (a) {
      st.asking = false;
      var took = Date.now() - now;
      if (nude && typeof a.nude === 'boolean') { st.clean = a.nude ? 0 : (st.clean || 0) + 1; if (a.nude) st.nude = true; else if (st.clean >= 2) st.nude = false; }
      if (off) return;
      if (!a.m || a.w !== SPOTS) { if (++misses > 4) off = true; return; } // no model here: by colour alone
      misses = 0;
      if (window.__mdmVideoSkinTest) (window.__mdmTook = window.__mdmTook || []).push(took);
      if (took > SLOW) { if ((st.slow = (st.slow || 0) + 1) > 6) off = true; st.known = 0; } else st.slow = 0; // too slow to be of use on this phone
      st.small.getContext('2d').drawImage(st.draft, 0, 0);
      st.fresh = widened(a.m); st.seen = seen; st.known = Date.now();
    });
  }

  function cover(video) {
    if (video.__mdm) return;
    var canvas = document.createElement('canvas');
    canvas.style.cssText = 'position:absolute;pointer-events:none;left:0;top:0;width:0;height:0;margin:0;padding:0;border:0;max-width:none;max-height:none;';
    var gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, preserveDrawingBuffer: !!window.__mdmVideoSkinTest });
    var st = { canvas: canvas, gl: gl, blocked: false };
    video.__mdm = st;
    try { video.setAttribute('controlslist', 'nofullscreen'); } catch (e) {}
    if (gl) {
      var sh = function (type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
      var prog = gl.createProgram();
      gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
      gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
      gl.linkProgram(prog);
      gl.useProgram(prog);
      var buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      var loc = gl.getAttribLocation(prog, 'p');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      var tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      var spots = st.spots = gl.createTexture(); // what the model said: 64 x 64 spots
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, spots);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE_ALPHA, 1, 1, 0, gl.LUMINANCE_ALPHA, gl.UNSIGNED_BYTE, new Uint8Array(2));
      st.frame = gl.createTexture(); // the frame it said that about
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, st.frame);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array(3));
      gl.uniform1i(gl.getUniformLocation(prog, 's'), 2);
      gl.uniform1i(gl.getUniformLocation(prog, 'v'), 0);
      gl.uniform1i(gl.getUniformLocation(prog, 'm'), 1);
      gl.activeTexture(gl.TEXTURE0);
      st.uUse = gl.getUniformLocation(prog, 'use');
      st.uSize = gl.getUniformLocation(prog, 'size');
      st.uCell = gl.getUniformLocation(prog, 'cell');
    }
    var draw = function () {
      if (!video.isConnected) { canvas.remove(); return; }
      // Where the picture really is inside the video's box (videos keep their shape: "contain").
      var r = video.getBoundingClientRect(), vw = video.videoWidth, vh = video.videoHeight;
      if (!vw || !vh || r.width < 2 || r.height < 2 || getComputedStyle(video).visibility === 'hidden') { put(canvas, video, 0, 0, 0, 0); return; }
      var fit = getComputedStyle(video).objectFit, s = fit === 'cover' ? Math.max(r.width / vw, r.height / vh) : fit === 'fill' ? 0 : Math.min(r.width / vw, r.height / vh);
      var dw = s ? vw * s : r.width, dh = s ? vh * s : r.height;
      var left = r.left + (r.width - dw) / 2, top = r.top + (r.height - dh) / 2;
      put(canvas, video, left, top, dw, dh);
      var w = Math.max(1, Math.round(dw)), h = Math.max(1, Math.round(dh));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      if (!gl || st.blocked) { coverAll(); return; }
      if (st.nude) { coverAll(); look(video, st); return; }
      try {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, video);
      } catch (e) {
        st.blocked = true; // the site does not let its video be read: cover it completely
        coverAll();
        return;
      }
      look(video, st);
      if (st.fresh) { // a new answer of the model
        gl.activeTexture(gl.TEXTURE1);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE_ALPHA, SPOTS, SPOTS, 0, gl.LUMINANCE_ALPHA, gl.UNSIGNED_BYTE, st.fresh);
        gl.activeTexture(gl.TEXTURE2);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, st.small);
        gl.activeTexture(gl.TEXTURE0);
        st.fresh = null;
      }
      gl.uniform1f(st.uUse, st.known && Date.now() - st.known < STALE && !changed(st.seen, st.at) ? 1 : 0);
      gl.viewport(0, 0, w, h);
      gl.uniform2f(st.uSize, w, h);
      gl.uniform1f(st.uCell, CELL);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    function coverAll() {
      if (gl) { gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0.62, 0.62, 0.62, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
      else canvas.style.background = '#9e9e9e';
    }
    var loop = function () {
      draw();
      if (!video.isConnected) return;
      if (video.requestVideoFrameCallback && !video.paused) {
        // After the last frame before a stop no other one comes: then the still picture is looked at all the same.
        var gone = false, next = function () { if (gone) return; gone = true; loop(); };
        video.requestVideoFrameCallback(next);
        setTimeout(next, 200);
      } else requestAnimationFrame(loop);
    };
    loop();
  }

  function scan() { var vs = document.getElementsByTagName('video'); for (var i = 0; i < vs.length; i++) cover(vs[i]); }
  scan();
  new MutationObserver(scan).observe(document.documentElement, { childList: true, subtree: true });
})();
