/* KEVIN fresh build: the page's motion. One pinned camera for the story, KEVIN, HOME, the click, the chat and the
   stack, then a few smaller scenes. Every scrubbed tween sets both ends (fromTo or an explicit set first). */
(function () {
  'use strict';
  var html = document.documentElement;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* ---------- works in every mode ---------- */
  // the big KEVIN at the foot of the page: sized to the width of the screen, centred (2026-10-16: it ran off the right)
  function fitFoot() {
    var f = document.querySelector('.foot-word'); if (!f) return;
    f.style.fontSize = '100px';
    var r = document.createRange(); r.selectNodeContents(f);
    var w = r.getBoundingClientRect().width, avail = f.clientWidth * 0.94;
    if (w > 0) f.style.fontSize = (100 * avail / w) + 'px';
  }
  fitFoot();
  if (document.fonts) document.fonts.ready.then(fitFoot);
  window.addEventListener('resize', fitFoot);
  buildTicks();
  setupTabs();
  var brain = null, mini = null, liftMini = null;
  if (window.KVBrainView) {
    // layer 01 is the real brain recording: plays when the layer comes forward, holds its last frame after
    var bvid = $('#brainVid');
    if (bvid) {
      // the poster is set in buildAll (cinema) or stillFrames (still page), never before the stage is built
      if (html.classList.contains('still') || !window.gsap) bvid.poster = bvid.getAttribute(window.innerWidth < 760 ? 'data-pm' : 'data-pd');
      brain = { running: false, reveal: 0,
        start: function () { this.running = true; loadVids(); if (bvid.ended) bvid.currentTime = 0; var p = bvid.play(); if (p && p.catch) p.catch(function () {}); },
        stop: function () { this.running = false; bvid.pause(); }, resize: function () {}, draw: function () {} };
    }
    if ($('#miniVid')) {
      var mv = $('#miniVid');
      document.documentElement.style.setProperty('--mbw', Math.round(582 / Math.min(3, window.devicePixelRatio || 1)) + 'px');
      mini = { running: false, start: function () { this.running = true; loadVids(); var p = mv.play(); if (p && p.catch) p.catch(function () {}); },
        stop: function () { this.running = false; mv.pause(); }, resize: function () {}, draw: function () {} };
    }
    if ($('#liftMini')) liftMini = new KVBrainView($('#liftMini'), { mini: true });
    renderSignals();
  }

  var CINEMA = html.classList.contains('js') && window.gsap && window.ScrollTrigger;
  if (!CINEMA) {
    html.className = 'still';
    setupThemes();
    setupBar();
    if (document.fonts) document.fonts.ready.then(stillFrames); else stillFrames();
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
  var picker = $('#scenePicker');
  var sceneTimes = {};
  if (picker) picker.addEventListener('change', function () {
    var scene = picker.value;
    if (scene === 'product') {
      var product = $('#product');
      product.setAttribute('tabindex', '-1');
      product.focus({ preventScroll: true });
      product.scrollIntoView({ block: 'start' });
    } else if (Object.prototype.hasOwnProperty.call(sceneTimes, scene)) {
      jumpUnit(sceneTimes[scene]);
    }
    picker.value = '';
  });
  var themes = setupThemes();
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
      // the pinned stage ignores small height changes (a phone's toolbar sliding); the departments re-measure on any
      if (Math.abs(w - lastW) < 2 && Math.abs(h - lastH) < 160) { if (lastW) layoutDepts(); return; }
      var keep = stageST ? (window.scrollY - stageST.start) / Math.max(1, stageST.end - stageST.start) : 0;
      buildAll();
      if (stageST && keep > 0 && keep < 1) window.scrollTo(0, stageST.start + keep * (stageST.end - stageST.start));
    }, 220);
  });

  function buildAll() {
    lastW = window.innerWidth; lastH = window.innerHeight;
    html.classList.add('kv-ready');   // the stage's placeholder length (css) hands over to the real pin
    // phone or desktop cut of the brain recording, matched to the layout every time it is built
    var bv0 = $('#brainVid');
    if (bv0) { bv0.poster = bv0.getAttribute(lastW < 760 ? 'data-pm' : 'data-pd'); if (bv0.getAttribute('src')) loadVids(); }
    if (stageTL) { stageTL.scrollTrigger && stageTL.scrollTrigger.kill(true); stageTL.kill(); }
    others.forEach(function (o) { o.kill && o.kill(true); });
    others = [];
    buildStage();
    buildPayoff();
    buildScreens();
    buildThemesScroll();
    buildDepts();
    buildSmall();
    ScrollTrigger.refresh();
  }

  function loadVids() {
    var bv = document.getElementById('brainVid'), mv2 = document.getElementById('miniVid');
    var want = bv && bv.getAttribute(window.innerWidth < 760 ? 'data-m' : 'data-d');
    if (bv && bv.getAttribute('src') !== want) { bv.src = want; bv.preload = 'auto'; }
    if (mv2 && !mv2.getAttribute('src')) { mv2.src = mv2.getAttribute('data-src'); mv2.preload = 'auto'; }
  }
  // "Go to chat" on the HOME screen: a tap plays on to the chat, like the cursor does (no jump inside the pinned stage)
  var goEl = document.getElementById('homeGo');
  if (goEl) goEl.addEventListener('click', function (e) {
    if (!window.KV || !KV.st) return; e.preventDefault();
    var y = KV.st.start + ((KV.click + 0.5) / KV.tl.duration()) * (KV.st.end - KV.st.start);
    window.scrollTo({ top: y, behavior: 'smooth' });
  });
  /* "See pricing" in the nav: shown from the KEVIN line on; a straight jump (no long scroll through the animations) */
  var navPriceEl = document.getElementById('navPrice');
  function navPriceOn(on) { if (navPriceEl) navPriceEl.classList.toggle('on', !!on); }
  // second rendition of the KEVIN moment: ?kv=burst (the word blows out into the stars instead of the fly-through)
  var BURST = /[?&]kv=burst/.test(location.search);

  /* =================== THE STAGE =================== */
  function buildStage() {
    var sin = $('.stage-in'), W = sin.clientWidth, H = sin.clientHeight, phone = W < 900;
    var sky = window.KVSky;
    // the real picker card is 1290 px wide: never show it bigger than its own pixels (crisp on any screen)
    document.documentElement.style.setProperty('--pk', Math.round(1290 / Math.min(3, window.devicePixelRatio || 1)) + 'px');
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

    /* ---- the stack geometry ---- */
    var lyBrain = $('#lyBrain'), lyChat = $('#lyChat'), lyModels = $('#lyModels'), lySkills = $('#lySkills'), lyHooks = $('#lyHooks');
    var order = [lyBrain, lyChat, lyModels, lySkills, lyHooks];
    var cards = [lyBrain, lyModels, lySkills, lyHooks];
    var cw, ch, top0 = phone ? 62 : 0;
    if (phone) { cw = W - 32; ch = Math.min(H * 0.56, cw * 1.18); }
    else { cw = Math.min(W - 64 - W * 0.4, 1000); ch = Math.min(cw * 0.62, H * 0.7); }
    // phones: the models card is only as tall as the real picker card (no empty box around it)
    var mh = phone ? Math.round((cw - 16) * 854 / 1290 + 16) : ch;
    cards.forEach(function (c) { var h = c === lyModels ? mh : ch; gsap.set(c, { width: cw, height: h, left: (W - cw) / 2, top: (H - h) / 2, right: 'auto', bottom: 'auto' }); });
    if (phone) {
      // phones: the layer and its caption sit together in the middle of the screen (2026-10-16: they sat high, with
      // dead space under them). Captions stay top-aligned at one height (ruling 20), so use the tallest one.
      var capMax = 0;
      $$('.cap').forEach(function (c) { capMax = Math.max(capMax, c.offsetHeight); });
      top0 = Math.max(58, Math.round((H - (ch + 14 + capMax)) / 2));
    }
    gsap.set(lyChat, { clearProps: 'width,height,left,top' });
    var chatFull = { width: W, height: H, left: 0, top: 0 }, chatCard = { width: cw, height: ch, left: (W - cw) / 2, top: (H - ch) / 2 };
    var capTop = phone ? top0 + ch + 14 : 0;
    $('#caps').style.setProperty('--capTop', capTop + 'px');
    function boxOf(el) { return { w: cw, h: el === lyModels ? mh : ch }; }
    var fit = { dx: 0, dy: 0, k: 1 };
    function slot(el, i) {
      var b = boxOf(el);
      if (phone) {
        var vw = W * 0.72;
        return { x: fit.dx, y: (-0.27 + 0.135 * i) * H + fit.dy, z: 0, rotationX: 52, rotationY: 0, rotationZ: -14, scale: fit.k * vw / b.w };
      }
      var vw2 = W * 0.255;
      return { x: W * (0.15 + 0.175 * i) - W / 2 + fit.dx, y: -0.05 * H + fit.dy, z: -i * 70, rotationX: 0, rotationY: -32, rotationZ: 0, scale: fit.k * vw2 / b.w };
    }
    function focus(el) {
      var b = boxOf(el);
      if (phone) {
        var s = Math.min((W - 32) / b.w, ch / b.h);
        return { x: 0, y: top0 + ch / 2 - H / 2, z: 0, rotationX: 0, rotationY: 0, rotationZ: 0, scale: s };
      }
      var areaL = W * 0.4, areaR = W - 64, s2 = Math.min((areaR - areaL) / b.w, (H * 0.72) / b.h);
      return { x: (areaL + areaR) / 2 - W / 2, y: H * 0.02, z: 0, rotationX: 0, rotationY: 0, rotationZ: 0, scale: s2 };
    }
    var stack = $('#stack');
    // the tilted pile sits dead centre and fits the screen: lay it out, measure it, correct, twice
    gsap.set(stack, { autoAlpha: 1, scale: 1 });
    for (var it = 0; it < 3; it++) {
      order.forEach(function (el, i) { gsap.set(el, Object.assign({ autoAlpha: 1 }, el === lyChat ? chatCard : {}, slot(el, i))); });
      var u = null;
      order.forEach(function (el) { var r = el.getBoundingClientRect(); u = u ? { l: Math.min(u.l, r.left), t: Math.min(u.t, r.top), r: Math.max(u.r, r.right), b: Math.max(u.b, r.bottom) } : { l: r.left, t: r.top, r: r.right, b: r.bottom }; });
      var uw = u.r - u.l, uh = u.b - u.t;
      fit.k *= Math.min(1, (W - (phone ? 28 : 120)) / uw, (H - (phone ? 150 : 200)) / uh);
      fit.dx += W / 2 - (u.l - sr.left + uw / 2); fit.dy += (phone ? H / 2 + 22 : H / 2 + 10) - (u.t - sr.top + uh / 2);
    }
    gsap.set(order, { clearProps: 'transform,opacity,visibility,zIndex' });
    gsap.set([lyBrain, lyModels, lySkills, lyHooks], { x: 0, y: 0, z: -40, scale: 0.9 * W / cw, autoAlpha: 0 });
    gsap.set(lyChat, Object.assign({ x: 0, y: 0, z: 0, scale: 1, autoAlpha: 1 }, chatFull));

    /* ---- initial states ---- */
    var B = function (c) { return $('.' + c); };
    gsap.set($$('.beat'), { autoAlpha: 0, filter: 'blur(0px)', y: 0 });
    gsap.set('.b-boomer,.b-demo,.b-pc', { yPercent: -50 });   // these three sit in the middle of the screen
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
    gsap.set($$('.cap'), { autoAlpha: 0, y: 14 });
    gsap.set('#stackTitle', { autoAlpha: 0 });
    gsap.set(cursor, { autoAlpha: 0, x: W * 0.86, y: H * 0.96 });
    gsap.set($$('.c2,.c3,.c4,.c5,.c6'), { autoAlpha: 0, y: 8 });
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
    tl.fromTo('.opening-offer', {autoAlpha: 1}, {autoAlpha: 0, duration: .28}, .78);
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
    beatOut('b-forget', 6.9); beatIn('b-demo', 8.05, 0.75);
    // the points from the shattered chat hang back behind the words so they never sit on top of them
    if (sky) { tl.fromTo(sky.st, { hush: 0 }, { hush: 1, duration: 0.5 }, 7.6); tl.fromTo(sky.st, { hush: 1 }, { hush: 0, duration: 0.4, immediateRender: false }, 9.85); }
    // the chat window shatters into points, bottom rows first
    if (sky) tl.fromTo(sky.st, { shatter: 0 }, { shatter: 1, duration: 1.6 }, 7.2);
    // The sky draws the window from here on. The real window stays painted at 0.2% opacity (invisible, untappable)
    // instead of being hidden: hiding it threw its painted picture away, and repainting its big soft shadow when the
    // scroll came back cost a 300+ ms stall on phones (2026-12-10 measurement).
    // Once the window is gone (the same moment the original hid it) it is hidden for real, so browsers that repaint
    // the whole page every frame stop paying for its shadow (2026-12-10: 350 ms frames in WebKit without it).
    if (ownsChat) {
      flip(gchat, { opacity: 1, pointerEvents: 'auto', attr: { 'aria-hidden': 'false' } }, { opacity: 0.002, pointerEvents: 'none', attr: { 'aria-hidden': 'true' } }, 7.2);
      flip(gchat, { visibility: 'visible' }, { visibility: 'hidden' }, 8.1);
    } else {
      tl.fromTo(gchat, { clipPath: gClip0 }, { clipPath: gClip1, duration: 0.88 }, 7.2);
      flip(gchat, { autoAlpha: 1 }, { autoAlpha: 0 }, 8.1);
    }
    beatOut('b-demo', 8.95, 0.25); beatIn('b-pc', 9.2, 0.55);
    beatOut('b-pc', 9.85, 0.25);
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
    // the camera pushes in on Go to chat, the cursor arrives and clicks
    tl.fromTo(homeIn, { scale: 1, transformOrigin: bx + 'px ' + by + 'px' }, { scale: phone ? 1.55 : 1.7, transformOrigin: bx + 'px ' + by + 'px', duration: 1.0, ease: 'power2.inOut' }, 17.5);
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
    tl.fromTo('.c6', { autoAlpha: 0, y: 8 }, { autoAlpha: 1, y: 0, duration: 0.3 }, 20.85);
    var stEl = $('#libStatus');
    var stAt = { v: 0 };   // the status line follows the playhead both ways
    tl.fromTo(stAt, { v: 0 }, { v: 1, duration: 0.001, immediateRender: false, onUpdate: function () { stEl.textContent = stAt.v >= 1 ? '✓ draft ready · waiting for Mike' : 'step 3 · writing the quote'; } }, 20.9);
    // 4. the stack: the chat tilts back and the layers come out from behind it
    var T = 21.4;
    order.forEach(function (el, i) {
      // the chat re-lays itself out at card size while it tilts back, so its text is never shrunk in the stack
      var from = el === lyChat ? Object.assign({ x: 0, y: 0, z: 0, rotationX: 0, rotationY: 0, rotationZ: 0, scale: 1, autoAlpha: 1 }, chatFull)
        : { x: 0, y: 0, z: -40, rotationX: 0, rotationY: 0, rotationZ: 0, scale: 0.9 * W / cw, autoAlpha: 0 };
      tl.fromTo(el, from, Object.assign({ duration: 1.0, ease: 'power3.inOut', autoAlpha: 1 }, el === lyChat ? chatCard : {}, slot(el, i)), T + (el === lyChat ? 0 : 0.1 + i * 0.06));
    });
    tl.fromTo('#stackTitle', { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.4 }, T + 0.6);
    // desktop: layer 02 is the real Liberty screen once the chat has tilted back (phones keep the readable coded chat)
    if (!phone && $('#libReal')) tl.fromTo('#libReal', { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.45, ease: 'power1.inOut' }, T + 0.3);
    var DIM = phone ? 0 : 0.16;
    var F = T + 1.3, step = 1.2;
    order.forEach(function (el, i) {
      var at = F + i * step;
      flip(el, { zIndex: 5 - i }, { zIndex: 10 }, at);
      tl.fromTo(el, slot(el, i), Object.assign({ duration: 0.6, ease: 'power3.inOut' }, focus(el)), at);
      tl.fromTo($$('.cap')[i], { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.35 }, at + 0.3);
      if (i === 0) tl.fromTo(order.slice(1), { autoAlpha: 1 }, { autoAlpha: DIM, duration: 0.3 }, at);
      // the next layer brightens while the last one settles back, so there is no moment with every layer dim
      // (desktop only: on a phone the incoming layer would show tilted over the last caption)
      else tl.fromTo(el, { autoAlpha: DIM }, { autoAlpha: 1, duration: phone ? 0.3 : 0.24 }, phone ? at : at - 0.1);
      if (i === order.length - 1) return;   // ruling 17: the last layer stays in front and the page moves on
      tl.fromTo(el, { autoAlpha: 1 }, { autoAlpha: DIM, duration: 0.3 }, at + step - 0.05);
      tl.fromTo($$('.cap')[i], { autoAlpha: 1, y: 0 }, { autoAlpha: 0, y: -10, duration: 0.25 }, at + step - 0.05);
      tl.fromTo(el, focus(el), Object.assign({ duration: 0.55, ease: 'power3.inOut' }, slot(el, i)), at + step - 0.05);
      flip(el, { zIndex: 10 }, { zIndex: 5 - i }, at + step + 0.5);
    });
    var E = F + 5 * step;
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
    tl.fromTo = rawFromTo; tl.to = rawTo;
    var ADD = D + SH + XS - OS;
    T += ADD; F += ADD; E += ADD; total += ADD;

    var clickAt = 18.75 + ADD;
    sceneTimes = {
      opening: 0, chat: warpAt(5.4) - OS, name: 12.35 + SH + D - OS,
      home: 16.2 + ADD, work: 21.15 + ADD
    };
    order.forEach(function (_, i) { sceneTimes['layer' + i] = F + step * i + 0.85; });
    // the menu steps aside while HOME's click and the full-screen chat play (the chat has its own top bar)
    var hideA = 17.4 + ADD, hideB = T + 0.9;
    var prodEl = document.getElementById('product');
    stageTL = tl;
    tl.scrollTrigger = ScrollTrigger.create({
      trigger: '#stage', start: 'top top', end: '+=' + Math.round(total * UNIT), pin: '.stage-in', scrub: FINE ? 0.16 : 0.4,
      animation: tl, anticipatePin: 1,
      onLeave: function () { navPriceOn(true); nav.classList.remove('hide'); nav.inert = false; navTick(); if (brain) brain.stop(); if (mini) mini.stop(); },
      onEnterBack: function () { if (brain) brain.start(); navTick(); }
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
      if (picker) {
        if (picker.parentNode.hidden === onStage) picker.parentNode.hidden = !onStage;
        picker.parentNode.style.setProperty('--scene-progress', stageST.progress.toFixed(4));
      }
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
      var t = tl.time();
      navTick();
      // the two real recordings download only once HOME is near, so the first screen stays light
      if (t > 13 + SH - OS) loadVids();
      navPriceOn(t > 11.9 + D + SH - OS || stageST.progress >= 1);
      var live = stageST.isActive && t > T - 0.1 && t < F + step + 0.3;
      if (brain) { if (live && !brain.running) brain.start(); else if (!live && brain.running) brain.stop(); }
      if (mini) { var m = t > clickAt - 0.2 && t < T + 0.4 && stageST.isActive; if (m && !mini.running) mini.start(); else if (!m && mini.running) mini.stop(); }
      var focusing = t > F - 0.1;
      $('#stackTitle').style.visibility = focusing ? 'hidden' : '';
    });
    window.KV = { tl: tl, st: stageST, unit: UNIT, total: total, jump: jumpUnit, T: T, F: F, E: E, click: clickAt };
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

  /* =================== REAL INTERFACES =================== */
  function buildScreens() {
    var sec = $('#screens'), sets = $$('.scr-set', sec), phone = window.innerWidth < 900;
    var sub = $('#scrSub'), cnt = $('#scrCount');
    sub.textContent = sets[0].dataset.sub; cnt.textContent = sets[0].dataset.n;   // the same caption going down or coming back
    gsap.set(sets, { autoAlpha: 0, xPercent: -50, yPercent: -50, x: 0, y: 0 });
    gsap.set($$('.lift', sec), { autoAlpha: 0, y: 0, scale: 1 });
    var tl = gsap.timeline({ defaults: { ease: 'none' } }), t = 0, marks = [];
    var sh = sets[0].offsetWidth / 1.7778, G = Math.max(0, (window.innerHeight - sh) / 2 - 178);
    sets.forEach(function (s, i) {
      marks.push([t, s]);
      var opens = i === 0 && $('.lift-pick', s);
      if (opens) { tl.fromTo(s, { autoAlpha: 1, y: 0 }, { autoAlpha: 1, y: 0, duration: 0.01 }, 0); t += 0.05; }
      else { tl.fromTo(s, { autoAlpha: 0, y: 40 }, { autoAlpha: 1, y: 0, duration: 0.5, ease: 'power2.out' }, t); t += 0.6; }
      var note = $('.scr-note', s);
      if (note && phone) { tl.fromTo(s, { y: 0 }, { y: -G, duration: 0.4 }, t); t += 0.9; tl.fromTo(s, { y: -G }, { y: 0, duration: 0.3 }, t); }
      else if (note) t += 0.8;
      $$('.lift', s).forEach(function (l) {
        if (l.classList.contains('lift-pick')) {
          // like the original page: the section OPENS zoomed in on the real picker card, then scrolling settles it back
          // into its place on the screen. The card is laid out at its zoomed size (sharp, never above its own pixels)
          // and shrinks into place, so it is never blown up.
          var sw = s.offsetWidth, sh = s.offsetHeight, px = parseFloat(l.style.getPropertyValue('--x')) / 100,
            py = parseFloat(l.style.getPropertyValue('--y')) / 100, pw = parseFloat(l.style.getPropertyValue('--w')) / 100;
          var rw = sw * pw, rh = rw * 854 / 1290, dpr = Math.min(3, window.devicePixelRatio || 1);
          var S = Math.max(1, Math.min(window.innerWidth * (phone ? 0.94 : 0.84) / rw, window.innerHeight * (phone ? 0.5 : 0.62) / rh, 1290 / (rw * dpr)));
          gsap.set(l, { position: 'absolute', left: sw / 2 - rw * S / 2, top: sh / 2 - rh * S / 2, width: rw * S, right: 'auto', margin: 0, transformOrigin: '50% 50%' });
          var tx = sw * px + rw / 2 - sw / 2, ty = sh * py + rh / 2 - sh / 2;
          tl.fromTo(l, { autoAlpha: 1, x: 0, y: 0, scale: 1 }, { autoAlpha: 1, x: 0, y: 0, scale: 1, duration: 0.01 }, 0);
          tl.fromTo($('.scr', s), { opacity: 0.3 }, { opacity: 0.3, duration: 0.01 }, 0);
          tl.fromTo(l, { x: 0, y: 0, scale: 1 }, { x: tx, y: ty, scale: 1 / S, duration: 1.0, ease: 'power3.inOut' }, t + 0.35);
          tl.fromTo($('.scr', s), { opacity: 0.3 }, { opacity: 1, duration: 0.6, ease: 'power2.inOut' }, t + 0.75);
          tl.fromTo(l, { autoAlpha: 1 }, { autoAlpha: 0, duration: 0.25 }, t + 1.4);
          t += 1.8;
        } else if (phone) {
          // phones, like the laptop (2026-10-15): the readable close-up card grows out of its own spot on the screen,
          // sits whole over the dimmed screen, then fades back into it
          var sw2 = s.offsetWidth, sh2 = s.offsetHeight, cs = l.style;
          var px2 = parseFloat(cs.getPropertyValue('--x')) / 100, py2 = parseFloat(cs.getPropertyValue('--y')) / 100, pw2 = parseFloat(cs.getPropertyValue('--w')) / 100;
          var li = $('.lift-img', l), ar = li ? (+li.getAttribute('height') / +li.getAttribute('width')) : 0.2;
          var rw2 = sw2 * pw2, rh2 = rw2 * ar, lw = Math.min(window.innerWidth * 0.94, 520);
          l.classList.add('zl');
          gsap.set(l, { position: 'absolute', left: sw2 / 2 - lw / 2, width: lw, right: 'auto', margin: 0, top: 0, transformOrigin: '50% 50%' });
          gsap.set(l, { top: sh2 / 2 - l.offsetHeight / 2 });
          var fx = sw2 * px2 + rw2 / 2 - sw2 / 2, fy = sh2 * py2 + rh2 / 2 - sh2 / 2, fsc = Math.max(0.12, rw2 / lw);
          tl.fromTo(l, { autoAlpha: 0, x: fx, y: fy, scale: fsc }, { autoAlpha: 1, x: fx, y: fy, scale: fsc, duration: 0.1 }, t);
          tl.fromTo(l, { x: fx, y: fy, scale: fsc }, { x: 0, y: 0, scale: 1, duration: 0.55, ease: 'power3.out', immediateRender: false }, t + 0.05);
          tl.fromTo($('.scr', s), { opacity: 1 }, { opacity: 0.28, duration: 0.35 }, t);
          // the camera pushes into that spot on the real screen while the card grows, and eases back out after
          var org = ((px2 + pw2 / 2) * 100).toFixed(1) + '% ' + ((py2 * 100) + (rh2 / sh2) * 50).toFixed(1) + '%';
          tl.fromTo($('.scr', s), { scale: 1, transformOrigin: org }, { scale: 1.45, transformOrigin: org, duration: 1.2, ease: 'power2.out' }, t);
          tl.fromTo($('.scr', s), { scale: 1.45 }, { scale: 1, duration: 0.45, ease: 'power2.inOut', immediateRender: false }, t + 1.35);
          tl.fromTo(l, { x: 0, y: 0, scale: 1 }, { x: fx, y: fy, scale: fsc, duration: 0.4, ease: 'power2.in', immediateRender: false }, t + 1.3);
          tl.fromTo(l, { autoAlpha: 1 }, { autoAlpha: 0, duration: 0.15, immediateRender: false }, t + 1.6);
          tl.fromTo($('.scr', s), { opacity: 0.28 }, { opacity: 1, duration: 0.3, immediateRender: false }, t + 1.45);
          t += 1.9;
        } else {
          tl.fromTo(l, { autoAlpha: 0, scale: 0.92, y: 18 }, { autoAlpha: 1, scale: 1.12, y: 0, duration: 0.45, ease: 'power2.out' }, t);
          tl.fromTo($('.scr', s), { opacity: 1 }, { opacity: 0.35, duration: 0.35 }, t);
          tl.fromTo(l, { autoAlpha: 1 }, { autoAlpha: 0, duration: 0.25 }, t + 1.15);
          tl.fromTo($('.scr', s), { opacity: 0.35 }, { opacity: 1, duration: 0.25 }, t + 1.15);
          t += 1.4;
        }
      });
      if (!$$('.lift', s).length && !note) t += 0.9;
      if (i < sets.length - 1) { tl.fromTo(s, { autoAlpha: 1 }, { autoAlpha: 0, duration: 0.35 }, t); t += 0.35; }
      else t += 0.5;
    });
    tl.to({}, { duration: 0.01 }, t);
    var st = ScrollTrigger.create({
      id: 'screens', trigger: '.scr-pin', start: 'top top', end: '+=' + Math.round(t * window.innerHeight * 0.26), pin: '.scr-pin', scrub: SCRUB, animation: tl,
      onToggle: function (self) { if (!liftMini) return; if (self.isActive) liftMini.start(); else liftMini.stop(); }
    });
    tl.eventCallback('onUpdate', function () {
        var now = tl.time(), cur = marks[0][1];
        marks.forEach(function (m) { if (now >= m[0] - 0.05) cur = m[1]; });
        if (sub.textContent !== cur.dataset.sub) { sub.textContent = cur.dataset.sub; cnt.textContent = cur.dataset.n; }
    });
    others.push(st);
  }

  /* =================== THE PAYOFF (A2's signature) =================== */
  // the three lead claims hold the screen one at a time; each one's words light up in order, the way the opening's
  // lines do, then its line follows. Claims 4 to 6, the strip and the buttons scroll normally underneath.
  function buildPayoff() {
    var pin = $('#payPin'); if (!pin) return;
    var leads = $$('.pay-lead', pin), bars = $$('.pp-bars i', pin), num = $('#payNum');
    var esc = function (x) { return x.replace(/&/g, '&amp;').replace(/</g, '&lt;'); };
    leads.forEach(function (li) {
      var h = $('h3', li); if (h.getAttribute('data-split')) return; h.setAttribute('data-split', '1');
      h.innerHTML = h.textContent.trim().split(/\s+/).map(function (w) { return '<span class="w">' + esc(w) + '</span>'; }).join(' ');
    });
    gsap.set(leads, { autoAlpha: 0, y: 0 }); gsap.set(leads[0], { autoAlpha: 1 });
    gsap.set(bars, { '--p': 0 });
    var tl = gsap.timeline({ defaults: { ease: 'none' } }), t = 0, SEG = 1.35;
    leads.forEach(function (li, i) {
      var ws = $$('h3 .w', li), p = $('p:last-child', li);
      if (i > 0) tl.fromTo(li, { autoAlpha: 0, y: 40 }, { autoAlpha: 1, y: 0, duration: 0.3, ease: 'power2.out' }, t);
      tl.fromTo(ws, { opacity: 0.16 }, { opacity: 1, duration: 0.12, stagger: 0.5 / Math.max(1, ws.length) }, t + 0.05);
      tl.fromTo(p, { autoAlpha: 0, y: 16 }, { autoAlpha: 1, y: 0, duration: 0.3, ease: 'power2.out' }, t + 0.5);
      tl.fromTo(bars[i], { '--p': 0 }, { '--p': 1, duration: 1.0 }, t);
      t += 1.1;
      if (i < leads.length - 1) { tl.fromTo(li, { autoAlpha: 1, y: 0 }, { autoAlpha: 0, y: -40, duration: 0.25, ease: 'power2.in', immediateRender: false }, t); t += 0.25; }
    });
    tl.to({}, { duration: 0.25 }, t);
    var st = ScrollTrigger.create({
      id: 'payoff', trigger: pin, start: 'top top', end: '+=' + Math.round(tl.duration() * window.innerHeight * 0.42), pin: pin, scrub: SCRUB, animation: tl
    });
    tl.eventCallback('onUpdate', function () { var i = Math.min(leads.length - 1, Math.floor((tl.time() + 0.01) / SEG)); num.textContent = '0' + (i + 1); });
    others.push(st);
    // desktop: the claim on screen leans a touch toward the pointer while it holds (a real object, not a flat slide)
    if (!pin.getAttribute('data-lean') && matchMedia('(pointer:fine)').matches) {
      pin.setAttribute('data-lean', '1');
      var box = $('.pay-leads', pin);
      gsap.set(pin, { perspective: 1400 });
      var rx = gsap.quickTo(box, 'rotationX', { duration: 0.7, ease: 'power3' }), ry = gsap.quickTo(box, 'rotationY', { duration: 0.7, ease: 'power3' });
      pin.addEventListener('pointermove', function (e) {
        if (window.innerWidth < 900) return;
        var r = pin.getBoundingClientRect();
        ry(((e.clientX - r.left) / r.width - 0.5) * 5); rx(-((e.clientY - r.top) / r.height - 0.5) * 4);
      });
      pin.addEventListener('pointerleave', function () { rx(0); ry(0); });
    }
  }

  /* =================== THEMES: the compact strip =================== */
  // scrolling past re-skins the cockpit through the five looks; a tap on a look takes over from the scroll
  function buildThemesScroll() {
    var sec = $('#themes'); if (!sec || !themes) return;
    others.push(ScrollTrigger.create({
      trigger: sec, start: 'top 70%', end: 'bottom 30%',
      onUpdate: function (self) { if (!themes.manual()) themes.mark(Math.min(4, Math.floor(self.progress * 5))); }
    }));
  }

  /* =================== DEPARTMENTS =================== */
  function layoutDepts() {
    var pin = $('.dp-pin'), dps = $$('.dp'), cards = $$('.dp-card'), idxEl = $('#dpIndex');
    // the visible screen, not the pin's own box (a pinned scene keeps its old height when a phone toolbar slides in)
    var W = pin.clientWidth, H = Math.min(pin.clientHeight, window.innerHeight), wide = W >= 900;
    $('#departments').classList.toggle('dp-short', H < 560);   // a phone on its side: a compact card
    var pad = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--pad')) || 20;
    var aL = wide ? pad + 220 : pad, aR = W - pad, aW = aR - aL;
    // measure with everything laid out, then put each department back the way the timeline had it
    var was = dps.map(function (d) { return [d.style.opacity, d.style.visibility]; });
    gsap.set(dps, { autoAlpha: 1 });
    // the cards: one width, one height (the tallest), one place
    var cw = wide ? Math.min(760, aW) : aW;
    cards.forEach(function (c) { c.style.left = (aL + (aW - cw) / 2) + 'px'; c.style.right = 'auto'; c.style.width = cw + 'px'; c.style.minHeight = ''; c.style.top = '0px'; });
    var ch = 0; cards.forEach(function (c) { ch = Math.max(ch, c.offsetHeight); });
    var heading = wide ? $('.dp-head', pin) : idxEl;
    var belowHeading = heading.getBoundingClientRect().bottom - pin.getBoundingClientRect().top + 16;
    var cTop = Math.max(belowHeading, belowHeading + (H - belowHeading - ch) * .42);
    cards.forEach(function (card) {
      // phones: each card is as tall as its words, so a short department is not a tall empty box (2026-11-26)
      card.style.minHeight = wide ? ch + 'px' : '';
      card.style.top = cTop + 'px';
    });
    dps.forEach(function (d, i) { d.style.opacity = was[i][0]; d.style.visibility = was[i][1]; });
  }

  function buildDepts() {
    var sec = $('#departments'), dps = $$('.dp', sec), idx = $$('#dpIndex li');
    layoutDepts();
    gsap.set(dps, { autoAlpha: 0 });
    var tl = gsap.timeline({ defaults: { ease: 'none' } }), t = 0;
    dps.forEach(function (d, i) {
      var card = $('.dp-card', d);
      if (i === 0) {
        // the first department is already in place when the section arrives (the menu link lands on it, not on an empty scene)
        gsap.set(d, { autoAlpha: 1 }); gsap.set(card, { y: 0, autoAlpha: 1 });
        t += 0.8; tl.fromTo(d, { autoAlpha: 1 }, { autoAlpha: 0, duration: 0.2 }, t); t += 0.1;
        return;
      }
      tl.fromTo(d, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.15 }, t);
      tl.fromTo(card, { y: 40, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.4, ease: 'power2.out' }, t + 0.2);
      t += 1.0;
      if (i < dps.length - 1) { tl.fromTo(d, { autoAlpha: 1 }, { autoAlpha: 0, duration: 0.2 }, t); t += 0.1; }
    });
    tl.to({}, { duration: 0.3 }, t);
    var st = ScrollTrigger.create({
      id: 'departments', trigger: '.dp-pin', start: 'top top', end: '+=' + Math.round(dps.length * window.innerHeight * 0.56), pin: '.dp-pin', scrub: SCRUB, animation: tl
    });
    function mark() { var i = Math.min(dps.length - 1, Math.floor((tl.time() + 0.2) / 1.1)); idx.forEach(function (li, j) { li.classList.toggle('on', j === i); }); }
    tl.eventCallback('onUpdate', mark); mark();
    others.push(st);
  }

  /* =================== SMALL SCENES =================== */
  function buildSmall() {
    var spans = $$('#film span');
    others.push(ScrollTrigger.create({
      trigger: '#film', start: 'top 85%', end: 'bottom 40%', scrub: true,
      onUpdate: function (self) { spans.forEach(function (s, i) { var v = Math.max(0, Math.min(1, self.progress * spans.length * 1.2 - i)); s.style.setProperty('--h', (v * 100) + '%'); }); }
    }));
    var builtTw = gsap.fromTo('#built', { clipPath: 'inset(0% 100% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', ease: 'power2.inOut', scrollTrigger: { trigger: '#built', start: 'top 92%', end: 'top 40%', scrub: true } });
    others.push(builtTw.scrollTrigger);
    // studied practice (2026-11-25): the four figures roll up like HOME's as they come on screen, both ways.
    // The real numbers are written in the page; this only counts up to them.
    $$('.std-nums dd[data-to]').forEach(function (d) {
      var to = +d.getAttribute('data-to');
      var paint = function (self) { d.textContent = self.progress >= 0.999 ? String(to) : String(Math.round(to * self.progress)); };
      others.push(ScrollTrigger.create({
        trigger: '.std-nums', start: 'top 90%', end: 'top 60%', scrub: true,
        onUpdate: paint, onRefresh: paint,
        onLeave: function () { d.textContent = String(to); }
      }));
    });
    var fw = gsap.fromTo('.foot-word', { yPercent: 40 }, { yPercent: 0, ease: 'none', scrollTrigger: { trigger: '.foot', start: 'top bottom', end: 'bottom bottom', scrub: true } });
    others.push(fw.scrollTrigger);
  }

  /* =================== helpers used in every mode =================== */
  function buildTicks() {
    var g = $('#ringTicks'); if (!g || g.childNodes.length) return;
    var ns = 'http://www.w3.org/2000/svg', robots = [3.75, 7.25, 8, 9.5];
    for (var i = 0; i < 96; i++) {
      var h = i / 4, a = h / 24 * Math.PI * 2 - Math.PI / 2, maj = i % 24 === 0, r1 = 166, r2 = maj ? 178 : (i % 4 === 0 ? 174 : 170);
      var l = document.createElementNS(ns, 'line');
      l.setAttribute('x1', 200 + Math.cos(a) * r1); l.setAttribute('y1', 200 + Math.sin(a) * r1);
      l.setAttribute('x2', 200 + Math.cos(a) * r2); l.setAttribute('y2', 200 + Math.sin(a) * r2);
      if (maj) l.setAttribute('class', 'maj');
      g.appendChild(l);
    }
    robots.forEach(function (h) {
      var a = h / 24 * Math.PI * 2 - Math.PI / 2, l = document.createElementNS(ns, 'line');
      l.setAttribute('x1', 200 + Math.cos(a) * 158); l.setAttribute('y1', 200 + Math.sin(a) * 158);
      l.setAttribute('x2', 200 + Math.cos(a) * 168); l.setAttribute('y2', 200 + Math.sin(a) * 168);
      l.setAttribute('class', 'rb'); g.appendChild(l);
    });
  }
  function setupThemes() {
    var sec = $('#themes'); if (!sec) return null;
    var imgs = $$('.th-shot', sec), sws = $$('.sw', sec), nm = $('.th-name', sec), cur = -1, manual = false;
    function mark(i) {
      if (i === cur) return; cur = i;
      imgs.forEach(function (im, j) { im.classList.toggle('on', j <= i); });
      sws.forEach(function (w, j) { w.classList.toggle('on', j === i); w.querySelector('button').setAttribute('aria-pressed', j === i ? 'true' : 'false'); });
      nm.textContent = sws[i].querySelector('b').textContent;
    }
    sws.forEach(function (w, i) { w.querySelector('button').addEventListener('click', function () { manual = true; mark(i); }); });
    mark(0);
    return { mark: mark, manual: function () { return manual; } };
  }
  // phones: Book a build and See pricing in thumb reach once the story is over. It steps aside inside pricing and at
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
  function setupTabs() {
    var tabs = $$('.ide-tabs [role=tab]');
    function sel(i) {
      tabs.forEach(function (t, j) {
        var on = i === j; t.setAttribute('aria-selected', on ? 'true' : 'false'); t.tabIndex = on ? 0 : -1;
        var p = document.getElementById(t.getAttribute('aria-controls')); if (on) p.removeAttribute('hidden'); else p.setAttribute('hidden', '');
      });
    }
    tabs.forEach(function (t, i) {
      t.addEventListener('click', function () { sel(i); });
      t.addEventListener('keydown', function (e) {
        var k = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (k) { var n = (i + k + tabs.length) % tabs.length; sel(n); tabs[n].focus(); e.preventDefault(); }
      });
    });
    if (tabs.length) sel(0);
  }
  function renderSignals() {
    var ol = $('#bvSignals'); if (!ol || !window.KV_BRAIN) return;
    ol.innerHTML = KV_BRAIN.signals.map(function (s) { return '<li><i>' + s[0] + '</i><span>' + s[1] + '</span></li>'; }).join('');
  }
  function showNode(n, i) {
    var f = $('#bvFile'), t = $('#bvText');
    if (!f) return;
    f.textContent = (n.k === 'robot' ? 'robot · ' : n.k === 'gate' ? 'hook · ' : '') + (n.k === 'lane' ? n.id : n.k === 'file' ? n.id : n.l);
    t.textContent = n.c;
    var li = $$('#bvSignals li'); li.forEach(function (x, j) { x.classList.toggle('on', j === i % li.length); });
  }
  function stillFrames() {
    if (brain) { brain.resize(); brain.draw(performance.now()); showNode(KV_BRAIN.nodes[0], 0); }
    if (mini) { mini.resize(); mini.draw(performance.now()); }
    if (liftMini) { liftMini.resize(); liftMini.draw(performance.now()); }
  }
})();
