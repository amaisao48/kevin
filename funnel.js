/* The parts a visitor touches: the workspace with their own name on it, and the form that writes an email.
   Nothing here sends anything. The page cannot know whether an email went out, so it never says so. */
(function () {
  'use strict';
  // Empty on purpose until Anthony has a booking page. The privacy page must name it first.
  var BOOKING_URL = '';
  var TO = 'amaisao48@gmail.com', LONG = 1800;
  var $ = function (id) { return document.getElementById(id); };
  var picked = { name: '', job: '', plan: '' };

  /* ---------- the visitor's own name and color ----------
     The name is only ever written with textContent. It is not stored, sent or put in the address bar. */
  var root = document.documentElement, mine = $('mine'), win = $('win'), form = $('yrForm'), input = $('yrName'), cols = $('cols');
  var SPOTS = [].slice.call(document.querySelectorAll('[data-name]'));
  var MOVES = root.classList.contains('js'), tinted = false;   // a picked color fills the screen too, name or not
  // The boxes around the name keep their height, so nothing moves while someone types (only the quote's own band grows for a long name). The type sizes itself to the box:
  // as big as it can be on its lines, and a word is only broken when it would be too small to read whole.
  function fit(el) {
    var box = el.parentNode; if (!box.classList.contains('fit')) return;
    box.style.fontSize = ''; el.style.overflowWrap = ''; el.style.paddingBottom = '';
    var base = parseFloat(getComputedStyle(box).fontSize), grow = parseFloat(getComputedStyle(box).getPropertyValue('--grow')) || 1;
    function ok(s) { box.style.fontSize = s + 'px'; return el.scrollWidth <= box.clientWidth + 1 && el.offsetHeight <= box.clientHeight + 1; }
    function best(lo, hi) { if (ok(hi)) return hi; for (var i = 0; i < 9; i++) { var m = (lo + hi) / 2; if (ok(m)) lo = m; else hi = m; } ok(lo); return lo; }
    var low = Math.max(13, base * .3), s = best(low, base * grow);
    // a small, stacked name needs a little air before the big line under it
    if (s < base * .8 && box.classList.contains('fit-h')) { el.style.paddingBottom = '.22em'; s = best(low, base); }
    if (!ok(s)) { el.style.overflowWrap = 'anywhere'; s = best(10, base); }
    // a line that only just fits can wrap differently on the next layout, so leave it a hair of room
    if (s < base * grow) s *= .985;
    for (var n = 0; !ok(s) && n < 20; n++) s *= .96;
  }
  function lum(h) {
    var c = [1, 3, 5].map(function (i) { var v = parseInt(h.substr(i, 2), 16) / 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); });
    return .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
  }
  function paint(hex) {
    if (!/^#[0-9a-f]{6}$/i.test(hex)) return;
    var L = lum(hex);
    root.style.setProperty('--b', hex); root.style.setProperty('--on', 1.05 / (L + .05) >= (L + .05) / .05 ? '#fff' : '#000');
  }
  function reach() {   // how far the color has to spread from the name to cover the whole block
    var m = mine.getBoundingClientRect(), h = document.querySelector('.fit-h').getBoundingClientRect(), x = h.left - m.left + 40, y = h.top - m.top + h.height * .6;
    mine.style.setProperty('--fx', x + 'px'); mine.style.setProperty('--fy', y + 'px');
    mine.style.setProperty('--fr', Math.ceil(Math.hypot(Math.max(x, m.width - x), Math.max(y, m.height - y))) + 20 + 'px');
  }
  function setName() {
    var v = input.value.replace(/\s+/g, ' ').trim(), has = !!v, on = has || tinted;
    picked.name = v;
    $('wsBuild').textContent = has ? 'Build this for ' + v : 'Start with one job';
    $('final-h').style.setProperty('--fitc', Math.max(.56, Math.min(1, 24 / (v || 'your business').length)).toFixed(3));
    document.querySelector('.paper-top').classList.toggle('tall', v.length > 34);
    SPOTS.forEach(function (el) { var s = v || el.getAttribute('data-name'); el.textContent = s + (el.hasAttribute('data-end') && !/[.!?\u3002]$/.test(s) ? '.' : ''); fit(el); });
    if (on && !root.classList.contains('named')) reach();
    root.classList.toggle('named', on); $('putName').hidden = has;
    var biz = $('lBiz'); if (biz && (!biz.value || biz.dataset.auto === '1')) { biz.value = v; biz.dataset.auto = '1'; }
    document.dispatchEvent(new Event('kv:name'));
  }
  // kind of work: label, greeting, title, Claude's lines, ChatGPT's lines, the page's lines with their source, the blank, after "Looks good", the brain files
  var TALK = ['How you talk', 'Your words and tone'];
  var JOBS = {
    trades: ['Trades', 'Your quote is ready.', 'Quote for 14 Birch Lane',
      ['Read the job notes', 'Looked up prices', 'Wrote the quote'], ['Opened the same files', 'Checked every line', 'Found a blank price'],
      [['Labor, two people for one day', 'Price book'], ['Cleanup and haul-away, on its own line', 'How you quote'], ['Side gate access, same as last visit', 'Past jobs']],
      'Delivery fee: no price in your files, so this line is blank.', 'It saves the quote with the Birch Lane job, ready for the next step.',
      [['Price book', 'What you charge'], ['How you quote', 'Your rules'], TALK, ['Past jobs', 'Notes from earlier work']]],
    cre: ['Commercial real estate', 'Your property brief is ready.', 'One-page brief: warehouse on Harbor Road',
      ['Read the memo', 'Pulled the leases', 'Wrote the brief'], ['Opened the same files', 'Matched every number', 'Found a missing rent'],
      [['Asking price and square footage', 'Memo, page 3'], ['Leases and end dates', 'Memo, pages 7 to 9'], ['Numbers first, then the building', 'How you brief']],
      "Suite 4: the memo doesn't give a rent, so it's marked missing.", 'It saves the brief with the Harbor Road deal, ready for the next step.',
      [['How you brief', 'Your layout and order'], ['What you look for', 'Your rules on a deal'], TALK, ['Past deals', 'Notes from earlier work']]],
    office: ['Running the office', "Today's list is ready.", "Today's list and one reminder",
      ['Read your job list', 'Read the invoices', "Wrote today's list"], ['Opened the same files', 'Compared due dates', 'Found two that differ'],
      [['Open jobs, in the order you work them', 'How you work'], ['Unpaid invoices, oldest first', 'Invoice list'], ['A reminder written for the oldest one', 'How you talk']],
      'One invoice shows two due dates. It asks you which is right.', "It saves the list and starts tomorrow's from there.",
      [['How you work', 'What comes first'], ['Who does what', 'Your people and their jobs'], TALK, ['Past jobs', 'Notes from earlier work']]]
  };
  function list(id, items, at) {
    $(id).replaceChildren.apply($(id), items.map(function (s, i) { var li = document.createElement('li'); li.textContent = s; li.style.setProperty('--i', at + i); return li; }));
  }
  function pairs(id, items, a, b) {
    $(id).replaceChildren.apply($(id), items.map(function (s) { var li = document.createElement('li'), x = document.createElement(a), y = document.createElement(b); x.textContent = s[0]; y.textContent = s[1]; li.append(x, ' ', y); return li; }));
  }
  var now = 'trades';
  function play() { if (MOVES) { win.classList.remove('play'); void win.offsetWidth; win.classList.add('play'); } }
  function job(k, touched) {
    var j = JOBS[k]; now = k;
    $('wsHi').textContent = j[1]; $('wsTitle').textContent = j[2]; list('wsA', j[3], 0); list('wsB', j[4], 3); pairs('wsLines', j[5], 'span', 'small'); pairs('wsFiles', j[8], 'b', 'span'); $('wsFlag').textContent = j[6]; $('wsOut').textContent = '';
    if (touched) { picked.job = j[0]; play(); }
  }
  if (form && win) {
    $('wsYes').hidden = $('wsNo').hidden = false; $('kind').hidden = false;
    var smooth = MOVES ? 'smooth' : 'auto';
    form.addEventListener('submit', function (e) {
      e.preventDefault(); input.blur();
      // a phone's keyboard takes a moment to fold away; scrolling before it does lands short
      setTimeout(function () { $('product').scrollIntoView({ behavior: smooth, block: 'start' }); play(); $('win').focus({ preventScroll: true }); }, matchMedia('(pointer:fine)').matches ? 0 : 280);
    });
    input.addEventListener('input', setName);
    cols.addEventListener('change', function (e) { if (e.target.name === 'yrCol') { paint(e.target.value); $('yrOwn').parentNode.classList.remove('on'); tinted = true; setName(); } });
    $('yrOwn').addEventListener('input', function () {
      paint(this.value); this.parentNode.classList.add('on');
      cols.querySelectorAll('[name=yrCol]').forEach(function (r) { r.checked = false; }); tinted = true; setName();
    });
    $('kind').addEventListener('change', function (e) { job(e.target.value, true); });
    $('putName').addEventListener('click', function () { window.scrollTo({ top: 0, behavior: smooth }); input.focus({ preventScroll: true }); });
    $('wsYes').addEventListener('click', function () { $('wsOut').textContent = JOBS[now][7]; });
    $('wsNo').addEventListener('click', function () { $('wsOut').textContent = "Tell it what to fix in plain English. It can save the correction in your files, so the next one starts from there."; });
    // a reload can bring back what was typed and picked
    var start = function () {
      var c = cols.querySelector('[name=yrCol]:checked'), k = document.querySelector('[name=yrJob]:checked');
      if (c) { paint(c.value); if (!c.defaultChecked) tinted = true; } if (k && k.value !== now) job(k.value, false); setName();
    };
    start(); addEventListener('pageshow', start);
    if (document.fonts) document.fonts.ready.then(setName);
    var w0 = innerWidth, rt; addEventListener('resize', function () { if (innerWidth === w0) return; w0 = innerWidth; clearTimeout(rt); rt = setTimeout(function () { setName(); reach(); }, 120); });
  }

  /* ---------- the form that writes an email ---------- */
  var lead = $('lead'), ready = $('ready'); if (!lead || !ready) return;
  lead.hidden = false;
  var from = (new URLSearchParams(location.search).get('from') || '').replace(/[^a-z0-9-]/gi, '').slice(0, 30);
  if (/^https:\/\//.test(BOOKING_URL)) { $('bookA').href = BOOKING_URL; $('book').hidden = false; }
  document.querySelectorAll('[data-ask]').forEach(function (a) {
    a.addEventListener('click', function () { picked.plan = a.getAttribute('data-ask'); $('leadPlan').textContent = "You're asking about " + picked.plan + '.'; $('leadPlan').hidden = false; stale(); });
  });
  $('lBiz').addEventListener('input', function () { this.dataset.auto = ''; });
  function one(v) { return String(v || '').replace(/\s+/g, ' ').trim(); }
  var RULES = {
    lJob: function (v) { return v ? '' : 'Write a few words about the job.'; },
    lName: function (v) { return v ? '' : 'Add your name so I know who to write back to.'; },
    lBiz: function (v) { return v ? '' : 'Add your business name.'; },
    lMail: function (v) { return !v ? 'Add your email so I can write back.' : /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? '' : 'Check this address. It should look like name@company.com.'; }
  };
  function check(id) {
    var el = $(id), m = RULES[id](one(el.value));
    $(id + 'E').textContent = m; if (m) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid');
    return !m;
  }
  Object.keys(RULES).forEach(function (id) {
    $(id).addEventListener('blur', function () { if (one(this.value)) check(id); });
    $(id).addEventListener('input', function () { if (this.getAttribute('aria-invalid')) check(id); });
  });
  function radio(n) { var r = lead.querySelector('[name=' + n + ']:checked'); return r ? r.value : ''; }
  function build() {
    var biz = one($('lBiz').value), plan = picked.plan || 'Not sure yet';
    var L = ['Hi Anthony,', '', 'The job that takes too much time:', $('lJob').value.trim(), '', 'Where the information is now: ' + (radio('where') || 'not answered'), 'When to start: ' + (radio('when') || 'not answered'), 'Plan: ' + plan, '',
      'Name: ' + one($('lName').value), 'Business: ' + biz];
    if (picked.job) L.push('Kind of work: ' + picked.job);
    L.push('Email: ' + one($('lMail').value));
    if (one($('lFrom').value)) L.push('Heard about you from: ' + one($('lFrom').value));
    L.push('Page: ' + lead.dataset.page + (from ? ' / ' + from : ''));
    return { subject: 'KEVIN: ' + biz + ' (' + plan + ')', text: L.join('\n') };
  }
  function show(m) {
    var s = encodeURIComponent(m.subject), b = encodeURIComponent(m.text.replace(/\n/g, '\r\n'));
    var mail = 'mailto:' + TO + '?subject=' + s + '&body=' + b;
    var tooLong = mail.length > LONG;
    $('rMail').href = mail; $('rMail').hidden = tooLong;
    $('rGmail').href = 'https://mail.google.com/mail/?view=cm&fs=1&to=' + encodeURIComponent(TO) + '&su=' + s + '&body=' + b; $('rGmail').hidden = tooLong;
    $('rOut').href = 'https://outlook.live.com/mail/0/deeplink/compose?to=' + encodeURIComponent(TO) + '&subject=' + s + '&body=' + b; $('rOut').hidden = tooLong;
    $('rCopy').className = 'btn ' + (tooLong ? 'btn-gold' : 'btn-line');
    $('readyHow').textContent = tooLong ? 'It is a long one, and some mail apps cut long messages. Copy it, paste it into an email to me and press Send.' : 'Open it in your email and press Send.';
    $('rText').value = m.text; $('readyS').textContent = '';
    lead.hidden = true; ready.hidden = false; ready.focus({ preventScroll: true });
    ready.scrollIntoView({ block: 'start' });
  }
  function stale() { if (!ready.hidden) { ready.hidden = true; lead.hidden = false; } }
  lead.addEventListener('submit', function (e) {
    e.preventDefault();
    var bad = Object.keys(RULES).filter(function (id) { return !check(id); });
    if (bad.length) { $(bad[0]).focus(); return; }
    show(build());
  });
  $('rBack').addEventListener('click', function () { stale(); $('lJob').focus(); });
  $('rCopy').addEventListener('click', function () {
    var t = $('rText'), ok = function () { $('readyS').textContent = 'Copied. Paste it into an email to ' + TO + ' and press Send.'; };
    var no = function () { t.focus(); t.select(); $('readyS').textContent = 'Your browser blocked the copy button. The message is selected below, so copy it from there.'; };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t.value).then(ok, no); else no();
  });
})();
/* a field reached by keyboard must not hide under the top bar */
document.addEventListener('focusin', function (e) {
  var f = e.target.closest && e.target.closest('.fld'), n = document.getElementById('nav');
  if (!f || !n) return;
  setTimeout(function () { var gap = f.getBoundingClientRect().top - n.getBoundingClientRect().bottom - 16; if (gap < 0) scrollBy(0, gap); }, 30);
});
