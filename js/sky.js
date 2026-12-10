/* The reset chat and the KEVIN bitmap are the two faces of one set of pieces.
   Geometry and textures are built once per layout. Scrubbing only moves them. */
(function () {
  'use strict';
  var cv = document.getElementById('sky');
  if (!cv || !cv.getContext || !document.documentElement.classList.contains('js')) return;
  var ctx = cv.getContext('2d');
  // Limit the moving canvas on touch displays to keep swipes responsive.
  var touchDisplay = window.matchMedia('(pointer: coarse)').matches;
  var DPR = Math.min(touchDisplay ? 1.25 : 2, window.devicePixelRatio || 1);
  var inkColor = '#e02e0d';
  var BURST = /[?&]kv=burst/.test(location.search);
  var st = { panelReady: 0, shatter: 0, gather: 0, release: 0, stars: 0, word: 1, hush: 0 };
  var W, H, panel, box, word, shadow, atlas, pieces = [], stars = [], generation = 0;
  var chips, mobile, textureScale, nativeMark;
  var nativeHidden = false, painted = false, frameRequest = 0, last = [];
  var movingChips = false, canvasVisible = false, panelDirty = false;
  var scrollY = window.scrollY || 0;
  var tau = Math.PI * 2;

  function canvas(w, h) {
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }
  function clamp(v) { return Math.max(0, Math.min(1, v)); }
  function mix(a, b, t) { return a + (b - a) * t; }
  function smooth(t) { t = clamp(t); return t * t * (3 - 2 * t); }
  function random(seed) {
    return function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  }

  // Use the browser's layout and text renderer for the meter, prompt, input
  // and border. No external fonts/images occur in this panel.
  function panelImage(root) {
    var clone = root.cloneNode(true);
    var src = [root].concat(Array.from(root.querySelectorAll('*')));
    var dst = [clone].concat(Array.from(clone.querySelectorAll('*')));
    var props = ('box-sizing display position top right bottom left margin padding border-top border-right border-bottom border-left border-radius ' +
      'width height flex-direction align-items justify-content gap place-items overflow box-shadow ' +
      'color background-color font-family font-size font-weight font-style font-variant-numeric ' +
      'line-height letter-spacing text-align transform transform-origin').split(' ');
    src.forEach(function (el, i) {
      var css = getComputedStyle(el), style = dst[i].style;
      props.forEach(function (key) { style.setProperty(key, css.getPropertyValue(key)); });
      dst[i].removeAttribute('id');
    });
    Object.assign(clone.style, { position: 'absolute', inset: 'auto', left: '0', top: '0', boxShadow: 'none',
      width: box.w + 'px', height: box.h + 'px', transform: 'none', opacity: '1', visibility: 'visible' });
    var sw = box.w, sh = box.h;
    var markup = new XMLSerializer().serializeToString(clone);
    var pw = Math.ceil(sw * textureScale), ph = Math.ceil(sh * textureScale), image = new Image();
    // Scale inside the HTML layer. WebKit can paint foreignObject at CSS size
    // even when the surrounding SVG viewBox scales it to a high-density texture.
    image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="' + pw + '" height="' + ph +
      '"><foreignObject width="100%" height="100%"><div xmlns="http://www.w3.org/1999/xhtml" style="position:relative;' +
      'width:' + sw + 'px;height:' + sh + 'px;zoom:' + textureScale + '">' +
      markup + '</div></foreignObject></svg>');
    return image;
  }

  // Displace a shared mesh over the panel face.
  // Adjacent pieces share the same pixel boundary. A scanline owns its pixels
  // exclusively, so a resting joint cannot leave an antialiased hairline.
  function cutPanel(image, ticket, done) {
    var cols = mobile || W < 760 ? 6 : 8, rows = mobile ? 5 : 6, rand = random(1717), nodes = [];
    var width = image.naturalWidth, height = image.naturalHeight;
    var rx = width / box.w, ry = height / box.h;
    var source = canvas(width, height);
    source.getContext('2d').drawImage(image, 0, 0);
    for (var j = 0; j <= rows; j++) {
      var row = [];
      for (var i = 0; i <= cols; i++) {
        var x = (i + (rand() - .5) * .68) / cols * box.w;
        var y = (j + (rand() - .5) * .68) / rows * box.h;
        row.push({ x: i === 0 ? 0 : i === cols ? width : x * rx,
          y: j === 0 ? 0 : j === rows ? height : y * ry });
      }
      nodes.push(row);
    }
    var result = [], atlasWidth = 0, atlasHeight = 0, shelf = 0, cursor = 0;
    for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) {
      var corners = [nodes[r][c], nodes[r][c + 1], nodes[r + 1][c + 1], nodes[r + 1][c]];
      var left = Math.floor(Math.min.apply(null, corners.map(function (p) { return p.x; })));
      var top = Math.floor(Math.min.apply(null, corners.map(function (p) { return p.y; })));
      var right = Math.ceil(Math.max.apply(null, corners.map(function (p) { return p.x; })));
      var bottom = Math.ceil(Math.max.apply(null, corners.map(function (p) { return p.y; })));
      if (c === 0) { atlasHeight += shelf; cursor = 1; shelf = 0; }
      var tw = right - left, th = bottom - top;
      var u = (c + .5) / cols, v = (r + .5) / rows;
      var cx = box.x + u * box.w, cy = box.y + v * box.h;
      result.push({ corners: corners, left: left, top: top, ax: cursor, ay: atlasHeight + 1, tw: tw, th: th,
        x: cx, y: cy, dx: box.x + left / rx - cx, dy: box.y + top / ry - cy, w: tw / rx, h: th / ry,
        shade: .24 + rand() * .17,
        cloudX: W * (.06 + .88 * u + (rand() - .5) * .20),
        cloudY: H * (.10 + .80 * v + (rand() - .5) * .19),
        lift: (.62 * (1 - v) + .38 * (1 - u)) * .26 + rand() * .055,
        spin: (rand() - .5) * 2.6, bow: (rand() - .5) * H * .23,
        curlX: (rand() - .5) * Math.min(W, 960) * .17, curlY: -(rand() * .065 + .015) * H,
        drift: rand(), lean: .35 + rand() * .55 });
      cursor += tw + 2; shelf = Math.max(shelf, th + 2); atlasWidth = Math.max(atlasWidth, cursor);
    }
    function spans(p, emit) {
      for (var y = p.top; y < p.top + p.th; y++) {
        var sample = y + .5, lo = p.left + p.tw, hi = p.left;
        for (var e = 0; e < 4; e++) {
          var a = p.corners[e], b = p.corners[(e + 1) % 4];
          if ((a.y > sample) === (b.y > sample)) continue;
          var cross = Math.ceil(a.x + (b.x - a.x) * (sample - a.y) / (b.y - a.y) - .5);
          lo = Math.min(lo, cross); hi = Math.max(hi, cross);
        }
        if (hi > lo) emit(lo - p.left, y - p.top, hi - lo);
      }
    }
    if (mobile) {
      // Build a few small native-density surfaces per turn. A cold load never
      // compiles thousands of clip edges or uploads a two-face atlas on touch.
      var next = 0, fragment = document.createDocumentFragment();
      function prepare() {
        if (ticket !== generation) return;
        var end = Math.min(next + 5, result.length);
        for (; next < end; next++) {
          var p = result[next], tile = canvas(p.tw, p.th), g = tile.getContext('2d');
          var mask = g.createImageData(p.tw, p.th), rgba = new Uint32Array(mask.data.buffer);
          spans(p, function (x, y, w) { rgba.fill(0xffffffff, y * p.tw + x, y * p.tw + x + w); });
          g.putImageData(mask, 0, 0);
          g.globalCompositeOperation = 'source-in';
          g.drawImage(source, p.left, p.top, p.tw, p.th, 0, 0, p.tw, p.th);
          tile.style.cssText = 'position:absolute;left:0;top:0;transform-origin:0 0;will-change:transform';
          tile.style.width = p.w + 'px'; tile.style.height = p.h + 'px';
          p.tile = tile; fragment.appendChild(tile);
          // At gathering time each chip is already less than 14% of its initial
          // size. Cache that face separately; the title targets retain every pixel.
          p.preview = canvas(Math.ceil(p.w * .20 * DPR), Math.ceil(p.h * .20 * DPR));
          var preview = p.preview.getContext('2d');
          preview.drawImage(tile, 0, 0, p.preview.width, p.preview.height);
          preview.globalCompositeOperation = 'source-atop';
          preview.fillStyle = 'rgba(0,0,0,' + p.shade + ')';
          preview.fillRect(0, 0, p.preview.width, p.preview.height);
        }
        // Yield to input between batches without waiting for six display frames
        // on a browser that is throttling animation callbacks during startup.
        if (next < result.length) setTimeout(prepare, 0);
        else { chips.replaceChildren(fragment); done(result); }
      }
      setTimeout(prepare, 0);
      return;
    }
    atlasHeight += shelf;
    atlas = canvas(atlasWidth, atlasHeight * 2);
    var g = atlas.getContext('2d');
    result.forEach(function (p) {
      var bounds = new Path2D();
      spans(p, function (x, y, w) { bounds.rect(x, y, w, 1); });
      // Pack both lighting states into one texture, with transparent gutters.
      p.litY = p.ay + atlasHeight;
      [p.ay, p.litY].forEach(function (ay) {
        g.save(); g.translate(p.ax, ay); g.clip(bounds);
        g.drawImage(source, p.left, p.top, p.tw, p.th, 0, 0, p.tw, p.th);
        if (ay === p.litY) {
          var shade = g.createLinearGradient(0, 0, p.tw, p.th);
          shade.addColorStop(0, 'rgba(82,77,73,.10)');
          shade.addColorStop(1, 'rgba(82,77,73,' + p.shade + ')');
          g.globalCompositeOperation = 'source-atop';
          g.fillStyle = shade; g.fillRect(0, 0, p.tw, p.th);
        }
        g.restore();
      });
    });
    done(result);
  }

  function setChat(root, rect, width, height) {
    W = width; H = height; panel = root.parentNode; box = rect;
    mobile = matchMedia('(pointer:coarse)').matches && Math.min(W, H) < 760;
    textureScale = mobile ? Math.min(3, window.devicePixelRatio || 1) : DPR;
    if (chips) { chips.remove(); chips = null; }
    if (mobile) {
      chips = document.createElement('div');
      chips.setAttribute('aria-hidden', 'true');
      chips.style.cssText = 'position:fixed;inset:0;z-index:-1;pointer-events:none;overflow:hidden;contain:strict;visibility:hidden';
      cv.after(chips);
    }
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
    nativeHidden = false; panel.style.display = ''; pieces = []; last = []; painted = false;
    // Only the surface breaks. Let the original CSS contact shadow die away
    // as it lifts, without keeping any copy of the panel beneath the pieces.
    if (!shadow) {
      shadow = document.createElement('div');
      shadow.setAttribute('aria-hidden', 'true');
      panel.before(shadow);
    }
    var style = getComputedStyle(root);
    Object.assign(shadow.style, { position: 'absolute', pointerEvents: 'none', opacity: '0', left: box.x + 'px',
      top: box.y + 'px', width: box.w + 'px', height: box.h + 'px', borderRadius: style.borderRadius, boxShadow: style.boxShadow });
    buildStars();
    var ticket = ++generation, image = panelImage(root);
    image.onload = function () {
      if (ticket !== generation) return;
      cutPanel(image, ticket, function (ready) {
        pieces = ready;
        assignTargets();
        last = []; render();
      });
    };
    image.onerror = function () {
      if (ticket === generation) { last = []; render(); }
    };
  }

  function setLetters(kv) {
    var R = Math.min(3, window.devicePixelRatio || 1);
    var off = canvas(Math.ceil(Math.ceil(kv.len + 40) * R), Math.ceil(Math.ceil(kv.fs * 1.2) * R));
    var g = off.getContext('2d');
    g.scale(R, R); g.fillStyle = inkColor;
    g.font = '900 expanded ' + kv.fs + 'px Archivo';
    if (g.font.indexOf('expanded') < 0) g.font = '900 ' + kv.fs + 'px Archivo';
    try { g.fontStretch = 'expanded'; } catch (e) {}
    g.textBaseline = 'alphabetic';
    g.translate(20, kv.fs); g.scale(kv.len / g.measureText('KEVIN').width, 1);
    g.fillText('KEVIN', 0, 0);
    var grid = Math.min(2, R);  // Preserve the approved title origin independently of the moving canvas density.
    word = { img: off, x: Math.round((kv.x - 20) * grid) / grid, y: Math.round((kv.y - kv.fs) * grid) / grid,
      w: off.width / R, h: off.height / R, resolution: R };
    if (nativeMark) { nativeMark.remove(); nativeMark = null; }
    if (touchDisplay && R > DPR) {
      // Display the actual glyph bitmap during the settled hold. Stars can
      // twinkle underneath without resampling the title through the motion canvas.
      nativeMark = off;
      off.setAttribute('aria-hidden', 'true');
      Object.assign(off.style, { position: 'fixed', zIndex: '-1', pointerEvents: 'none', opacity: '0',
        left: word.x + 'px', top: word.y + 'px', width: word.w + 'px', height: word.h + 'px' });
      (chips || cv).after(off);
    }
    assignTargets();
  }

  // Locate occupied blocks once at layout time. Recursively split the ink into
  // adjoining full-resolution crops, retaining every antialiased glyph pixel.
  function assignTargets() {
    if (!word || !pieces.length) return;
    var img = word.img, R = word.resolution, step = Math.ceil(4 * R);
    var cols = Math.ceil(img.width / step), rows = Math.ceil(img.height / step);
    var occupied = new Uint8Array(cols * rows), birthPoints = [];
    // The phone only needs a density map to choose cuts. Read one alpha value
    // per block; the leaf rectangles still partition the full original bitmap.
    var probe = img, stride = step;
    if (mobile) {
      probe = canvas(cols, rows);
      probe.getContext('2d', { willReadFrequently: true }).drawImage(img, 0, 0, img.width / step, img.height / step);
      stride = 1;
    }
    var pixels = probe.getContext('2d').getImageData(0, 0, probe.width, probe.height).data;
    for (var y = 0; y < probe.height; y++) {
      var row = Math.floor(y / stride) * cols;
      for (var x = 0; x < probe.width; x++) {
        if (!pixels[(y * probe.width + x) * 4 + 3]) continue;
        var block = row + Math.floor(x / stride);
        if (BURST && !occupied[block]) birthPoints.push({ x: word.x + x * step / (R * stride), y: word.y + y * step / (R * stride) });
        occupied[block] = 1;
      }
    }
    var targets = [];
    function divide(l, t, r, b, n) {
      var x0 = r, x1 = l, y0 = b, y1 = t;
      for (var y = t; y < b; y++) for (var x = l; x < r; x++) if (occupied[y * cols + x]) {
        x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1);
        y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1);
      }
      if (!mobile) { l = x0; t = y0; r = x1; b = y1; }
      if (n > 1 && Math.max(x1 - x0, y1 - y0) > 1) {
        var half = Math.floor(n / 2);
        if (x1 - x0 >= y1 - y0) {
          var mx = Math.floor((x0 + x1) / 2);
          divide(l, t, mx, b, half); divide(mx, t, r, b, n - half);
        } else {
          var my = Math.floor((y0 + y1) / 2);
          divide(l, t, r, my, half); divide(l, my, r, b, n - half);
        }
      } else {
        var left = l * step, top = t * step;
        var w = Math.min(img.width, r * step) - left, h = Math.min(img.height, b * step) - top;
        targets.push({ left: left, top: top, w: w, h: h, x: word.x + (left + w / 2) / R, y: word.y + (top + h / 2) / R });
      }
    }
    divide(0, 0, cols, rows, pieces.length);
    // Nearby destinations keep the flight legible without crossing the whole word.
    pieces.slice().sort(function (a, b) { return a.cloudX - b.cloudX; }).forEach(function (p) {
      var closest = 0, best = Infinity;
      targets.forEach(function (v, i) {
        var d = Math.hypot(p.cloudX - v.x, (p.cloudY - v.y) * .55);
        if (d < best) { closest = i; best = d; }
      });
      p.target = targets.splice(closest, 1)[0];
      if (p.target) p.delay = .025 + .37 * (p.target.x - word.x) / word.w + .035 * p.drift;
    });
    if (birthPoints.length) {
      var rand = random(5903);
      stars.forEach(function (s) {
        var birth = birthPoints[Math.floor(rand() * birthPoints.length)];
        s.birthX = birth.x; s.birthY = birth.y;
      });
    }
  }

  function buildStars() {
    var rand = random(6143), mobile = W < 760;
    var n = Math.round(W * H / (mobile ? 4200 : 6800));
    stars = [];
    for (var i = 0; i < n; i++) {
      var big = rand() < .07, z = rand();
      stars.push({ x: rand() * W, y: rand() * H, radius: big ? .95 : .38 + z * .5,
        alpha: big ? .8 : (mobile ? .22 : .12) + z * (mobile ? .5 : .42),
        depth: .2 + .8 * rand(), phase: tau * rand(), speed: .25 + .65 * rand() });
    }
  }
  function drawStars(now) {
    var t = now / 1000, opacity = st.stars * smooth(st.gather);
    var launch = BURST ? smooth(st.release) : 1;
    if (!launch) return;
    ctx.fillStyle = inkColor;
    stars.forEach(function (s) {
      var x = s.x + Math.sin(t * .05 * s.speed + s.phase) * 6 * s.depth;
      var y = ((s.y - scrollY * .025 * s.depth) % H + H) % H;
      if (launch < 1 && s.birthX !== undefined) {
        x = mix(s.birthX, x, launch); y = mix(s.birthY, y, launch);
      }
      ctx.globalAlpha = launch * opacity * s.alpha * (.72 + .28 * Math.sin(t * s.speed * 1.3 + s.phase));
      ctx.beginPath(); ctx.arc(x, y, s.radius, 0, tau); ctx.fill();
    });
  }

  function drawPiece(p) {
    var depart = smooth((st.shatter - p.lift) / (1 - p.lift));
    var land = smooth((st.gather - p.delay) / .57);
    var crop = p.target, burst = BURST ? smooth(st.release) : 0;
    if (!crop) return;
    var x = mix(p.x, p.cloudX, depart), y = mix(p.y, p.cloudY, depart);
    var turn = Math.sin(Math.PI * depart);
    x += p.curlX * turn; y += p.curlY * turn;
    x = mix(x, crop.x, land); y = mix(y, crop.y, land) + Math.sin(Math.PI * land) * p.bow;
    var angle = p.spin * depart * (1 - land), scale = 1 - .86 * depart;
    var squash = 1 - .60 * p.lean * depart;
    var dye = smooth((land - .08) / .72);
    var opacity = (1 - .72 * st.hush * depart) * (1 - burst);
    if (burst) {
      x = mix(x, p.cloudX, burst); y = mix(y, p.cloudY, burst);
      angle += p.spin * burst;
    }
    if (p.tile && st.gather === 0) {
      var cos = Math.cos(angle), sin = Math.sin(angle);
      var a = cos * scale * squash, b = sin * scale * squash, c = -sin * scale, d = cos * scale;
      var style = p.tile.style;
      var matrix = 'matrix(' + [a, b, c, d, x + a * p.dx + c * p.dy, y + b * p.dx + d * p.dy].join(',') + ')';
      if (p.matrix !== matrix) { style.transform = matrix; p.matrix = matrix; }
      var light = 1 - p.shade * smooth(depart / .33);
      if (p.light !== light) { style.filter = 'brightness(' + light + ')'; p.light = light; }
      if (p.opacity !== opacity) { style.opacity = opacity; p.opacity = opacity; }
      return;
    }
    ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
    if (dye < 1) {
      var sx = scale * squash * (1 - land * .55), sy = scale * (1 - land * .55);
      var shade = smooth(depart / .33), alpha = opacity * (1 - dye);
      var dx = p.dx * sx, dy = p.dy * sy, w = p.w * sx, h = p.h * sy;
      ctx.globalAlpha = alpha;
      if (p.preview) ctx.drawImage(p.preview, dx, dy, w, h);
      else ctx.drawImage(atlas, p.ax, shade === 1 ? p.litY : p.ay, p.tw, p.th, dx, dy, w, h);
      if (!p.preview && shade > 0 && shade < 1) {
        ctx.globalAlpha = alpha * shade; ctx.drawImage(atlas, p.ax, p.litY, p.tw, p.th, dx, dy, w, h);
      }
    }
    if (dye > 0) {
      var magnification = mix(.13, 1, land) * (1 - burst * .9) / word.resolution;
      var dw = crop.w * magnification, dh = crop.h * magnification;
      ctx.globalAlpha = opacity * dye;
      ctx.drawImage(word.img, crop.left, crop.top, crop.w, crop.h, -dw / 2, -dh / 2, dw, dh);
    }
    ctx.restore();
  }

  function paint(now) {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H); ctx.globalAlpha = 1;
    if (st.stars > 0) drawStars(now);
    if (st.shatter > 0 && st.gather < 1 && !(mobile && st.gather === 0)) pieces.forEach(drawPiece);
    if (BURST && st.gather >= 1 && st.release > 0 && st.release < 1) pieces.forEach(drawPiece);
    if (word && (!nativeMark || st.gather < 1) && (st.gather >= 1 || !pieces.length) && st.word > 0 && (!BURST || st.release === 0)) {
      ctx.globalAlpha = st.word * smooth(st.gather); ctx.drawImage(word.img, word.x, word.y, word.w, word.h);
    }
    ctx.globalAlpha = 1;
  }
  function syncPanel() {
    // Transfer exactly once during the settled reset panel, before movement.
    // The same prepainted surfaces then move forward and backward with the finger.
    var owns = movingChips || (st.shatter > 0 && (pieces.length > 0 || st.shatter >= 1));
    if (chips) {
      var visibility = movingChips ? 'visible' : 'hidden';
      if (chips.style.visibility !== visibility) chips.style.visibility = visibility;
      if (movingChips) pieces.forEach(drawPiece);
    }
    if (nativeHidden !== owns) { panel.style.display = owns ? 'none' : ''; nativeHidden = owns; }
    if (nativeMark) {
      var markOpacity = st.gather >= 1 && (!BURST || st.release === 0) ? String(st.word) : '0';
      if (nativeMark.style.opacity !== markOpacity) nativeMark.style.opacity = markOpacity;
    }
    var contact = owns && st.shatter < .30 ? String(1 - smooth(st.shatter / .30)) : '0';
    if (shadow.style.opacity !== contact) shadow.style.opacity = contact;
    // Direct seeks and browsers that cannot decode the snapshot still get both endpoints.
    var fallback = !pieces.length && st.shatter > 0 ? 'opacity(' + (1 - st.shatter) + ')' : '';
    if (panel.style.filter !== fallback) panel.style.filter = fallback;
    panelDirty = false;
  }
  function queueFrame() {
    if (!frameRequest && !document.hidden) frameRequest = requestAnimationFrame(frame);
  }
  // Scroll and twinkle share one paint, using the latest state. A final clear
  // and its switch back to the panel land together when reversing.
  function frame(now) {
    frameRequest = 0;
    if (document.hidden) return;
    if (panelDirty) syncPanel();
    if (canvasVisible || painted) paint(now);
    painted = canvasVisible;
    if (st.stars > 0) queueFrame();
  }
  function render() {
    if (!panel) return;
    var changed = [st.shatter, st.gather, st.release, st.word, st.hush, st.stars, st.panelReady];
    if (changed.every(function (v, i) { return v === last[i]; })) return;
    last = changed;
    movingChips = mobile && pieces.length > 0 && st.panelReady === 1 && st.gather === 0;
    canvasVisible = !movingChips && (st.shatter > 0 || st.stars > 0);
    panelDirty = true;
    // The phone's canvas is already empty during breakup. Its compositor
    // surfaces can follow the touch event without waiting another frame.
    if (!canvasVisible && !painted) syncPanel();
    else queueFrame();
  }

  document.addEventListener('visibilitychange', function () { last = []; render(); });
  window.addEventListener('scroll', function () { scrollY = window.scrollY || 0; }, { passive: true });
  window.KVSky = { st: st, setChat: setChat, setLetters: setLetters, render: render, wordPic: function () { return word; } };
})();
