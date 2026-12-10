/* KEVIN sky: one set of points that (1) shatter out of the failing chat window, (2) fly together into the KEVIN
   letters, (3) drift out into the faint star field that stays behind the rest of the page.
   The main timeline drives it by writing to KVSky.st (shatter, gather, word, release, stars). */
(function () {
  'use strict';
  var cv = document.getElementById('sky');
  if (!cv || !cv.getContext || document.documentElement.className.indexOf('js') < 0) return;
  var ctx = cv.getContext('2d');
  var DPR = Math.min(2, window.devicePixelRatio || 1);
  var W = 0, H = 0, phone = false;
  var P = [];           // particles
  var starPoints = [];
  var hasPaint = false;
  var framePending = false;
  var inkColor = '#e02e0d';  // The original filtered color, painted directly into the canvas.
  var sprite;           // one round point, drawn once
  var shatter = 0;
  var st = {
    // The timeline starts and reverses the particle pass through this property.
    get shatter() { return shatter; },
    set shatter(value) { shatter = value; wake(); },
    gather: 0, release: 0, stars: 0, word: 1, hush: 0, chat: null, kv: null };
  var word = null;      // the solid KEVIN, drawn from the SAME glyph picture the points are sampled from
  var t0 = performance.now();
  var scrollY = 0;
  // ?kv=burst: every star is born in the KEVIN letters and blown out into place (the extra points stay as faint stars)
  var BURST = /[?&]kv=burst/.test(location.search);

  function makeSprite() {
    sprite = document.createElement('canvas');
    sprite.width = sprite.height = 32;
    var g = sprite.getContext('2d');
    g.fillStyle = inkColor;
    g.beginPath(); g.arc(16, 16, 15, 0, Math.PI * 2); g.fill();
  }

  function rnd(a, b) { return a + Math.random() * (b - a); }
  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function eo(t) { return 1 - Math.pow(1 - t, 3); }
  function eio(t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }

  function size() {
    var r = cv.getBoundingClientRect();
    var w = Math.round(r.width), h = Math.round(r.height);
    if (w === W && Math.abs(h - H) < 2) return false;
    W = w; H = h; phone = W < 760;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    return true;
  }

  function build() {
    var n = phone ? 1000 : 1800;
    P = [];
    // even coverage: one star per jittered grid cell
    var cols = Math.ceil(Math.sqrt(n * W / H)), rows = Math.ceil(n / cols), k = 0;
    for (var y = 0; y < rows; y++) for (var x = 0; x < cols; x++) {
      if (k++ >= n) break;
      P.push({
        sx: (x + rnd(.1, .9)) / cols, sy: (y + rnd(.1, .9)) / rows,
        sr: Math.random() < .08 ? rnd(1.1, 1.6) : rnd(.45, .95),
        sa: Math.random() < .1 ? rnd(.55, .85) : rnd(.14, .42),
        ph: rnd(0, 6.28), sp: rnd(.25, .9), dep: rnd(.2, 1),
        ox: 0, oy: 0, row: 0, col: Math.random() < .55 ? '#2A2E37' : Math.random() < .6 ? '#4A4F5B' : '#C9CCD3', vx: rnd(-1, 1), vy: rnd(-1.4, .2), tx: 0, ty: 0, hasT: false, d: rnd(0, .32), cell: 4
      });
    }
    // shuffle so letter targets are spread across the star field
    for (var i = P.length - 1; i > 0; i--) { var j = (Math.random() * (i + 1)) | 0; var t = P[i]; P[i] = P[j]; P[j] = t; }
    // only the original page's number of stars stays behind (Anthony 2026-10-15: "it shouldn't add more stars")
    var keep = Math.round(W * H / (phone ? 4200 : 6800));
    for (var q0 = 0; q0 < P.length; q0++) {
      var pk = P[q0];
      if (q0 < keep) { var z = Math.random(), big = Math.random() < .07; pk.sr = (big ? .95 : .38 + z * .5) * (phone ? 1.08 : 1); pk.sa = big ? .8 : (phone ? .22 : .12) + z * (phone ? .5 : .42); pk.col = '#C9CCD3'; }
      else pk.sa = 0;
    }
    // extra points that only live for the KEVIN moment (Anthony 2026-10-15: more granular, one solid piece).
    // They are invisible as stars (sa 0), so the star field after the letters stays as calm as before.
    var nx = phone ? 950 : 1900;
    for (var e = 0; e < nx; e++) P.push({ sx: Math.random(), sy: Math.random(), sr: rnd(.35, .7), sa: 0, ph: rnd(0, 6.28), sp: rnd(.25, .9), dep: rnd(.2, 1),
      ox: 0, oy: 0, row: 0, col: Math.random() < .5 ? '#2A2E37' : '#4A4F5B', vx: rnd(-1, 1), vy: rnd(-1.4, .2), tx: 0, ty: 0, hasT: false, d: 0, arc: 0, cell: 4, ex: true });
    // mix the extras into the chat grid so the shatter is even
    for (var i2 = P.length - 1; i2 > 0; i2--) { var j2 = (Math.random() * (i2 + 1)) | 0; var t2 = P[i2]; P[i2] = P[j2]; P[j2] = t2; }
    starPoints = P.filter(function (point) { return point.sa > 0; });
    if (st.chat) setChat(st.chat);
    if (st.kv) setLetters(st.kv);
  }

  // origins: a grid across the gray chat window
  function setChat(r) {
    st.chat = r;
    var n = P.length, cols = Math.max(8, Math.round(Math.sqrt(n * r.w / r.h))), rows = Math.ceil(n / cols);
    var cw = r.w / cols, ch = r.h / rows;
    for (var i = 0; i < n; i++) {
      var c = i % cols, ro = (i / cols) | 0, p = P[i];
      p.ox = r.x + (c + .5) * cw; p.oy = r.y + (ro + .5) * ch; p.row = (ro + .5) / rows; p.cell = Math.max(2, Math.min(cw, ch) * .9);
      // where it hangs after the blast: the window's grid blown up to fill the whole screen, centred on the screen
      // (2026-10-16: on phones the cloud drifted up and left dead space at the bottom)
      p.hx0 = W / 2 + (p.ox - (r.x + r.w / 2)) * (W * 1.02 / r.w) + rnd(-.07, .07) * W;
      p.hy0 = H / 2 + (p.oy - (r.y + r.h / 2)) * (H * .96 / r.h) + rnd(-.05, .05) * H;
    }
  }

  // targets: pixels inside the KEVIN letters, drawn with the same font, size and box as the on-screen word
  function setLetters(kv) {
    st.kv = kv;
    var R = Math.min(3, window.devicePixelRatio || 1);
    var off = document.createElement('canvas'), w = Math.ceil(kv.len + 40), h = Math.ceil(kv.fs * 1.2);
    off.width = Math.ceil(w * R); off.height = Math.ceil(h * R);
    var g = off.getContext('2d');
    g.scale(R, R);
    g.fillStyle = inkColor;
    g.font = '900 expanded ' + kv.fs + 'px Archivo';
    if (g.font.indexOf('expanded') < 0) g.font = '900 ' + kv.fs + 'px Archivo';
    try { g.fontStretch = 'expanded'; } catch (e) {}
    g.textBaseline = 'alphabetic';
    var mw = g.measureText('KEVIN').width;
    g.save(); g.translate(20, kv.fs); g.scale(kv.len / mw, 1); g.fillText('KEVIN', 0, 0); g.restore();
    word = { img: off, x: Math.round((kv.x - 20) * DPR) / DPR, y: Math.round((kv.y - kv.fs) * DPR) / DPR,
      w: off.width / R, h: off.height / R, resolution: R };

    // Cut the painted letters into adjoining fragments. Each arriving point carries its piece
    // of ink, including the antialiased edge, all the way to its exact place in the final mark.
    var pixels = g.getImageData(0, 0, off.width, off.height).data;
    var step = Math.ceil(Math.sqrt(off.width * off.height / (P.length * .82)));
    var pieces = [];
    for (var top = 0; top < off.height; top += step) {
      for (var left = 0; left < off.width; left += step) {
        var pw = Math.min(step, off.width - left), ph = Math.min(step, off.height - top);
        var painted = false;
        for (var row = top; row < top + ph && !painted; row++) {
          for (var col = left; col < left + pw; col++) {
            if (pixels[(row * off.width + col) * 4 + 3]) { painted = true; break; }
          }
        }
        if (painted) pieces.push({ x: left, y: top, w: pw, h: ph });
      }
    }
    // P was shuffled when the field was built. Distribute pieces across the chat cloud,
    // so the whole window feeds the word while the other points become background stars.
    var reach = Math.min(W, H) * .42;
    for (var q = 0; q < P.length; q++) { P[q].hasT = false; P[q].piece = null; }
    for (var i = 0; i < pieces.length; i++) {
      var j = (Math.random() * (i + 1)) | 0, swap = pieces[i];
      pieces[i] = pieces[j]; pieces[j] = swap;
    }
    // In the alternate burst ending the persistent stars have to leave from inside the word.
    var burstPoints = BURST ? P.filter(function (p) { return p.sa > 0; }).concat(P.filter(function (p) { return p.sa === 0; })) : null;
    for (var k = 0; k < pieces.length; k++) {
      var p = BURST ? burstPoints[k] : P[Math.floor(k * P.length / pieces.length)];
      var piece = pieces[k];
      p.hasT = true; p.piece = piece;
      p.tx = word.x + (piece.x + piece.w / 2) / R;
      p.ty = word.y + (piece.y + piece.h / 2) / R;
      var fx = clamp((p.tx - kv.x) / kv.len);
      p.d = .02 + fx * .42 + rnd(0, .05);
      p.arc = -reach * rnd(.08, .16);
      var bx = p.tx - (kv.x + kv.len / 2), by = p.ty - (kv.y - kv.fs * .36);
      p.bd = Math.min(1, Math.sqrt(bx * bx + by * by) / (kv.len * .55));
    }
    for (var q2 = 0; q2 < P.length; q2++) if (!P[q2].hasT) P[q2].d = rnd(0, .32);
  }

  function wake() {
    if (framePending || document.hidden || (!hasPaint && st.shatter <= 0 && st.stars <= 0)) return;
    framePending = true;
    requestAnimationFrame(frame);
  }

  function frame(now) {
    framePending = false;
    if (document.hidden) return;
    var s = st.shatter, g = st.gather, re = st.release, sk = st.stars;
    if (s <= 0 && sk <= 0) {
      if (hasPaint) ctx.clearRect(0, 0, W, H);
      hasPaint = false;
      return;
    }
    hasPaint = true;
    var t = (now - t0) / 1000;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = inkColor;
    var par = scrollY * .025;
    var active = s > 0 && re < 1;
    // Before assembly every visible shard has the same tint and opacity. Paint the
    // cloud as one path; keep individual alpha and glyph textures during assembly.
    var scatter = active && g === 0 && re === 0;
    if (scatter) ctx.beginPath();
    var points = active && !(g >= 1 && re > 0 && !BURST) ? P : starPoints;
    for (var i = 0, n = points.length; i < n; i++) {
      var p = points[i];
      var assembled = p.hasT && g >= 1 && (!BURST || re === 0);
      if (assembled && (p.sa <= 0 || re === 0)) continue;
      // star position with a slow drift and a little scroll parallax
      var sx = p.sx * W + Math.sin(t * .05 * p.sp + p.ph) * 6 * p.dep;
      var sy = ((p.sy * H - par * p.dep) % H + H) % H;
      var tw = .72 + .28 * Math.sin(t * p.sp * 1.3 + p.ph);
      var starA = p.sa * tw * sk, x = sx, y = sy, a = starA, r = p.sr, sq = 0;
      var ink = 0;
      if (assembled) a = starA * re;
      else if (active) {
        var ls = clamp((s - (1 - p.row) * .55) / .45), el = eo(ls);
        var hx = p.ox + (p.hx0 - p.ox) * el + Math.sin(t * .6 + p.ph) * 8 * el;
        var hy = p.oy + (p.hy0 - p.oy) * el + Math.cos(t * .5 + p.ph) * 5 * el;
        var sa = ls > 0 ? .9 : 0;
        x = hx; y = hy; a = sa; sq = 1 - clamp(ls * 1.6); r = p.cell * .5 * (1 - el) + 1.1 * el;
        if (g > 0) {
          var lg = p.hasT ? eio(clamp((g - p.d) / .51)) : eio(clamp((g - p.d) / .68));
          if (p.hasT) {
            x = hx + (p.tx - hx) * lg;
            y = hy + (p.ty - hy) * lg + Math.sin(lg * Math.PI) * p.arc;
            r += ((phone ? .78 : 1.1) - r) * lg;
            a = sa + (1 - sa) * lg;
            ink = clamp((lg - .68) / .32);
          }
          else { x = hx + (sx - hx) * lg; y = hy + (sy - hy) * lg; a = sa + (starA - sa) * lg; r = r + (p.sr - r) * lg; }
          sq = sq * (1 - lg);
        }
        if (re > 0 && p.hasT) {
          var lr = BURST ? eo(clamp((re - p.bd * .28) / .72)) : eio(clamp((re - p.d * .6) / .8));
          ink *= 1 - lr;
          x = x + (sx - x) * lr; y = y + (sy - y) * lr; a = a + (starA - a) * lr; r = r + (p.sr - r) * lr;
        }
        if (re > 0 && !p.hasT) { a = starA; }
        if (p.ex && !p.hasT && g > 0) a = a * (1 - eio(clamp(g * 1.6)));
      }
      if (active && st.hush > 0) a *= 1 - st.hush * .72;
      if (a <= .01) continue;
      if (scatter) {
        if (sq > .5) ctx.rect(x - r, y - r, r * 2, r * 2);
        else {
          var radius = r * 15 / 16;  // Same round footprint as the 32px sprite.
          ctx.moveTo(x + radius, y);
          ctx.arc(x, y, radius, 0, Math.PI * 2);
        }
        continue;
      }
      if (ink > 0) {
        var tile = p.piece, scale = (.23 + .77 * ink) / word.resolution;
        var width = tile.w * scale, height = tile.h * scale;
        ctx.globalAlpha = a * ink;
        ctx.drawImage(word.img, tile.x, tile.y, tile.w, tile.h, x - width / 2, y - height / 2, width, height);
      }
      if (ink >= 1) continue;
      ctx.globalAlpha = a * (1 - ink);
      if (sq > .5) { ctx.fillRect(x - r, y - r, r * 2, r * 2); }
      else ctx.drawImage(sprite, x - r, y - r, r * 2, r * 2);
    }
    if (scatter) {
      ctx.globalAlpha = .9 * (1 - st.hush * .72);
      ctx.fill();
    }
    if (word && g >= 1 && st.word > 0 && (!BURST || re === 0)) { ctx.globalAlpha = st.word; ctx.drawImage(word.img, word.x, word.y, word.w, word.h); }
    ctx.globalAlpha = 1;
    wake();
  }

  // the same letters as a mask picture (the window HOME shows through, and the camera flies through its I)
  function letterMask() {
    if (!word) return null;
    var R = Math.min(3, window.devicePixelRatio || 1), c = document.createElement('canvas');
    c.width = Math.round(W * R); c.height = Math.round(H * R);
    c.getContext('2d').drawImage(word.img, word.x * R, word.y * R, word.w * R, word.h * R);
    return c.toDataURL('image/png');
  }

  window.addEventListener('scroll', function () { scrollY = window.scrollY || 0; }, { passive: true });
  // width change: rebuild everything; height only (phone toolbars): re-centre the cloud on the new screen
  window.addEventListener('resize', function () { var wOld = W; if (size()) { if (Math.abs(W - wOld) > 1) build(); else if (st.chat) setChat(st.chat); } });
  makeSprite(); size(); build();
  document.addEventListener('visibilitychange', wake);
  window.KVSky = { st: st, setChat: setChat, setLetters: setLetters, rebuild: build, mask: letterMask, wordPic: function () { return word; }, size: function () { return { w: W, h: H }; } };
})();
