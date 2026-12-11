/* KEVIN sky: one set of points that (1) shatter out of the failing chat window, (2) fly together into the KEVIN
   letters, (3) drift out into the faint star field that stays behind the rest of the page.
   The main timeline drives it by writing to KVSky.st (shatter, gather, word, release, stars).

   2026-12-10: the same points, paths and timing as before, drawn by the graphics chip in one batch. Each point now
   starts as its own square of the real chat window (painted once from the live panel), so the window itself comes
   apart along a ragged edge and turns into the orange dust; scrolling back puts every square back in place.
   Browsers without WebGL keep the earlier canvas drawing and its wipe (?sky=2d forces it for comparison). */
(function () {
  'use strict';
  var cv = document.getElementById('sky');
  if (!cv || !cv.getContext || document.documentElement.className.indexOf('js') < 0) return;
  var FORCE2D = /[?&]sky=2d/.test(location.search);
  var inkColor = '#e02e0d';  // The original filtered color, painted directly into the canvas.
  var INK = [224 / 255, 46 / 255, 13 / 255];
  var gl = null, ctx = null, G = null, DPR = 1;
  var W = 0, H = 0, phone = false;
  var P = [];           // particles
  var starPoints = [];
  var hasPaint = false;
  var clearAgain = 0;   // frames left to repeat the clear after the sky goes empty
  var framePending = false;
  var sprite;           // one round point, drawn once (canvas fallback)
  var shatter = 0;
  var st = {
    // The timeline starts and reverses the particle pass through this property.
    get shatter() { return shatter; },
    set shatter(value) { shatter = value; wake(); },
    gather: 0, release: 0, stars: 0, word: 1, hush: 0, chat: null, kv: null };
  var word = null;      // the solid KEVIN, drawn from the SAME glyph picture the points are sampled from
  var panel = null;     // the painted chat window: { tex, shadow, rect, cols, rows, cw, ch }
  var t0 = performance.now();
  var scrollY = 0;
  var lastDraw = -1;
  // ?kv=burst: every star is born in the KEVIN letters and blown out into place (the extra points stay as faint stars)
  var BURST = /[?&]kv=burst/.test(location.search);

  /* ================= GPU drawing ================= */
  var VS = [
    'precision highp float;',
    'attribute vec4 aA; attribute vec4 aB; attribute vec4 aC; attribute vec4 aD; attribute vec4 aE; attribute vec4 aF;',
    'uniform vec4 uS; uniform vec4 uM; uniform vec4 uV; uniform vec4 uChat; uniform vec4 uCell; uniform vec4 uGrid; uniform vec4 uFlags; uniform vec4 uWord;',
    'varying vec4 vCenter; varying vec4 vChat; varying vec4 vChatUV; varying vec4 vInk; varying vec4 vPiece; varying vec2 vTile;',
    'float eo(float t){ return 1. - pow(1. - t, 3.); }',
    'float eio(float t){ return t < .5 ? 4. * t * t * t : 1. - pow(-2. * t + 2., 3.) / 2.; }',
    'float bit(float f, float b){ return mod(floor(f / b), 2.); }',
    'void main(){',
    '  float s = uS.x, g = uS.y, re = uS.z, sk = uS.w, hush = uM.x, t = uM.y, par = uM.z, burst = uM.w;',
    '  float W = uV.x, H = uV.y;',
    '  float hasT = bit(aB.w, 1.), ex = bit(aB.w, 2.), star = bit(aB.w, 4.), inChat = bit(aB.w, 8.);',
    '  float act = uFlags.x;',
    '  vChat = vec4(0.); vChatUV = vec4(0.); vInk = vec4(0.); vPiece = vec4(0.); vTile = vec2(0.);',
    '  gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 0.; vCenter = vec4(0.);',
    '  if (uFlags.y > .5 && star < .5) return;',
    '  float sx = aA.x * W + sin(t * .05 * aB.y + aB.x) * 6. * aB.z;',
    '  float sy = mod(aA.y * H - par * aB.z, H);',
    '  float tw = .72 + .28 * sin(t * aB.y * 1.3 + aB.x);',
    '  float starA = aA.w * tw * sk;',
    '  float x = sx, y = sy, a = starA, r = aA.z, sq = 0., ink = 0., chat = 0.;',
    '  vec2 tile = vec2(0.);',
    '  float el = 0.;',
    '  bool assembled = hasT > .5 && g >= 1. && (burst < .5 || re == 0.);',
    '  if (assembled && (aA.w <= 0. || re == 0.)) return;',
    '  if (assembled) a = starA * re;',
    '  else if (act > .5) {',
    '    float ls = clamp((s - aE.x) / .45, 0., 1.);',
    '    el = ls > 0. ? eo(ls) : 0.;',
    '    float hx = aC.x + (aC.z - aC.x) * el + sin(t * .6 + aB.x) * 8. * el;',
    '    float hy = aC.y + (aC.w - aC.y) * el + cos(t * .5 + aB.x) * 5. * el;',
    '    float sa = ls > 0. ? .9 : 0.;',
    '    x = hx; y = hy; a = sa; sq = 1. - clamp(ls * 1.6, 0., 1.); r = aE.z * (1. - el) + 1.1 * el;',
    // the square of real window it carries: whole at rest, shrinking with the point, fading into the ink
    '    chat = inChat * uFlags.w * (1. - smoothstep(uCell.z, uCell.w, ls));',
    '    tile = uCell.xy * .5 * (1. - el) + 1.1 * el;',
    '    if (g > 0.) {',
    '      float lg = hasT > .5 ? eio(clamp((g - aD.z) / .51, 0., 1.)) : eio(clamp((g - aD.z) / .68, 0., 1.));',
    '      if (hasT > .5) {',
    '        x = hx + (aD.x - hx) * lg;',
    '        y = hy + (aD.y - hy) * lg + sin(lg * 3.14159265) * aD.w;',
    '        r += (uV.w - r) * lg;',
    '        a = sa + (1. - sa) * lg;',
    '        ink = clamp((lg - .68) / .32, 0., 1.);',
    '      } else { x = hx + (sx - hx) * lg; y = hy + (sy - hy) * lg; a = sa + (starA - sa) * lg; r = r + (aA.z - r) * lg; }',
    '      sq = sq * (1. - lg);',
    '    }',
    '    if (re > 0. && hasT > .5) {',
    '      float lr = burst > .5 ? eo(clamp((re - aE.y * .28) / .72, 0., 1.)) : eio(clamp((re - aD.z * .6) / .8, 0., 1.));',
    '      ink *= 1. - lr;',
    '      x = x + (sx - x) * lr; y = y + (sy - y) * lr; a = a + (starA - a) * lr; r = r + (aA.z - r) * lr;',
    '    }',
    '    if (re > 0. && hasT < .5) a = starA;',
    '    if (ex > .5 && hasT < .5 && g > 0.) a = a * (1. - eio(clamp(g * 1.6, 0., 1.)));',
    '  }',
    '  if (act > .5 && hush > 0.) a *= 1. - hush * .72;',
    '  if (a <= .01 && chat <= 0.) return;',
    '  vec2 k = vec2(uV.z, uFlags.z);',
    '  vec2 inkHalf = aF.zw * (.23 + .77 * ink) / uWord.z * .5;',
    '  float hs = sq > .5 ? r : r * 15. / 16.;',
    '  if (chat > 0.) hs = max(hs, max(tile.x, tile.y));',
    '  if (ink > 0.) hs = max(hs, max(inkHalf.x, inkHalf.y));',
    '  gl_Position = vec4(x / W * 2. - 1., 1. - y / H * 2., 0., 1.);',
    '  gl_PointSize = ceil(hs * max(k.x, k.y) * 2. + 4.);',
    '  vCenter = vec4(x * k.x, (H - y) * k.y, r * k.x, sq);',
    '  vChat = vec4(0., 0., chat, a <= .01 ? 0. : a * (1. - ink) * (1. - chat));',
    '  if (chat > 0.) {',
    // its square at rest has whole-pixel edges computed from its column and row, the same numbers its neighbours use,
    // so the intact window is every pixel exactly once at any screen size
    '    float col = mod(aE.w, 1024.), row = floor(aE.w / 1024.);',
    '    vec2 e0 = floor((uGrid.xy + vec2(col, row) * uCell.xy) * k + .5), e1 = floor((uGrid.xy + vec2(col + 1., row + 1.) * uCell.xy) * k + .5);',
    '    vec2 c = (e0 + e1) * .5 + (vec2(x, y) - aC.xy) * k;',
    '    vTile = vec2(c.x, H * k.y - c.y);',
    '    vChat.xy = (e1 - e0) * .5 * (1. - el) + 1.1 * el * k;',
    '    vChatUV = vec4((e0 - uChat.xy) / uChat.zw, (e1 - e0) / uChat.zw);',
    '  }',
    '  vInk = vec4(inkHalf * k, a * ink, 0.);',
    '  vPiece = aF / vec4(uWord.xy, uWord.xy);',
    '}'].join('\n');
  var FS = [
    '#ifdef GL_FRAGMENT_PRECISION_HIGH',
    'precision highp float;',
    '#else',
    'precision mediump float;',
    '#endif',
    'uniform sampler2D uChatTex; uniform sampler2D uWordTex; uniform vec3 uInk;',
    'varying vec4 vCenter; varying vec4 vChat; varying vec4 vChatUV; varying vec4 vInk; varying vec4 vPiece; varying vec2 vTile;',
    'void main(){',
    '  vec2 d = gl_FragCoord.xy - vCenter.xy; d.y = -d.y;',
    '  vec2 dt = gl_FragCoord.xy - vTile; dt.y = -dt.y;',
    '  vec4 base = vec4(0.);',
    // hard, half-open edges: neighbouring squares share every pixel exactly once, so the intact window has no seams
    '  if (vChat.z > 0.) {',
    '    vec2 l = dt / vChat.xy;',
    '    if (l.x >= -1. && l.x < 1. && l.y >= -1. && l.y < 1.) base = texture2D(uChatTex, vChatUV.xy + (l * .5 + .5) * vChatUV.zw) * vChat.z;',
    '  }',
    '  if (vInk.z > 0.) {',
    '    vec2 l = d / vInk.xy;',
    '    if (abs(l.x) <= 1. && abs(l.y) <= 1.) base = texture2D(uWordTex, vPiece.xy + (l * .5 + .5) * vPiece.zw) * vInk.z;',
    '  }',
    '  float cov = 0.;',
    '  if (vChat.w > 0.) {',
    '    float R = vCenter.z;',
    '    if (vCenter.w > .5) cov = clamp(R - abs(d.x) + .5, 0., 1.) * clamp(R - abs(d.y) + .5, 0., 1.);',
    '    else { float rr = R * 15. / 16.; cov = clamp(rr - length(d) + .5, 0., 1.) * min(1., 3.14159 * rr * rr); }',
    '  }',
    '  float da = cov * vChat.w;',
    '  vec4 o = vec4(uInk * da, da) + base * (1. - da);',
    '  if (o.a < .002) discard;',
    '  gl_FragColor = o;',
    '}'].join('\n');
  var QVS = 'precision highp float; attribute vec2 aP; uniform vec4 uRect; uniform vec4 uUV; uniform vec2 uWH; varying vec2 vUV;' +
    'void main(){ vUV = uUV.xy + aP * uUV.zw; vec2 p = uRect.xy + aP * uRect.zw; gl_Position = vec4(p.x / uWH.x * 2. - 1., 1. - p.y / uWH.y * 2., 0., 1.); }';
  var QFS = '#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n' +
    'uniform sampler2D uTex; uniform float uAlpha; uniform vec2 uCut; varying vec2 vUV;' +
    'void main(){ float f = uCut.y > 0. ? clamp((gl_FragCoord.y - uCut.x) / uCut.y, 0., 1.) : 1.; gl_FragColor = texture2D(uTex, vUV) * uAlpha * f; }';
  var STRIDE = 24;

  function initGL() {
    try {
      gl = cv.getContext('webgl', { alpha: true, antialias: false, depth: false, stencil: false, premultipliedAlpha: true, preserveDrawingBuffer: false }) ||
        cv.getContext('experimental-webgl', { alpha: true, antialias: false, depth: false, stencil: false, premultipliedAlpha: true });
      if (!gl) return null;
      var range = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE);
      if (!range || range[1] < 64) return null;
      var o = { pts: program(VS, FS), quad: program(QVS, QFS), maxPoint: range[1] };
      if (!o.pts || !o.quad) return null;
      o.buf = gl.createBuffer(); o.qbuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, o.qbuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
      o.attr = ['aA', 'aB', 'aC', 'aD', 'aE', 'aF'].map(function (n) { return gl.getAttribLocation(o.pts, n); });
      o.u = {};
      ['uS', 'uM', 'uV', 'uChat', 'uCell', 'uGrid', 'uFlags', 'uWord', 'uChatTex', 'uWordTex', 'uInk'].forEach(function (n) { o.u[n] = gl.getUniformLocation(o.pts, n); });
      o.qa = gl.getAttribLocation(o.quad, 'aP');
      o.qu = { rect: gl.getUniformLocation(o.quad, 'uRect'), uv: gl.getUniformLocation(o.quad, 'uUV'), cut: gl.getUniformLocation(o.quad, 'uCut'), wh: gl.getUniformLocation(o.quad, 'uWH'), tex: gl.getUniformLocation(o.quad, 'uTex'), alpha: gl.getUniformLocation(o.quad, 'uAlpha') };
      o.blank = texture(null);
      o.count = 0;
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.clearColor(0, 0, 0, 0);
      if (!initGL.listening) {
        initGL.listening = true;
        cv.addEventListener('webglcontextlost', function (e) { e.preventDefault(); G = null; });
        cv.addEventListener('webglcontextrestored', function () {
          var again = initGL();
          if (!again) return;
          G = again;
          if (panel) { panel.tex = null; if (panel.shadow) panel.shadow.tex = null; }
          if (word) word.tex = null;
          if (st.chat) setChat(st.chat);
          if (st.kv) setLetters(st.kv);
          upload(); render();
        });
      }
      return o;
    } catch (e) { window.__skyErr = String(e && e.stack || e); return null; }
  }
  function shader(type, src) {
    var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
  }
  function program(vs, fs) {
    var a = shader(gl.VERTEX_SHADER, vs), b = shader(gl.FRAGMENT_SHADER, fs);
    if (!a || !b) return null;
    var p = gl.createProgram(); gl.attachShader(p, a); gl.attachShader(p, b); gl.linkProgram(p);
    return gl.getProgramParameter(p, gl.LINK_STATUS) ? p : null;
  }
  function texture(source) {
    var t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    if (source) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  // every point's fixed numbers, sent to the graphics chip once per layout (nothing per frame)
  function upload() {
    if (!G) return;
    var n = P.length, a = new Float32Array(n * STRIDE);
    // drawing order: the dust first, then the window's squares in the order they break off, so the part of the
    // window still standing is always drawn on top and the flying pieces pass behind it (as they passed behind
    // the real window before)
    var order = P.slice().sort(function (p, q) { return (p.tile ? p.go : -1) - (q.tile ? q.go : -1); });
    for (var i = 0; i < n; i++) {
      var p = order[i], o = i * STRIDE, pc = p.piece;
      var flags = (p.hasT ? 1 : 0) + (p.ex ? 2 : 0) + (p.sa > 0 ? 4 : 0) + (p.tile ? 8 : 0);
      a[o] = p.sx; a[o + 1] = p.sy; a[o + 2] = p.sr; a[o + 3] = p.sa;
      a[o + 4] = p.ph; a[o + 5] = p.sp; a[o + 6] = p.dep; a[o + 7] = flags;
      a[o + 8] = p.ox; a[o + 9] = p.oy; a[o + 10] = p.hx0 || 0; a[o + 11] = p.hy0 || 0;
      a[o + 12] = p.tx; a[o + 13] = p.ty; a[o + 14] = p.d; a[o + 15] = p.arc || 0;
      a[o + 16] = p.go || 0; a[o + 17] = p.bd || 0; a[o + 18] = p.cell * .5; a[o + 19] = p.cr || 0;
      a[o + 20] = pc ? pc.x : 0; a[o + 21] = pc ? pc.y : 0; a[o + 22] = pc ? pc.w : 0; a[o + 23] = pc ? pc.h : 0;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, G.buf);
    gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW);
    G.count = n;
  }

  function quad(tex, x, y, w, h, alpha, v0, v1, cutY, cutLen) {
    gl.useProgram(G.quad);
    gl.bindBuffer(gl.ARRAY_BUFFER, G.qbuf);
    gl.enableVertexAttribArray(G.qa);
    gl.vertexAttribPointer(G.qa, 2, gl.FLOAT, false, 0, 0);
    gl.uniform4f(G.qu.rect, x, y, w, h); gl.uniform2f(G.qu.wh, W, H);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(G.qu.tex, 0);
    gl.uniform1f(G.qu.alpha, alpha);
    gl.uniform4f(G.qu.uv, 0, v0 || 0, 1, (v1 === undefined ? 1 : v1) - (v0 || 0));
    var k = cv.height / H;
    gl.uniform2f(G.qu.cut, cutLen ? (H - cutY) * k : 0, cutLen ? cutLen * k : 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.disableVertexAttribArray(G.qa);
  }

  function smooth(a, b, v) { var x = clamp((v - a) / (b - a)); return x * x * (3 - 2 * x); }

  function drawGL(now) {
    var s = st.shatter, g = st.gather, re = st.release, sk = st.stars;
    lastDraw = now; lastPar = scrollY * .025; lastSig = sig();  // what this frame drew, so a repeat can be skipped
    gl.viewport(0, 0, cv.width, cv.height);
    if (s <= 0 && sk <= 0) {
      // WebKit can keep showing the last picture when the clear lands inside a scroll update, so the empty
      // canvas is cleared again on the next two frames (2026-12-10: leftover dots after scrolling back)
      if (hasPaint || clearAgain > 0) {
        gl.clear(gl.COLOR_BUFFER_BIT);
        clearAgain = hasPaint ? 2 : clearAgain - 1;
      }
      hasPaint = false;
      return false;
    }
    clearAgain = 0;
    hasPaint = true;
    gl.clear(gl.COLOR_BUFFER_BIT);
    var active = s > 0 && re < 1, starOnly = !active || (g >= 1 && re > 0 && !BURST);
    var owns = !!(panel && panel.tex);
    // the window's own soft shadow stays under the part still standing: it is cut off softly (no line) just above
    // the rows that are breaking, starting below the whole shadow so the first frame matches the page exactly
    if (owns && panel.shadow && s > 0) {
      var sh = panel.shadow, rem = clamp(1 - s / .55), alpha = smooth(0, .2, rem);
      if (alpha > 0) {
        var below = sh.h - sh.t - panel.rect.h;
        var cut = panel.rect.y + panel.rect.h * rem - 24 * smooth(0, .08, s) + (below + 70) * (1 - smooth(0, .08, s));
        // only the band above the cut can show, so only that band is drawn
        var top = panel.rect.y - sh.t, bot = Math.min(top + sh.h, cut);
        if (bot > top) quad(sh.tex, panel.rect.x - sh.l, top, sh.w, bot - top, alpha, 0, (bot - top) / sh.h, cut, 70);
      }
    }
    if (G.count) {
      gl.useProgram(G.pts);
      gl.bindBuffer(gl.ARRAY_BUFFER, G.buf);
      for (var i = 0; i < 6; i++) {
        if (G.attr[i] < 0) continue;
        gl.enableVertexAttribArray(G.attr[i]);
        gl.vertexAttribPointer(G.attr[i], 4, gl.FLOAT, false, STRIDE * 4, i * 16);
      }
      var u = G.u, c = owns ? panel.texRect : { x: 0, y: 0, w: 1, h: 1 }, gr = panel ? panel.grid : { x: 0, y: 0 };
      gl.uniform4f(u.uS, s, g, re, sk);
      gl.uniform4f(u.uM, st.hush, (now - t0) / 1000, scrollY * .025, BURST ? 1 : 0);
      gl.uniform4f(u.uV, W, H, cv.width / W, phone ? .78 : 1.1);
      gl.uniform4f(u.uChat, c.x, c.y, c.w, c.h);
      gl.uniform4f(u.uGrid, gr.x, gr.y, 0, 0);
      gl.uniform4f(u.uCell, panel ? panel.cw : 1, panel ? panel.ch : 1, .015, .16);
      gl.uniform4f(u.uFlags, active ? 1 : 0, starOnly ? 1 : 0, cv.height / H, owns ? 1 : 0);
      gl.uniform4f(u.uWord, word ? word.img.width : 1, word ? word.img.height : 1, word ? word.resolution : 1, 0);
      gl.uniform3f(u.uInk, INK[0], INK[1], INK[2]);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, owns ? panel.tex : G.blank); gl.uniform1i(u.uChatTex, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, word && word.tex ? word.tex : G.blank); gl.uniform1i(u.uWordTex, 1);
      gl.drawArrays(gl.POINTS, 0, G.count);
      for (var j = 0; j < 6; j++) if (G.attr[j] >= 0) gl.disableVertexAttribArray(G.attr[j]);
      gl.activeTexture(gl.TEXTURE0);
    }
    if (word && word.tex && g >= 1 && st.word > 0 && (!BURST || re === 0)) quad(word.tex, word.x, word.y, word.w, word.h, st.word);
    return true;
  }

  /* ================= painting the real chat window once ================= */
  function radii(cs, w, h) {
    var r = [cs.borderTopLeftRadius, cs.borderTopRightRadius, cs.borderBottomRightRadius, cs.borderBottomLeftRadius].map(function (v) { return parseFloat(v) || 0; });
    var k = Math.min(1, w / Math.max(1e-6, r[0] + r[1]), w / Math.max(1e-6, r[3] + r[2]), h / Math.max(1e-6, r[0] + r[3]), h / Math.max(1e-6, r[1] + r[2]));
    return r.map(function (v) { return v * k; });
  }
  function rrect(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r[0], y);
    g.lineTo(x + w - r[1], y); g.arcTo(x + w, y, x + w, y + r[1], r[1]);
    g.lineTo(x + w, y + h - r[2]); g.arcTo(x + w, y + h, x + w - r[2], y + h, r[2]);
    g.lineTo(x + r[3], y + h); g.arcTo(x, y + h, x, y + h - r[3], r[3]);
    g.lineTo(x, y + r[0]); g.arcTo(x, y, x + r[0], y, r[0]);
    g.closePath();
  }
  function grow(r, by) { return r.map(function (v) { return Math.max(0, v + by); }); }
  function parseShadows(v) {
    if (!v || v === 'none') return [];
    return v.split(/,(?![^(]*\))/).map(function (part) {
      var col = part.match(/rgba?\([^)]*\)|#[0-9a-fA-F]{3,8}|transparent/);
      var n = (part.replace(/rgba?\([^)]*\)/, '').match(/-?[\d.]+px/g) || []).map(parseFloat);
      return { color: col ? col[0] : 'rgba(0,0,0,.5)', x: n[0] || 0, y: n[1] || 0, blur: n[2] || 0, spread: n[3] || 0, inset: /inset/.test(part) };
    }).filter(function (s) { return !s.inset; });
  }
  // CSS paints the first shadow on top, so paint from the last one up
  function paintShadows(g, list, x, y, w, h, r, R) {
    for (var i = list.length - 1; i >= 0; i--) {
      var s = list[i], far = 20000;
      g.save();
      g.shadowColor = s.color; g.shadowBlur = s.blur * R;
      g.shadowOffsetX = (s.x + far) * R; g.shadowOffsetY = s.y * R;
      g.fillStyle = '#000';
      rrect(g, x - s.spread - far, y - s.spread, w + 2 * s.spread, h + 2 * s.spread, grow(r, s.spread));
      g.fill();
      g.restore();
    }
  }
  function paintText(g, node, cs, box) {
    var txt = node.nodeValue;
    if (!txt || !/\S/.test(txt)) return;
    g.font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
    g.fillStyle = cs.color;
    g.textBaseline = 'alphabetic';
    var range = document.createRange(), re = /\S+/g, m;
    while ((m = re.exec(txt))) {
      range.setStart(node, m.index); range.setEnd(node, m.index + m[0].length);
      var rr = range.getClientRects()[0];
      if (!rr) continue;
      var met = g.measureText(m[0]), asc = met.fontBoundingBoxAscent, desc = met.fontBoundingBoxDescent;
      var base = asc > 0 && desc >= 0 ? rr.top - box.top + (rr.height - (asc + desc)) / 2 + asc : rr.top - box.top + rr.height * .8;
      g.fillText(m[0], rr.left - box.left, base);
    }
  }
  function paintEl(g, el, box, R, root) {
    var cs = getComputedStyle(el);
    if (cs.display === 'none') return;
    var b = el.getBoundingClientRect(), x = b.left - box.left, y = b.top - box.top, w = b.width, h = b.height;
    if (w < .5 || h < .5) return;
    var r = radii(cs, w, h);
    var bt = parseFloat(cs.borderTopWidth) || 0, brw = parseFloat(cs.borderRightWidth) || 0, bb = parseFloat(cs.borderBottomWidth) || 0, bl = parseFloat(cs.borderLeftWidth) || 0;
    g.save();
    if (!root) paintShadows(g, parseShadows(cs.boxShadow), x, y, w, h, r, R);
    var uniform = bt > 0 && bt === brw && bt === bb && bt === bl && cs.borderTopColor === cs.borderRightColor && cs.borderTopColor === cs.borderBottomColor && cs.borderTopColor === cs.borderLeftColor;
    if (uniform) { g.fillStyle = cs.borderTopColor; rrect(g, x, y, w, h, r); g.fill(); }
    var ix = x + bl, iy = y + bt, iw = w - bl - brw, ih = h - bt - bb;
    var ir = [Math.max(0, r[0] - Math.max(bt, bl)), Math.max(0, r[1] - Math.max(bt, brw)), Math.max(0, r[2] - Math.max(bb, brw)), Math.max(0, r[3] - Math.max(bb, bl))];
    var bg = cs.backgroundColor;
    if (bg && bg !== 'transparent' && !/,\s*0\)$/.test(bg)) {
      g.fillStyle = bg;
      if (uniform) rrect(g, ix, iy, iw, ih, ir); else rrect(g, x, y, w, h, r);
      g.fill();
    }
    if (!uniform) {
      if (bt) { g.fillStyle = cs.borderTopColor; g.fillRect(x, y, w, bt); }
      if (bb) { g.fillStyle = cs.borderBottomColor; g.fillRect(x, y + h - bb, w, bb); }
      if (bl) { g.fillStyle = cs.borderLeftColor; g.fillRect(x, y, bl, h); }
      if (brw) { g.fillStyle = cs.borderRightColor; g.fillRect(x + w - brw, y, brw, h); }
    }
    if (root || cs.overflow === 'hidden') { rrect(g, ix, iy, iw, ih, ir); g.clip(); }
    for (var n = el.firstChild; n; n = n.nextSibling) {
      if (n.nodeType === 1) paintEl(g, n, box, R, false);
      else if (n.nodeType === 3) paintText(g, n, cs, box);
    }
    g.restore();
  }
  function paintPanel(el, rect) {
    var box = el.getBoundingClientRect();
    if (box.width < 4 || box.height < 4) return null;
    var R = DPR, c = document.createElement('canvas');
    // painted on the screen's own pixel grid (the panel's corner snapped to a whole device pixel, as the browser
    // draws it), so each square samples whole pixels of it
    c.width = Math.max(1, Math.ceil(rect.w * R - 1e-6)); c.height = Math.max(1, Math.ceil(rect.h * R - 1e-6));
    var g = c.getContext('2d');
    g.setTransform(R, 0, 0, R, 0, 0);
    paintEl(g, el, { left: box.left, top: box.top }, R, true);
    // its big soft shadow, on its own picture, with the window itself cut out of it
    var cs = getComputedStyle(el), list = parseShadows(cs.boxShadow), r = radii(cs, rect.w, rect.h), l = 0, t = 0, rt = 0, bt = 0;
    list.forEach(function (s) { var e = s.blur + Math.max(0, s.spread) + 2; l = Math.max(l, e - s.x); rt = Math.max(rt, e + s.x); t = Math.max(t, e - s.y); bt = Math.max(bt, e + s.y); });
    l = Math.ceil(l); t = Math.ceil(t); rt = Math.ceil(rt); bt = Math.ceil(bt);
    var sc = document.createElement('canvas'), sw = rect.w + l + rt, shh = rect.h + t + bt;
    sc.width = Math.max(1, Math.round(sw * R)); sc.height = Math.max(1, Math.round(shh * R));
    var sg = sc.getContext('2d');
    sg.setTransform(R, 0, 0, R, 0, 0);
    paintShadows(sg, list, l, t, rect.w, rect.h, r, R);
    sg.globalCompositeOperation = 'destination-out';
    rrect(sg, l, t, rect.w, rect.h, r); sg.fill();
    return { img: c, shadowImg: sc, shadow: { l: l, t: t, w: sw, h: shh } };
  }

  /* ================= the points ================= */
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

  function extra() {
    return { sx: Math.random(), sy: Math.random(), sr: rnd(.35, .7), sa: 0, ph: rnd(0, 6.28), sp: rnd(.25, .9), dep: rnd(.2, 1),
      ox: 0, oy: 0, row: 0, col: Math.random() < .5 ? '#2A2E37' : '#4A4F5B', vx: rnd(-1, 1), vy: rnd(-1.4, .2), tx: 0, ty: 0, hasT: false, d: 0, arc: 0, cell: 4, ex: true };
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
    for (var e = 0; e < nx; e++) P.push(extra());
    // mix the extras into the chat grid so the shatter is even
    for (var i2 = P.length - 1; i2 > 0; i2--) { var j2 = (Math.random() * (i2 + 1)) | 0; var t2 = P[i2]; P[i2] = P[j2]; P[j2] = t2; }
    starPoints = P.filter(function (point) { return point.sa > 0; });
    if (st.chat) setChat(st.chat);
    if (st.kv) setLetters(st.kv);
    upload();
  }

  // origins: a grid across the chat window. On the graphics path every cell of the grid is a point, so the
  // squares tile the whole window; a few extra invisible points fill the last row when the grid is not full.
  function setChat(r, el) {
    st.chat = r;
    var n = P.length, cols = Math.max(8, Math.round(Math.sqrt(n * r.w / r.h))), rows = Math.ceil(n / cols);
    if (gl) while (P.length < cols * rows) P.push(extra());
    n = P.length;
    var cw = r.w / cols, ch = r.h / rows, waveA = rnd(0, 6.28), waveB = rnd(0, 6.28);
    for (var i = 0; i < n; i++) {
      var c = i % cols, ro = (i / cols) | 0, p = P[i];
      if (ro >= rows) { c = (Math.random() * cols) | 0; ro = (Math.random() * rows) | 0; }
      p.tile = !!gl && i < cols * rows;
      p.cr = c + ro * 1024;
      p.ox = r.x + (c + .5) * cw; p.oy = r.y + (ro + .5) * ch; p.row = (ro + .5) / rows; p.cell = Math.max(2, Math.min(cw, ch) * .9);
      // where it breaks off: bottom rows first, as before, along a ragged edge instead of one straight line
      var cx = (c + .5) / cols;
      p.go = Math.max(.003, Math.min(.55, (1 - p.row) * .55 + rnd(-.024, .024) + .012 * Math.sin(cx * 9.4 + waveA) + .008 * Math.sin(cx * 23 + waveB)));
      // where it hangs after the blast: the window's grid blown up to fill the whole screen, centred on the screen
      // (2026-10-16: on phones the cloud drifted up and left dead space at the bottom)
      p.hx0 = W / 2 + (p.ox - (r.x + r.w / 2)) * (W * 1.02 / r.w) + rnd(-.07, .07) * W;
      p.hy0 = H / 2 + (p.oy - (r.y + r.h / 2)) * (H * .96 / r.h) + rnd(-.05, .05) * H;
    }
    if (gl && G) {
      // The window is painted only when the stage hands it over (el given): the stage measures it with every
      // animation cleared. Calls from inside the sky (resize, rebuild, a restored context) keep that picture.
      var old = panel, pic = old ? old.pic : null;
      if (el) { try { pic = paintPanel(el, r); } catch (e) { pic = null; } }
      var kx = cv.width / W, ky = cv.height / H;
      var grid = { x: Math.round(r.x * DPR) / DPR, y: Math.round(r.y * DPR) / DPR };
      panel = { el: el || (old && old.el), rect: r, grid: grid, cols: cols, rows: rows, cw: cw, ch: ch, pic: pic, tex: null, shadow: null };
      if (old && old.tex) gl.deleteTexture(old.tex);
      if (old && old.shadow && old.shadow.tex) gl.deleteTexture(old.shadow.tex);
      if (pic) {
        panel.tex = texture(pic.img);
        panel.texRect = { x: Math.round(grid.x * kx), y: Math.round(grid.y * ky), w: pic.img.width, h: pic.img.height };
        panel.shadow = { l: pic.shadow.l, t: pic.shadow.t, w: pic.shadow.w, h: pic.shadow.h, tex: texture(pic.shadowImg) };
      }
      upload();
      warm();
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
    if (word && word.tex && G) gl.deleteTexture(word.tex);
    word = { img: off, x: Math.round((kv.x - 20) * DPR) / DPR, y: Math.round((kv.y - kv.fs) * DPR) / DPR,
      w: off.width / R, h: off.height / R, resolution: R };
    if (G) word.tex = texture(off);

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
    upload();
    warm();
  }

  // draw once with every texture in use, then clear, so the first real frame of the breakup pays no first-use cost
  function warm() {
    if (!G || !G.count || shatter > 0 || st.stars > 0) return;
    var keep = { g: st.gather, re: st.release, w: st.word };
    shatter = .02; st.gather = 1; st.release = 0; st.word = 1;
    drawGL(performance.now());
    shatter = 0; st.gather = keep.g; st.release = keep.re; st.word = keep.w;
    gl.clear(gl.COLOR_BUFFER_BIT);
    hasPaint = false;
  }

  function needed() { return hasPaint || clearAgain > 0 || st.shatter > 0 || st.stars > 0; }

  // Past the opening the sky is a still star field. It only drifts with the page (scrollY * .025, so the stars
  // move one pixel for every forty pixels scrolled) and twinkles on cycles of seven seconds and longer. Redrawing
  // a whole screen of WebGL on every scroll frame costs a phone dearly, and nearly all of those frames come out
  // identical. So on a phone, once the breakup is over, a draw is skipped unless the picture would really change:
  // half a pixel of drift, or a twenty-fourth of a second of twinkle. Nothing on screen looks different. The
  // opening itself is never throttled, and desktop is untouched. (2026-12-11, the iPhone lag)
  // (2026-12-11, second pass: the first version tested st.shatter > 0, but shatter is scrubbed to 1 and stays
  // there, so the skip could never once fire. It now compares every value drawGL actually reads.)
  var lastPar = -1e9, lastSig = '';
  function sig() { return st.shatter + '|' + st.gather + '|' + st.release + '|' + st.stars + '|' + st.word + '|' + st.hush; }
  function sameAgain(now) {
    if (!phone || clearAgain > 0) return false;
    if (sig() !== lastSig) return false;                         // the story moved: draw it
    if (Math.abs(scrollY * .025 - lastPar) >= .5) return false;  // the drift would show: draw it
    return now - lastDraw < 41;                                  // nothing left to change but the twinkle
  }

  function wake() {
    if (framePending || document.hidden || !needed()) return;
    framePending = true;
    requestAnimationFrame(frame);
  }


  function frame(now) {
    framePending = false;
    if (document.hidden) return;
    if (G) {
      // the timeline already drew this frame (render, below): this callback only keeps the twinkle going
      var tw = performance.now();
      if (tw - lastDraw > 6 && !sameAgain(tw)) drawGL(tw);
      if (needed()) wake();
      return;
    }
    if (gl) return;  // context lost: wait for it to come back
    if (draw2d(now)) wake();
  }

  // the timeline calls this after every update, so the canvas and the page change in the same frame
  function render() {
    if (!G) { wake(); return; }
    if (!needed()) return;
    var rn = performance.now();
    if (!sameAgain(rn)) drawGL(rn);
    wake();
  }

  function draw2d(now) {
    var s = st.shatter, g = st.gather, re = st.release, sk = st.stars;
    if (s <= 0 && sk <= 0) {
      if (hasPaint) ctx.clearRect(0, 0, W, H);
      hasPaint = false;
      return false;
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
    return true;
  }

  // the same letters as a mask picture (the window HOME shows through, and the camera flies through its I)
  function letterMask() {
    if (!word) return null;
    var R = Math.min(3, window.devicePixelRatio || 1), c = document.createElement('canvas');
    c.width = Math.round(W * R); c.height = Math.round(H * R);
    c.getContext('2d').drawImage(word.img, word.x * R, word.y * R, word.w * R, word.h * R);
    return c.toDataURL('image/png');
  }

  // read the scroll position first thing in the scroll event (capture on window runs before every other handler),
  // while the layout is still clean: read after the timeline's style changes, it forced a full layout every frame
  window.addEventListener('scroll', function () { scrollY = window.scrollY || 0; }, { passive: true, capture: true });
  // width change: rebuild everything; height only (phone toolbars): re-centre the cloud on the new screen
  window.addEventListener('resize', function () {
    var wOld = W;
    if (size()) { if (Math.abs(W - wOld) > 1) build(); else if (st.chat) setChat(st.chat); render(); }
  });
  // the graphics chip when the browser has it; otherwise the earlier canvas drawing on a fresh canvas
  if (!FORCE2D) G = initGL();
  if (!G) {
    if (gl) { var fresh = cv.cloneNode(false); cv.parentNode.replaceChild(fresh, cv); cv = fresh; gl = null; }
    ctx = cv.getContext('2d');
  }
  // A phone at device ratio 3 made a 1170 by 2532 surface, nearly 3 million pixels, and every frame of the opening
  // redraws all of it with overlapping see-through particles. Fill rate, not the particle count, is what costs:
  // capped at 2 the surface is 1.3 million pixels, 55% less work a frame, and at a phone's pixel density the
  // difference cannot be seen. Desktop is untouched and keeps 3. (2026-12-11, the iPhone lag)
  var dprCap = window.innerWidth < 760 ? 2 : 3;
  DPR = gl ? Math.min(dprCap, window.devicePixelRatio || 1) : Math.min(2, window.devicePixelRatio || 1);
  makeSprite(); size(); build();
  document.addEventListener('visibilitychange', wake);
  window.KVSky = { st: st, setChat: setChat, setLetters: setLetters, rebuild: build, mask: letterMask, render: render,
    gl: !!G, ownsChat: function () { return !!(G && panel && panel.tex); },
    wordPic: function () { return word; }, size: function () { return { w: W, h: H }; } };
})();
