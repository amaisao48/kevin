/* The pick: all the page's motion. The page scrolls natively everywhere and nothing is pinned.
   1. the header takes the visitor's color over their screens and goes dark over the night; its own start button waits
      until the opening has scrolled away
   2. the sample screen's six lines light up when it comes into view, and again when someone opens it from the button
   3. KEVIN: the I widens into the night as the word comes up the screen
   4. the next quote lifts onto the file the first one left behind, once */
(function () {
  'use strict';
  var html = document.documentElement, $ = function (s) { return document.querySelector(s); };
  var all = function (s) { return [].slice.call(document.querySelectorAll(s)); };
  var MOVES = html.classList.contains('js');
  var nav = $('#nav'), mine = $('#mine'), win = $('#win'), bar = $('#abar'), price = $('#pricing'), fin = $('#final');
  var kn = $('#kn'), night = $('#knNight'), sky = $('#knSky'), word = $('.kn-night .kn-word'), letters = [all('.kn-ink path'), all('.kn-night .kn-word path')];
  var theme = $('meta[name=theme-color]'), geo = null, raf = 0, navMode = '', themeNow = '';
  bar.hidden = false;
  if (MOVES) html.classList.add('moves');

  /* the night: quiet stars, the same sky every time, and none behind words, where one reads as a stray dot */
  function paintSky(W, H) {
    var d = Math.min(2, devicePixelRatio || 1), g = sky.getContext('2d'), s = 20261126, i, n = Math.round(W * H / (W < 900 ? 2400 : 3600)), o = night.getBoundingClientRect();
    var keep = all('.kn-night .kn-word,.kn-night .kn-line span,.hs .fh,.hs-say,.pile,.hs-end').map(function (e) { return e.getBoundingClientRect(); });
    function r() { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }
    sky.width = W * d; sky.height = H * d; g.setTransform(d, 0, 0, d, 0, 0);
    for (i = 0; i < n; i++) {
      var x = r() * W, y = r() * H, big = r() < .06, z = r(), warm = r() < .12;
      if (keep.some(function (k) { return x > k.left - o.left - 8 && x < k.right - o.left + 8 && y > k.top - o.top - 8 && y < k.bottom - o.top + 8; })) continue;
      g.globalAlpha = big ? .8 : .16 + z * .5; g.fillStyle = warm ? '#ffb196' : '#d9dce4';
      g.beginPath(); g.arc(x, y, big ? 1.2 : .4 + z * .55, 0, 6.2832); g.fill();
    }
    g.globalAlpha = 1;
  }
  function measure() {
    var p = night.getBoundingClientRect(), w = word.getBoundingClientRect();
    if (!geo || geo.w !== p.width || Math.abs(geo.h - p.height) > 1) paintSky(Math.round(p.width), Math.round(p.height));
    // the I: its box inside the night, cut a hair small so it hides behind the red letter until it starts to open
    var u = w.width / 4040, l = w.left - p.left, t = w.top - p.top;
    geo = { w: p.width, h: p.height, l: l + 2790 * u, r: l + 3029 * u, t: t + 4, b: t + w.height - 4, y: t + w.height / 2 };
  }
  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function tick() {
    raf = 0;
    var vh = innerHeight, navH = nav.offsetHeight, k = kn.getBoundingClientRect(), m = mine.getBoundingClientRect(), mode = '';
    if (MOVES && geo) {
      // the letters settle into their line as the word comes up, one after the other, on both papers alike
      var c = k.top + geo.y, come = clamp((vh * 1.12 - c) / (vh * .3)), p = clamp((vh * .92 - c) / (vh * (innerWidth < 900 ? .34 : .44)));
      letters.forEach(function (set) { set.forEach(function (l, i) { var q = clamp((come - i * .12) / .5); l.setAttribute('transform', 'translate(0 ' + (Math.pow(1 - q, 2) * 500).toFixed(1) + ')'); }); });
      var a = p * p * (3 - 2 * p), up = 1 - clamp(p / .55), dn = Math.pow(p, 1.4);
      night.style.clipPath = p >= 1 ? 'none' : !p ? 'inset(100% 0 0 0)' : 'inset(' + [geo.t * up * up, (geo.w - geo.r) * (1 - a), geo.h - Math.min(geo.h, geo.b + dn * vh * .7), geo.l * (1 - a)].map(function (v) { return v.toFixed(1) + 'px'; }).join(' ') + ')';
    }
    if (html.classList.contains('named') && m.bottom > navH) mode = 'nav-mine';
    else if (k.top <= navH * .5 && k.bottom > navH * .5) mode = 'nav-night';
    if (mode !== navMode) { navMode = mode; nav.className = ('nav ' + mode).trim(); }
    html.classList.toggle('at-open', m.top > -vh * .4);
    var th = mode === 'nav-mine' ? getComputedStyle(html).getPropertyValue('--b').trim() : mode === 'nav-night' ? '#08090c' : '#FFFFFF';
    if (th !== themeNow) { themeNow = th; theme.setAttribute('content', th); }
    // phones: the two buttons in thumb reach once the sample is passed, never over the night, pricing or the final form
    var pr = price.getBoundingClientRect(), on = innerWidth < 900 && m.bottom < vh * .5 && !(k.top < vh - 60 && k.bottom > 60) && !(pr.top < vh - 60 && pr.bottom > 60) && fin.getBoundingClientRect().top > vh - 40;
    if (on !== bar.classList.contains('on')) { bar.classList.toggle('on', on); html.classList.toggle('abar-on', on); }
  }
  function ask() { if (!raf) raf = requestAnimationFrame(tick); }
  addEventListener('scroll', ask, { passive: true });
  addEventListener('resize', function () { measure(); ask(); });
  document.addEventListener('kv:name', function () { measure(); ask(); });
  document.addEventListener('change', ask); document.addEventListener('input', ask);
  measure(); tick();
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(function () { measure(); tick(); });

  if (MOVES && 'IntersectionObserver' in window) {
    html.classList.add('steps');
    var once = function (el, margin, go) { var io = new IntersectionObserver(function (e) { if (e.some(function (x) { return x.isIntersecting; })) { go(); io.disconnect(); } }, { rootMargin: margin }); io.observe(el); };
    once($('.lanes'), '0px 0px -8% 0px', function () { win.classList.add('play'); });
    var next = $('#pile2'); next.classList.add('wait');
    once(next.querySelector('.bf.new'), '0px 0px -14% 0px', function () { next.classList.remove('wait'); });
  }
})();
