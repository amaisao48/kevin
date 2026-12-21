/* KEVIN fresh build: the page's motion. One pinned camera for the story, KEVIN, HOME, the click, the chat and the
   approval, then the paper is laid over it. Every scrubbed tween sets both ends (fromTo or an explicit set first). */
(function () {
  'use strict';
  var html = document.documentElement;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* ---------- works in every mode ---------- */
  var CINEMA = html.classList.contains('js') && window.gsap && window.ScrollTrigger;
  if (!CINEMA) {
    html.className = 'still';
    setupBar();
    return;
  }

  gsap.registerPlugin(ScrollTrigger);
  if (window.ScrambleTextPlugin) gsap.registerPlugin(ScrambleTextPlugin);
  ScrollTrigger.config({ ignoreMobileResize: true });
  // THE PHONE LAG, FOUND 2026-12-11. With scrub:true ScrollTrigger sets the timeline straight from the scroll
  // position, inside the scroll event. iOS scrolls in a separate process and reports positions late and in clumps,
  // so every slow frame lands as a visible jump. A number instead makes GSAP ease the playhead toward the target
  // on its own ticker, which hides that coarse sampling. The build of 2026-10-16 gave phones 0.4 on all four
  // pinned sections (it used `scrub: lenis ? true : 0.4`, and Lenis was only ever made for pointer:fine) and it
  // was smooth. The rebuild of 2026-12-10 dropped Lenis and left phones on raw scrub while desktop kept its
  // smoothing at 0.16. Desktop is not changed here: desktop was never the problem.
  var FINE = matchMedia('(pointer:fine)').matches;
  var SCRUB = FINE ? true : 0.4;
  // the page's scroll position, read first thing in each scroll event while the layout is still clean (2026-12-10:
  // reading it inside the timeline's update forced a full layout on every frame of the opening)
  var scrollNow = window.scrollY;
  window.addEventListener('scroll', function () { scrollNow = window.scrollY; }, { passive: true, capture: true });
  // Native scrolling keeps a wheel, touch gesture and keyboard at the same story position.
  setupBar();
  var nav = $('#nav');
  var navTick = function () {};   // set by buildStage: the nav's world (light or night) and its step-aside
  window.addEventListener('scroll', function () {
    // The timeline owns the header while pinned. Below it only the moving paper edge matters.
    if (stageST && stageST.progress === 1) navTick();
  }, { passive: true });
  var stageST = null, stageTL = null, UNIT = 1, lastW = 0, lastH = 0;
  var others = [];

  var landingHash = location.hash;
  function cancelLandingJump() { landingHash = ''; }
  function landingKey(e) {
    if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(e.key)) cancelLandingJump();
  }
  if (landingHash) {
    window.addEventListener('wheel', cancelLandingJump, { passive: true });
    window.addEventListener('touchmove', cancelLandingJump, { passive: true });
    window.addEventListener('keydown', landingKey);
  }
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(function () {
    buildAll();
    window.removeEventListener('wheel', cancelLandingJump);
    window.removeEventListener('touchmove', cancelLandingJump);
    window.removeEventListener('keydown', landingKey);
    // Pin spacing changes the document height. Resolve incoming section links against the finished layout.
    if (landingHash && landingHash === location.hash) {
      var section = document.getElementById(landingHash.slice(1));
      if (section) section.scrollIntoView();
    }
    var m = /[?&]at=([\d.]+)/.exec(location.search);
    if (m) jumpUnit(parseFloat(m[1]));
    var s = /[?&]sec=([a-z]+):([\d.]+)/.exec(location.search);
    if (s) jumpSection(s[1], parseFloat(s[2]));
  });
  var rT;
  window.addEventListener('resize', function () {
    clearTimeout(rT);
    rT = setTimeout(function () {
      var w = window.innerWidth, h = window.innerHeight;
      // the pinned stage ignores small height changes (a phone's toolbar sliding)
      if (Math.abs(w - lastW) < 2 && Math.abs(h - lastH) < 160) return;
      var keep = stageST ? (window.scrollY - stageST.start) / Math.max(1, stageST.end - stageST.start) : 0;
      buildAll();
      if (stageST && keep > 0 && keep < 1) window.scrollTo(0, stageST.start + keep * (stageST.end - stageST.start));
    }, 220);
  });

  function buildAll() {
    lastW = window.innerWidth; lastH = window.innerHeight;
    html.classList.add('kv-ready');   // the stage's placeholder length (css) hands over to the real pin
    if (stageTL) { stageTL.scrollTrigger && stageTL.scrollTrigger.kill(true); stageTL.kill(); }
    others.forEach(function (o) { o.kill && o.kill(true); });
    others = [];
    buildStage();
    buildFoot();
    ScrollTrigger.refresh();
  }

  // "Open the quote" on the HOME screen: a tap plays on to the chat, like the cursor does (no jump inside the pinned stage)
  var goEl = document.getElementById('homeGo');
  if (goEl) goEl.addEventListener('click', function (e) {
    if (!window.KV || !KV.st) return; e.preventDefault();
    var y = KV.st.start + ((KV.click + 0.5) / KV.tl.duration()) * (KV.st.end - KV.st.start);
    window.scrollTo({ top: y, behavior: 'smooth' });
  });
  // second rendition of the KEVIN moment: ?kv=burst (the word blows out into the stars instead of the fly-through)
  var BURST = /[?&]kv=burst/.test(location.search);

  /* =================== THE STAGE =================== */
  function buildStage() {
    var sin = $('.stage-in'), W = sin.clientWidth, H = sin.clientHeight, phone = W < 900;
    var sky = window.KVSky;
    gsap.set($$('.beat'), { clearProps: 'all' });

    /* ---- KEVIN word: one geometry shared by the on-screen SVG letters, the clip window and the point targets ---- */
    var wordEl = $('#kvWord');
    var fsProbe = parseFloat(getComputedStyle(wordEl).fontSize) || 100;
    var sp = wordEl.querySelectorAll('span'), ratio = (sp[sp.length - 1].getBoundingClientRect().right - sp[0].getBoundingClientRect().left) / fsProbe || 3.6;
    var len = phone ? W - 36 : Math.min(W * 0.84, 1560);
    var fs = len / ratio;
    var cvm = document.createElement('canvas').getContext('2d');
    cvm.font = '900 ' + fs + 'px Archivo';
    try { cvm.fontStretch = 'expanded'; } catch (e) {}
    var mK = cvm.measureText('KEVIN'), k = len / mK.width;
    var capH = (mK.actualBoundingBoxAscent || fs * 0.7);
    var x0 = (W - len) / 2, base = (phone ? H * 0.47 : H * 0.5) + capH / 2;
    var wKEV = cvm.measureText('KEV').width * k, wI = cvm.measureText('I'), iInk = ((wI.actualBoundingBoxRight || 0) + (wI.actualBoundingBoxLeft || 0)) * k || fs * 0.2;
    var iCx = x0 + wKEV + (cvm.measureText('I').width * k) / 2, iCy = base - capH / 2;
    var zoomS = Math.max(W / Math.max(4, iInk * 0.9), H / Math.max(4, capH * 0.9)) * 1.25;

    var svg = $('#kvSvg');
    if (!svg) {
      svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.id = 'kvSvg'; svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('class', 'kv-svg');
      svg.innerHTML = '<text id="kvSvgText">KEVIN</text>';
      $('#kv').appendChild(svg);
    }
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    svg.setAttribute('style', 'position:absolute;left:0;top:0;width:' + W + 'px;height:' + H + 'px;overflow:visible;opacity:0;pointer-events:none');
    [$('#kvSvgText'), $('#kvClipText')].forEach(function (t) {
      t.setAttribute('x', x0); t.setAttribute('y', base);
      t.setAttribute('font-size', fs); t.setAttribute('textLength', len); t.setAttribute('lengthAdjust', 'spacingAndGlyphs');
      t.setAttribute('style', "font-family:Archivo;font-weight:900;font-variation-settings:'wdth' 125;font-stretch:125%");
      t.removeAttribute('transform');
    });
    $('#kvSvgText').setAttribute('fill', '#D5360A');
    // each line has a light twin inside the night layer, laid out on the same spot (the edge of the night splits them)
    var built = [$('#kvBuilt'), $('#kvBuiltN')].filter(Boolean), line = [$('#kvLine'), $('#kvLineN')].filter(Boolean);
    var bothLines = built.concat(line);
    gsap.set(built, { left: '50%', xPercent: -50, whiteSpace: 'nowrap', top: base - capH - (phone ? 46 : 64), fontSize: phone ? 22 : Math.max(22, fs * 0.13) });
    // the line under KEVIN, centred under the word (Anthony 2026-10-15: centred text)
    gsap.set(line, { left: phone ? 18 : '50%', right: phone ? 18 : 'auto', xPercent: phone ? 0 : -50, top: base + (phone ? 26 : 36), width: phone ? 'auto' : Math.min(760, W * 0.6), textAlign: 'center' });

    /* ---- the night: a disc that opens out of the middle of the KEVIN word until it is the whole screen ---- */
    var night = $('#night'), nSky = $('#nightSky'), dusk = $('#dusk');
    // it opens from the I ("So I built"): a small disc is hidden behind the I's stroke, so nothing shows until it is wider
    var nCx = iCx, nCy = iCy;
    var nR = Math.ceil(Math.sqrt(Math.pow(Math.max(nCx, W - nCx), 2) + Math.pow(Math.max(nCy, H - nCy), 2))) + 8;
    var navH = nav ? nav.offsetHeight : 52;
    // the nav's words turn light once the edge has passed the KEVIN mark (the farthest item from the I); the two
    // buttons carry their own solid backgrounds until then
    var mkR = $('.nav-mark') ? $('.nav-mark').getBoundingClientRect() : { left: 20, right: 90, top: 16, bottom: 36 };
    var rNav = Math.sqrt(Math.pow(nCx - (mkR.left + mkR.right) / 2, 2) + Math.pow(nCy - (mkR.top + mkR.bottom) / 2, 2)) + 6;
    var nP = { r: 0 }, rim = $('#nightRim'), shade = $('#nightShade');
    // the edge stays on screen until the disc is wider than the screen's farthest edge from the I
    var rEdge = Math.sqrt(Math.pow(Math.max(nCx, W - nCx), 2) + Math.pow(Math.max(nCy, H - nCy), 2));
    function ring(el, r, ry, a) {
      if (!el) return;
      if (a <= 0.003) { if (el.style.opacity !== '0') el.style.opacity = '0'; return; }
      el.style.width = (2 * r).toFixed(1) + 'px'; el.style.height = (2 * ry).toFixed(1) + 'px';
      el.style.transform = 'translate(' + (nCx - r).toFixed(1) + 'px,' + (nCy - ry).toFixed(1) + 'px)';
      el.style.opacity = a.toFixed(3);
    }
    // the opening is the I's own shape: a slit as tall as the letter that widens, then rounds out into a circle
    var slit = capH * 0.5;
    function paintNight() {
      if (!night) return;
      var r = Math.max(0, nP.r), ry = r < slit ? slit * Math.min(1, r / 3) + 0 : r;
      var c = 'ellipse(' + r.toFixed(1) + 'px ' + ry.toFixed(1) + 'px at ' + nCx.toFixed(1) + 'px ' + nCy.toFixed(1) + 'px)';
      night.style.clipPath = c; night.style.webkitClipPath = c;
      night.style.visibility = r > 0.5 ? 'inherit' : 'hidden';
      var grow = Math.min(1, Math.max(0, (r - 10) / 40)), leave = Math.min(1, Math.max(0, (rEdge * 0.98 - r) / (rEdge * 0.35)));
      ring(rim, r, ry, grow * leave);
      ring(shade, r, ry, grow * leave);
      if (shade) shade.style.visibility = r > 10 && r < rEdge ? 'inherit' : 'hidden';
    }
    if (nSky) paintNightSky(nSky, W, H, phone);
    paintNight();

    /* ---- the gray chat and its points ---- */
    var gchat = $('#gchat'), glog = $('#glog'), ctxEl = $('#ctx'), greset = $('#greset'), win1 = $('.gwin.one'), gflag = $('.gflag');
    // the window's shadow is its own box behind it (see stage.css), so every move of the window moves both
    var win1sh = $('#gwinSh'), win1g = win1sh ? [win1, win1sh] : win1;
    gsap.set([gchat, glog, greset, gflag].concat(win1g), { clearProps: 'clipPath,transform,opacity,visibility,pointerEvents,willChange' });
    gchat.removeAttribute('aria-hidden');
    // the original page's chat: a real window size, centred (a touch low, so its caption sits above it)
    var gH = Math.round(Math.min(560, H * (phone ? 0.56 : 0.6))), gTop = Math.round((H - gH) / 2 + (phone ? 34 : 40));
    gsap.set(gchat, { left: '50%', x: 0, xPercent: -50, yPercent: 0, top: gTop, height: gH });
    // how far the log scrolls so its last line ends just above the message box
    var travel = Math.max(0, glog.offsetHeight + 54 + 70 - gH);
    var sr = sin.getBoundingClientRect(), gr = gchat.getBoundingClientRect();
    if (sky) {
      // the reset window is painted once, as it will look when it breaks (its own pieces carry it from then on)
      sky.setChat({ x: gr.left - sr.left, y: gr.top - sr.top, w: gr.width, h: gr.height }, greset);
      sky.setLetters({ x: x0, y: base, fs: fs, len: len });
      gsap.set(sky.st, { shatter: 0, gather: 0, release: 0, stars: 0, word: 1, hush: 0 });
    }

    /* ---- HOME ---- */
    var home = $('#home'), homeIn = $('#homeIn'), go = $('#homeGo'), cursor = $('#cursor');
    gsap.set([homeIn, go, cursor], { clearProps: 'transform' });
    var hr = homeIn.getBoundingClientRect(), br = go.getBoundingClientRect();
    var bx = br.left - hr.left + br.width / 2, by = br.top - hr.top + br.height / 2;
    var bvx = br.left - sr.left + br.width / 2, bvy = br.top - sr.top + br.height / 2;
    var figs = $$('.fig'), brief = $('#homeBrief'), briefTxt = brief.getAttribute('data-full') || brief.textContent;
    brief.setAttribute('data-full', briefTxt);

    /* ---- the workspace: one full-screen chat (the five tilted layers are retired, 2026-12-21) ---- */
    var stack = $('#stack'), lyChat = $('#lyChat');
    gsap.set(stack, { autoAlpha: 1, scale: 1 });
    gsap.set(lyChat, { width: W, height: H, left: 0, top: 0, x: 0, y: 0, z: 0, scale: 1, autoAlpha: 1 });

    /* ---- initial states ---- */
    var B = function (c) { return $('.' + c); };
    gsap.set($$('.beat'), { autoAlpha: 0, filter: 'blur(0px)', y: 0 });
    gsap.set('.b-boomer', { yPercent: -50 });   // this one sits in the middle of the screen
    gsap.set(B('b-q'), { autoAlpha: 1 });
    // the wipe's box leaves room for the window's shadow (a clip at the window's own edge cut the shadow square)
    var gClip0 = 'inset(-90px -2000px -150px -2000px)', gClip1 = 'inset(-90px -2000px ' + (gH + 90) + 'px -2000px)';
    // 2026-12-10: where the sky can draw the window's own pieces, it takes the whole window over on the first frame
    // of the breakup (no wipe line); other browsers keep the wipe
    var ownsChat = !!(sky && sky.ownsChat && sky.ownsChat());
    // its own layer, so fading it and handing it to the sky never repaints its big soft shadow (2026-12-10: a 131 ms
    // repaint on the first breakup frame without it)
    gsap.set(gchat, ownsChat ? { autoAlpha: 0, willChange: 'opacity' } : { autoAlpha: 0, clipPath: gClip0 });
    gsap.set(glog, { y: 0 });
    gsap.set(greset, { autoAlpha: 0, xPercent: 130 });
    gsap.set(gflag, { autoAlpha: 0, xPercent: -50, rotation: -3, scale: 1 });
    gsap.set('.gm.hal', { '--hal': 0 });
    var ctxBar = $('#ctxBar');
    ctxEl.textContent = '12%'; ctxEl.parentNode.classList.remove('hot');
    if (ctxBar) ctxBar.style.transform = 'scaleX(.12)';
    gsap.set(bothLines, { autoAlpha: 0, y: 0 });
    gsap.set(svg, { opacity: 0 });
    // HOME shows through the KEVIN letters: a mask made from the very same letter picture as the points and the
    // solid word, so all three line up on every browser (the old SVG letters drew differently on iPhones)
    // (2026-10-16: the see-through letters and the zoom are retired; HOME no longer shows through a letter mask)
    var maskUrl = null;
    function homeMask(s) {
      var hs = home.style;
      if (!maskUrl || s === null) { hs.maskImage = hs.webkitMaskImage = 'none'; return; }
      hs.maskImage = hs.webkitMaskImage = 'url(' + maskUrl + ')';
      hs.maskRepeat = hs.webkitMaskRepeat = 'no-repeat';
      hs.maskSize = hs.webkitMaskSize = (W * s) + 'px ' + (H * s) + 'px';
      hs.maskPosition = hs.webkitMaskPosition = (iCx - iCx * s) + 'px ' + (iCy - iCy * s) + 'px';
    }
    gsap.set(home, { autoAlpha: 0, clipPath: 'none', webkitClipPath: 'none' });
    homeMask(BURST ? null : 1);
    gsap.set('.home-tabs li', { autoAlpha: 0 });
    /* ---- the solid KEVIN that glides into HOME (Anthony 2026-10-16: "something a little bit more solid" than the black
       letters zooming). A copy of the very same letter picture the points and the solid word come from sits above HOME,
       so the hand-over from the star canvas cannot jump; it shrinks into HOME's own KEVIN label and turns gold. ---- */
    // the briefing types itself out later: reserve its full height now so HOME never shifts while it types
    brief.style.minHeight = ''; brief.textContent = briefTxt; brief.style.minHeight = brief.offsetHeight + 'px';
    var fly = $('#kvFly'), kvLab = $('.home-kv'), flyGold = null, wd = sky && sky.wordPic ? sky.wordPic() : null;
    if (!fly) { fly = document.createElement('div'); fly.id = 'kvFly'; fly.className = 'kv-fly'; fly.setAttribute('aria-hidden', 'true'); sin.appendChild(fly); }
    fly.replaceChildren();
    var oldDock = kvLab.querySelector('canvas');
    if (oldDock) oldDock.remove();
    kvLab.classList.remove('has-wordmark');
    gsap.set(fly, { clearProps: 'transform' });
    var flyTo = null;
    if (wd && !BURST) {
      function markCanvas(warm) {
        var c = document.createElement('canvas'); c.width = wd.img.width; c.height = wd.img.height;
        var g = c.getContext('2d'); g.drawImage(wd.img, 0, 0);
        if (warm) { g.globalCompositeOperation = 'source-in'; g.fillStyle = '#FF6B3D'; g.fillRect(0, 0, c.width, c.height); }
        c.setAttribute('aria-hidden', 'true');
        return c;
      }
      flyGold = markCanvas(true);
      fly.append(markCanvas(false), flyGold);
      // HOME keeps the actual glyph image and the flight lands on its canvas bounds.
      // Its plain text underneath remains the still-page fallback and accessible name.
      var dock = markCanvas(true);
      kvLab.classList.add('has-wordmark');
      kvLab.appendChild(dock);
      var kr = dock.getBoundingClientRect();
      var cx = wd.x + wd.w / 2, cy = wd.y + wd.h / 2;
      flyTo = { x: kr.left - sr.left + kr.width / 2 - cx, y: kr.top - sr.top + kr.height / 2 - cy, scale: kr.width / wd.w };
      gsap.set(fly, { left: wd.x, top: wd.y, width: wd.w, height: wd.h, autoAlpha: 0, transformOrigin: '50% 50%' });
      gsap.set(flyGold, { opacity: 0 });
    }
    gsap.set(kvLab, { autoAlpha: flyTo ? 0 : 1 });
    gsap.set(stack, { autoAlpha: 0 });
    gsap.set('#stageSay', { autoAlpha: 0 });
    gsap.set(cursor, { autoAlpha: 0, x: W * 0.86, y: H * 0.96 });
    gsap.set($$('.c2,.c3,.c4,.c5,.c6,.c7'), { autoAlpha: 0, y: 8 });
    gsap.set($$('.lib-diff .dl'), { autoAlpha: 0 });
    gsap.set('#homePay', { autoAlpha: 0 });
    figs.forEach(function (f) { f.textContent = fmt(f, 0); });
    brief.textContent = '';

    // every story line is split into words once; a line comes in dim and its words light up in order (the original
    // page's opening), then the words go out in order
    $$('.beat').forEach(function splitWords(el) {
      if (el.getAttribute('data-split')) return; el.setAttribute('data-split', '1');
      [].slice.call(el.childNodes).forEach(function (n) {
        if (n.nodeType === 3) {
          var frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach(function (part) {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
            var s = document.createElement('span'); s.className = 'w'; s.textContent = part; frag.appendChild(s);
          });
          el.replaceChild(frag, n);
        } else if (n.nodeType === 1 && n.tagName !== 'BR') splitWords(n);
      });
    });
    gsap.set($$('.beat .w'), { opacity: 1 });
    // the three captions sit just above the chat box
    $$('.b-bloat,.b-halluc,.b-forget').forEach(function (c) { c.style.top = Math.max(phone ? 60 : 70, gTop - c.offsetHeight - (phone ? 14 : 22)) + 'px'; });
    gsap.set('.b-boomer', { yPercent: -50 });
    var tl = gsap.timeline({ defaults: { ease: 'none' } });
    // a slower opening (Anthony 2026-10-16: "a tiny bit slower, like how it highlights all the words"): every story step
    // before unit CUT plays S times slower, everything after moves later by SH. Baked in as each step is added (re-timing
    // finished tweens afterwards broke scrolling back up).
    var S = /[?&]nostretch/.test(location.search) ? 1 : 1.08, CUT = 10.0, SH = CUT * (S - 1);
    function warpAt(pos) { return pos < CUT ? pos * S : pos + SH; }
    function warpVars(v, pos) {
      if (!(pos < CUT) || S === 1) return v;
      var o = Object.assign({}, v);
      o.duration = (o.duration === undefined ? 0.5 : o.duration) * S;
      if (typeof o.stagger === 'number') o.stagger *= S;
      return o;
    }
    var rawFromTo = tl.fromTo.bind(tl), rawTo = tl.to.bind(tl);
    tl.fromTo = function (t, f, v, pos) { return rawFromTo(t, f, warpVars(v, pos), warpAt(pos)); };
    tl.to = function (t, v, pos) { return rawTo(t, warpVars(v, pos), warpAt(pos)); };
    function WS(c) { return $$('.w', B(c)); }
    function beatIn(c, at, d) {
      d = d || 0.6; var ws = WS(c);
      tl.fromTo(B(c), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.12 }, at);
      // on white the unlit words start at a readable grey (0.14 was a ghost on paper), then light up in order
      tl.fromTo(ws, { opacity: 0.3 }, { opacity: 1, duration: Math.max(0.1, d * 0.3), stagger: d * 0.7 / Math.max(1, ws.length), immediateRender: false }, at + 0.04);
    }
    function beatOut(c, at, d) {
      d = d || 0.35; var ws = WS(c);
      tl.fromTo(ws, { opacity: 1 }, { opacity: 0, duration: 0.1, stagger: d * 0.8 / Math.max(1, ws.length), immediateRender: false }, at);
      tl.fromTo(B(c), { autoAlpha: 1 }, { autoAlpha: 0, duration: 0.05, immediateRender: false }, at + d);
    }
    // an instant switch that always plays back when scrolling up (tl.set steps did not undo reliably once the
    // opening was stretched; Anthony 2026-10-16: "reverse the animations perfectly")
    function flip(target, from, to, at) { tl.fromTo(target, from, Object.assign({ duration: 0.001, immediateRender: false }, to), at); }
    var ctxP = { v: 12 };
    function ctxTo(v, at, d) { tl.fromTo(ctxP, { v: ctxP.v }, { v: v, duration: d, onUpdate: function () { ctxEl.textContent = Math.round(ctxP.v) + '%'; ctxEl.parentNode.classList.toggle('hot', ctxP.v > 85); if (ctxBar) ctxBar.style.transform = 'scaleX(' + (ctxP.v / 100).toFixed(3) + ')'; } }, at); ctxP.v = v; }

    // 1. the story
    tl.fromTo('.scroll-cue', { autoAlpha: 1 }, { autoAlpha: 0, duration: 0.3 }, 0.05);
    beatOut('b-q', 0.8, 0.36);
    tl.fromTo('.opening-offer,.opening-act,.opening-price', {autoAlpha: 1}, {autoAlpha: 0, duration: .28}, .78);
    beatIn('b-boomer', 1.12, 0.32);
    beatOut('b-boomer', 2.05, 0.3);
    // the chat: the log scrolls up as the context fills, it makes things up, then a fresh empty chat slides in
    tl.fromTo(gchat, { autoAlpha: 0, x: 0, y: 60, scale: 0.96, xPercent: -50 }, { autoAlpha: 1, x: 0, y: 0, scale: 1, xPercent: -50, duration: 0.5, ease: 'power3.out' }, 2.4);
    beatIn('b-bloat', 2.6);
    tl.fromTo(glog, { y: 0 }, { y: -travel, duration: 1.95 }, 2.75);
    ctxTo(100, 2.75, 1.95);
    // the captions above the chat hand over one after the other (overlapping grey words looked messy on paper)
    beatOut('b-bloat', 4.2); beatIn('b-halluc', 4.56);
    // the flag is stamped on, and the made-up lines are marked as it lands
    tl.fromTo(gflag, { autoAlpha: 0, xPercent: -50, scale: 1.7, rotation: -11 }, { autoAlpha: 1, xPercent: -50, scale: 1, rotation: -3, duration: 0.22, ease: 'back.out(2.4)' }, 4.75);
    tl.fromTo('.gm.hal', { '--hal': 0 }, { '--hal': 1, duration: 0.2, stagger: 0.1 }, 4.85);
    if (window.ScrambleTextPlugin) tl.to('.gm.hal', { scrambleText: { text: '{original}', chars: '01#%&?!', revealDelay: 0, speed: 0.6 }, duration: 0.8 }, 4.75);
    tl.fromTo(win1g, { x: 0, skewX: 0 }, { keyframes: { x: [0, -6, 5, -3, 0], skewX: [0, 2, -2, 1, 0] }, duration: 0.4 }, 5.2);
    beatOut('b-halluc', 5.85); beatIn('b-forget', 6.22);
    // the old chat is swiped away as the fresh one slides in: both stay solid objects (no see-through grey window on paper)
    // (2026-12-10: far enough to leave a wide screen too; it used to stop half on screen beside the new window)
    var swipeLeft = -(W + gr.width) / 2 - 140;
    tl.fromTo(win1g, { x: 0, xPercent: 0, rotation: 0, scale: 1 }, { x: swipeLeft, xPercent: 0, rotation: -5, scale: 0.96, duration: 0.7, ease: 'power3.inOut' }, 6.1);
    tl.fromTo(gflag, { autoAlpha: 1 }, { autoAlpha: 0, duration: 0.2, immediateRender: false }, 6.05);
    tl.fromTo(greset, { xPercent: 130, autoAlpha: 0 }, { xPercent: 0, autoAlpha: 1, duration: 0.7, ease: 'expo.out' }, 6.15);
    beatOut('b-forget', 7.55);
    // the chat window shatters into points, bottom rows first
    if (sky) tl.fromTo(sky.st, { shatter: 0 }, { shatter: 1, duration: 1.6 }, 7.7);
    // The sky draws the window from here on. The real window stays painted at 0.2% opacity (invisible, untappable)
    // instead of being hidden: hiding it threw its painted picture away, and repainting its big soft shadow when the
    // scroll came back cost a 300+ ms stall on phones (2026-12-10 measurement).
    // Once the window is gone (the same moment the original hid it) it is hidden for real, so browsers that repaint
    // the whole page every frame stop paying for its shadow (2026-12-10: 350 ms frames in WebKit without it).
    if (ownsChat) {
      flip(gchat, { opacity: 1, pointerEvents: 'auto', attr: { 'aria-hidden': 'false' } }, { opacity: 0.002, pointerEvents: 'none', attr: { 'aria-hidden': 'true' } }, 7.7);
      flip(gchat, { visibility: 'visible' }, { visibility: 'hidden' }, 8.6);
    } else {
      tl.fromTo(gchat, { clipPath: gClip0 }, { clipPath: gClip1, duration: 0.88 }, 7.7);
      flip(gchat, { autoAlpha: 1 }, { autoAlpha: 0 }, 8.6);
    }
    // 2. KEVIN: the points fly together into the letters
    tl.fromTo(built, { autoAlpha: 0, y: 16 }, { autoAlpha: 1, y: 0, duration: 0.45, ease: 'power2.out' }, 10.05);
    if (sky) {
      tl.fromTo(sky.st, { gather: 0 }, { gather: 1, duration: 2.0 }, 10.15);
      tl.fromTo(sky.st, { stars: 0 }, { stars: 1, duration: 1.3 }, 10.3);
    }
    tl.fromTo(line, { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.45, ease: 'power2.out' }, 11.9);
    if (sky && !BURST) tl.fromTo(sky.st, { release: 0 }, { release: 1, duration: 1.2 }, 12.3);
    // THE CROSSING (2026-11-26): the night opens out of the middle of the word. The word itself hands over from the
    // star canvas to its exact copy above the night first, so the orange letters stay on top of both worlds.
    var C0 = 12.35, ND = 2.1, XS = 1.55;
    if (night) {
      if (flyTo) {
        // Cover the assembled bitmap with the identical flight bitmap before retiring the lower layer.
        flip(fly, { autoAlpha: 0 }, { autoAlpha: 1 }, C0 - 0.05);
        flip(sky.st, { word: 1 }, { word: 0 }, C0 - 0.03);
      }
      // slow while the disc grows out of the I and swallows the word, then it sweeps out to the corners
      // the I splits open quickly (the slit is only a beat), then it widens slowly round the word and sweeps out
      var a0 = Math.min(0.2, (slit * 1.25) / nR);
      tl.fromTo(nP, { r: 0 }, { r: nR, duration: ND, ease: function (u) { return u < 0.1 ? a0 * (u / 0.1) : a0 + (1 - a0) * Math.pow((u - 0.1) / 0.9, 1.75); }, onUpdate: paintNight }, C0);
      // the night's own stars drift up a little while the night opens and HOME arrives
      if (nSky) tl.fromTo(nSky, { y: H * 0.05 }, { y: -H * 0.07, duration: ND + 2.6 }, C0);
    }
    // the two lines leave once the night is whole (moved later by XS with everything after them)
    tl.fromTo(bothLines, { autoAlpha: 1, y: 0 }, { autoAlpha: 0, y: -18, duration: 0.4 }, 13.45);
    if (BURST) {
      // 3b. ?kv=burst (Anthony 2026-10-15): the solid word turns back into its points, then blows outward into the
      // star field. Every star behind the rest of the page comes out of the letters. HOME settles in as they land.
      if (sky) {
        tl.fromTo(sky.st, { release: 0 }, { release: 1, duration: 1.7 }, 13.3);
      }
      tl.fromTo(home, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.8, ease: 'power1.inOut' }, 14.2);
      tl.fromTo(homeIn, { scale: 1.06 }, { scale: 1, duration: 1.0, ease: 'power2.out' }, 14.2);
    } else {
    // 3. the solid word glides up into HOME's KEVIN label and turns gold while HOME settles in around it
    if (flyTo) {
      if (!night) {
        flip(fly, { autoAlpha: 0 }, { autoAlpha: 1 }, 13.48);
        flip(sky.st, { word: 1 }, { word: 0 }, 13.5);
      }
      // One eased progress value carries both position and apparent size. Logarithmic scale
      // keeps the last few pixels of movement legible instead of shrinking abruptly at the end.
      var flight = { progress: 0 };
      tl.fromTo(flight, { progress: 0 }, { progress: 1, duration: 1.45, ease: 'power2.inOut',
        onUpdate: function () {
          var p = flight.progress;
          gsap.set(fly, { x: flyTo.x * p, y: flyTo.y * p, scale: Math.pow(flyTo.scale, p) });
        } }, 13.55);
      tl.fromTo(flyGold, { opacity: 0 }, { opacity: 1, duration: 0.7 }, 14.08);
      // HOME is fully opaque and the bitmap already rests in place at this handoff.
      flip(kvLab, { autoAlpha: 0 }, { autoAlpha: 1 }, 15.1);
      flip(fly, { autoAlpha: 1 }, { autoAlpha: 0 }, 15.12);
    } else if (sky) tl.fromTo(sky.st, { word: 1 }, { word: 0, duration: 0.5 }, 13.7);
    // HOME comes in as the word lands, so the big letters never sit on top of HOME's words
    // HOME holds still so the word docks on the exact spot
    // (2026-11-26: it starts settling in while the small word is still gliding, so the night never sits empty)
    tl.fromTo(home, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.62, ease: 'power1.inOut' }, 14.42);
    }
    // the arrival: the tabs come up, the Quotes tab underlines, the figures roll up, Kevin's briefing types
    tl.fromTo('.home-tabs li', { autoAlpha: 0, y: 6 }, { autoAlpha: 1, y: 0, duration: 0.35, stagger: 0.08, ease: 'power2.out' }, 14.4);
    tl.fromTo('.home-tabs li.on', { '--tab': 0 }, { '--tab': 1, duration: 0.6, ease: 'power2.inOut' }, 14.85);
    figs.forEach(function (f, i) {
      var p = { v: 0 }, to = +f.getAttribute('data-to');
      tl.fromTo(p, { v: 0 }, { v: to, duration: 0.9, ease: 'power2.out', onUpdate: function () { f.textContent = fmt(f, p.v); } }, 14.9 + i * 0.12);
    });
    var bP = { n: 0 };
    tl.fromTo(bP, { n: 0 }, { n: briefTxt.length, duration: 1.1, onUpdate: function () { brief.textContent = briefTxt.slice(0, Math.round(bP.n)); } }, 15.0);
    // a payment lands
    var col = $('#figCollected'), cP = { v: 46215 };
    tl.fromTo('#homePay', { autoAlpha: 0, y: 8 }, { autoAlpha: 1, y: -14, duration: 0.3 }, 16.6);
    tl.fromTo(cP, { v: 46215 }, { v: 46555, duration: 0.6, ease: 'power2.out', immediateRender: false, onUpdate: function () { if (this.progress() > 0) col.textContent = '$' + Math.round(cP.v).toLocaleString('en-US'); } }, 16.7);
    tl.fromTo('#homePay', { autoAlpha: 1 }, { autoAlpha: 0, duration: 0.3 }, 17.5);
    // the cursor arrives and clicks (the zoom is retired 2026-12-21: it cut the dashboard's words at every size)
    tl.fromTo(cursor, { autoAlpha: 0, x: W * 0.86, y: H * 0.96 }, { autoAlpha: 1, x: bvx + 6, y: bvy + 4, duration: 0.8, ease: 'power2.out' }, 17.8);
    tl.fromTo(go, { scale: 1 }, { scale: 0.94, duration: 0.08 }, 18.62);
    tl.fromTo(cursor, { scale: 1 }, { scale: 0.86, duration: 0.08 }, 18.62);
    // HOME is gone at once, like the real app; the chat is underneath
    flip(home, { autoAlpha: 1 }, { autoAlpha: 0 }, 18.75);
    flip(cursor, { autoAlpha: 1 }, { autoAlpha: 0 }, 18.75);
    flip(stack, { autoAlpha: 0 }, { autoAlpha: 1 }, 18.75);
    tl.fromTo('#stageSample', { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.2 }, 18.75);
    tl.fromTo('.c2', { autoAlpha: 0, y: 8 }, { autoAlpha: 1, y: 0, duration: 0.3, stagger: 0.15 }, 18.95);
    tl.fromTo('.c3', { autoAlpha: 0, y: 8 }, { autoAlpha: 1, y: 0, duration: 0.3 }, 19.4);
    tl.fromTo('.c4', { autoAlpha: 0, y: 8 }, { autoAlpha: 1, y: 0, duration: 0.3 }, 19.75);
    tl.fromTo('.c5', { autoAlpha: 0, y: 8 }, { autoAlpha: 1, y: 0, duration: 0.3 }, 20.1);
    tl.fromTo('.lib-diff .dl', { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.1, stagger: 0.08 }, 20.2);
    // small screens: the finished steps fold away so the request, the total and the question fit together
    if (innerWidth < 900 || innerHeight < 800) tl.to('.c2,.c3,.lib-diff .dl,.lib-diff .dmore', { height: 0, margin: 0, padding: 0, autoAlpha: 0, overflow: 'hidden', duration: 0.2 }, 20.75);
    tl.fromTo('.c6', { autoAlpha: 0, y: 8 }, { autoAlpha: 1, y: 0, duration: 0.3 }, 20.85);
    var stEl = $('#libStatus');
    var stAt = { v: 0 };   // the status line follows the playhead both ways
    tl.fromTo(stAt, { v: 0 }, { v: 1, duration: 0.001, immediateRender: false, onUpdate: function () { stEl.textContent = stAt.v >= 1 ? '✓ draft ready · waiting for Mike' : 'step 3 · writing the quote'; } }, 20.9);
    // 4. the approval: the draft waits for Mike, and the one line about it
    tl.fromTo('.c7', { autoAlpha: 0, y: 8 }, { autoAlpha: 1, y: 0, duration: 0.3 }, 21.35);
    tl.fromTo('#stageSay', { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.35, ease: 'power2.out' }, 21.6);
    var E = 22.9;
    UNIT = Math.round(H * 0.34);
    // THE CROSSING BACK: the stage holds for one more screen while the next section, a sheet of paper, is laid over it.
    // That section is pulled up by exactly one screen (--paperLap), so its top edge meets the top of the screen the
    // moment the pin lets go. The dark scene settles back underneath as the sheet comes over.
    var PL = H / UNIT, P0 = E + 0.2;
    gsap.set(stack, { scale: 1, transformOrigin: '50% 40%' });
    if (dusk) { gsap.set(dusk, { opacity: 0 }); tl.fromTo(dusk, { opacity: 0 }, { opacity: 0.7, duration: PL, ease: 'power1.in' }, P0); }
    tl.fromTo(stack, { scale: 1 }, { scale: 0.93, duration: PL, ease: 'power1.in' }, P0);
    html.style.setProperty('--paperLap', H + 'px');
    var total = P0 + PL;
    tl.to({}, { duration: 0.01 }, total);
    // the crossing's hold: everything from the lines leaving on moves later by XS
    tl.shiftChildren(XS, false, 13.4 + SH);
    // the slow assembly (2026-10-15): everything from the solid letters on moves later by D
    var D = 0.5;
    tl.shiftChildren(D, false, 11.4 + SH);
    // a tighter opening (2026-11-26: two short lines held a whole phone screen): the chat and everything after it
    // come OS sooner
    var OS = 0.36;
    tl.shiftChildren(-OS, false, 2.35 * S);
    // two story lines were cut (2026-12-21): KEVIN and everything after it come CB sooner
    var CB = 0.75;
    tl.shiftChildren(-CB, false, 10.0 + SH - OS);
    tl.fromTo = rawFromTo; tl.to = rawTo;
    var ADD = D + SH + XS - OS - CB;
    E += ADD; total += ADD;

    var clickAt = 18.75 + ADD;
    // the menu steps aside while HOME's click and the full-screen chat play (the chat has its own top bar)
    var hideA = 17.4 + ADD, hideB = total + 1;
    var prodEl = document.getElementById('product');
    stageTL = tl;
    tl.scrollTrigger = ScrollTrigger.create({
      trigger: '#stage', start: 'top top', end: '+=' + Math.round(total * UNIT), pin: '.stage-in', scrub: FINE ? 0.16 : 0.4,
      animation: tl, anticipatePin: 1,
      onLeave: function () { nav.classList.remove('hide'); nav.inert = false; navTick(); },
      onEnterBack: function () { navTick(); }
    });
    stageST = tl.scrollTrigger;
    // the nav follows the world: dark once the night has passed its buttons, white again once the paper is under it
    navTick = function () {
      if (!stageST) return;
      // The paper cannot intersect the pin during the early scenes. Only measure near
      // the handoff, and collect both rectangles before changing any styles.
      var nearPaper = stageST.end - scrollNow < H * 2;
      var pTop = nearPaper && prodEl ? prodEl.getBoundingClientRect().top : Infinity;
      var sr2 = pTop < H + 2 ? sin.getBoundingClientRect() : null;
      var t = tl.time();
      // far down the page with everything already put back: nothing to do
      if (pTop < -400 && sin.style.visibility === 'hidden' && !html.classList.contains('kv-stage') && !html.classList.contains('kv-night') && !nav.classList.contains('hide')) return;
      // on the pinned stage nothing scrolls under the nav, so it drops its white bar until the paper comes back under it
      var onStage = pTop > navH - 1 && stageST.progress < 1;
      var dark = onStage && nP.r >= rNav;
      if (html.classList.contains('kv-stage') !== onStage) html.classList.toggle('kv-stage', onStage);
      if (html.classList.contains('kv-night') !== dark) html.classList.toggle('kv-night', dark);
      var hideNav = stageST.isActive && t > hideA && t < hideB && !nav.contains(document.activeElement);
      if (nav.classList.contains('hide') !== hideNav) { nav.classList.toggle('hide', hideNav); nav.inert = hideNav; }
      // the stage only exists above the paper's leading edge (the sections after the sheet are see-through)
      var cut = sr2 ? Math.max(0, Math.round(sr2.bottom - Math.max(sr2.top, pTop))) : 0;
      var clip = cut <= 0 ? '' : cut >= sr2.height - 1 ? 'inset(0 0 100% 0)' : 'inset(0 0 ' + cut + 'px 0)';
      if (sin.style.clipPath !== clip) { sin.style.clipPath = clip; sin.style.webkitClipPath = clip; }
      var gone = !!sr2 && cut >= sr2.height - 1;
      if ((sin.style.visibility === 'hidden') !== gone) sin.style.visibility = gone ? 'hidden' : '';
    };
    tl.eventCallback('onUpdate', function () {
      if (sky && sky.render) sky.render();
      navTick();
    });
    window.KV = { tl: tl, st: stageST, unit: UNIT, total: total, jump: jumpUnit, E: E, click: clickAt };
    requestAnimationFrame(function () { navTick(); });
  }

  function fmt(f, v) { var p = f.getAttribute('data-pre') || ''; return p + Math.round(v).toLocaleString('en-US'); }

  // the night's own sky: A2's quiet star look (cool white points, a few warm ones), drawn once per layout, a little
  // taller than the screen so it can drift. Seeded, so it is the same sky every time.
  function paintNightSky(cv, W, H, phone) {
    var dpr = Math.min(2, window.devicePixelRatio || 1), h = Math.round(H * 1.2);
    cv.width = Math.round(W * dpr); cv.height = Math.round(h * dpr);
    cv.style.width = W + 'px'; cv.style.height = h + 'px'; cv.style.top = (-H * 0.1) + 'px';
    var g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, h);
    var s = 20261126;
    function r() { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }
    var n = Math.round(W * h / (phone ? 1900 : 3000));
    for (var i = 0; i < n; i++) {
      var x = r() * W, y = r() * h, big = r() < 0.06, z = r();
      var rad = big ? 1.05 + r() * 0.45 : 0.4 + z * 0.55, a = big ? 0.8 : 0.16 + z * 0.5;
      g.globalAlpha = a; g.fillStyle = r() < 0.12 ? '#ffb196' : '#d9dce4';
      g.beginPath(); g.arc(x, y, rad, 0, 6.2832); g.fill();
    }
    g.globalAlpha = 1;
  }

  function jumpUnit(u) {
    if (!stageST) return;
    var y = stageST.start + (u / stageTL.duration()) * (stageST.end - stageST.start);
    window.scrollTo(0, y);
    scrollNow = window.scrollY;
    ScrollTrigger.update();
    // Scene links seek immediately, even when wheel steps are being interpolated.
    var scrub = stageST.getTween();
    if (scrub) scrub.progress(1);
  }
  function jumpSection(id, p) {
    var o = others.filter(function (x) { return x.vars && x.vars.id === id; })[0];
    var y = o ? o.start + p * (o.end - o.start) : ($('#' + id).getBoundingClientRect().top + window.scrollY);
    window.scrollTo(0, y);
    scrollNow = window.scrollY;
    ScrollTrigger.update();
  }

  /* =================== THE FOOT WORD =================== */
  function buildFoot() {
    // Finish the wordmark before the final pixel, even on fractional viewport heights.
    var fw = gsap.fromTo('.foot-word', { yPercent: 40 }, { yPercent: 0, ease: 'none', scrollTrigger: { trigger: '.foot', start: 'top bottom', end: 'bottom bottom+=10', scrub: true } });
    others.push(fw.scrollTrigger);
  }

  /* =================== helpers used in every mode =================== */
  // phones: Start with one job and See prices in thumb reach once the story is over. It steps aside inside pricing and at
  // the final call (they have their own buttons), and the menu's two buttons step aside while it shows.
  function setupBar() {
    var bar = $('#abar'), prod = $('#product'), pr = $('#pricing'), fin = $('#final'); if (!bar || !prod || !pr || !fin) return;
    bar.hidden = false;
    var on = null, raf = 0, sy = window.scrollY, vh = window.innerHeight, vw = window.innerWidth;
    // the scroll position is read first thing in the scroll event, while the layout is clean (2026-12-10: read in
    // the frame after the timeline's style changes it forced a full layout on every frame of the opening)
    function measure() { sy = window.scrollY; vh = window.innerHeight; vw = window.innerWidth; }
    function check() {
      raf = 0;
      var nearSections = !stageST || stageST.end - sy < vh * 2;
      var show = false;
      if (vw < 900 && nearSections && prod.getBoundingClientRect().top < vh * 0.75) {
        var p = pr.getBoundingClientRect();
        show = !(p.top < vh - 60 && p.bottom > 60) && fin.getBoundingClientRect().top > vh - 40;
      }
      if (show === on) return; on = show;
      bar.classList.toggle('on', show); html.classList.toggle('abar-on', show);
    }
    window.addEventListener('scroll', function () { measure(); if (!raf) raf = requestAnimationFrame(check); }, { passive: true, capture: true });
    window.addEventListener('resize', function () { measure(); check(); });
    check();
  }
})();
