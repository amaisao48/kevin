/* The parts a visitor touches: the workspace with their own name on it, and the form that writes an email.
   Nothing here sends anything. The page cannot know whether an email went out, so it never says so. */
(function () {
  'use strict';
  // Empty on purpose until Anthony has a booking page. The privacy page must name it first.
  var BOOKING_URL = '';
  var TO = 'amaisao48@gmail.com', LONG = 1800;
  var $ = function (id) { return document.getElementById(id); };
  var picked = { name: '', job: '', plan: '' };

  /* ---------- see yours ---------- */
  var JOBS = {
    trades: ['Quote for 14 Birch Lane', 'Replace a leaking 50 gallon gas water heater. New expansion tank and shutoff valve. Haul away the old unit.', "Yesterday's job notes and your price book", 'The venting kit has no price in your book, so that line is blank.'],
    cre: ['One-page brief: warehouse on Harbor Road', 'Asking price, square footage, leases and expiration dates on one page, each with the page number it came from.', 'The offering memo and your brief template', "The rent for Suite 4 isn't in the memo, so it's marked missing."],
    office: ["Today's list and one reminder", 'Five open jobs, three unpaid invoices and two replies to approve. A reminder is drafted for the oldest invoice.', 'Your job list and your invoice export', 'One invoice shows two due dates. It asks you which one is right.']
  };
  var form = $('yrForm'), ws = $('ws');
  if (form && ws) {
    form.hidden = false; $('wsAct').hidden = false; $('yrHow').hidden = false;
    var lum = function (h) {
      var c = [1, 3, 5].map(function (i) { var v = parseInt(h.substr(i, 2), 16) / 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); });
      return .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
    };
    var paint = function (hex) {
      if (!/^#[0-9a-f]{6}$/i.test(hex)) return;
      var L = lum(hex), white = 1.05 / (L + .05), black = (L + .05) / .05;
      ws.style.setProperty('--b', hex); ws.style.setProperty('--on', white >= black ? '#fff' : '#000');
    };
    var name = function () {
      var v = $('yrName').value.replace(/\s+/g, ' ').trim();
      picked.name = v; $('wsName').textContent = v || 'Your Company';
      var longest = (v || 'Your Company').split(' ').reduce(function (m, w) { return Math.max(m, w.length); }, 0);
      ws.style.setProperty('--n', Math.max(9, Math.min(longest, 40), Math.ceil((v || 'Your Company').length / 2)));
      var biz = $('lBiz'); if (biz && (!biz.value || biz.dataset.auto === '1')) { biz.value = v; biz.dataset.auto = '1'; }
    };
    var job = function (k, touched) {
      var j = JOBS[k]; $('wsTitle').textContent = j[0]; $('wsBody').textContent = j[1]; $('wsRead').textContent = j[2]; $('wsFlag').textContent = j[3];
      $('wsOut').textContent = ''; ws.classList.remove('done');
      if (touched) picked.job = { trades: 'Plumbing or HVAC', cre: 'Commercial real estate', office: 'Running the office' }[k];
    };
    form.addEventListener('submit', function (e) { e.preventDefault(); $('yrName').blur(); });
    $('yrName').addEventListener('input', name);
    form.addEventListener('change', function (e) {
      if (e.target.name === 'yrJob') job(e.target.value, true);
      if (e.target.name === 'yrCol') { paint(e.target.value); $('yrOwn').parentNode.classList.remove('on'); }
    });
    $('yrOwn').addEventListener('input', function () {
      paint(this.value); this.parentNode.classList.add('on'); this.parentNode.style.setProperty('--c', this.value);
      form.querySelectorAll('[name=yrCol]').forEach(function (r) { r.checked = false; });
    });
    $('wsYes').addEventListener('click', function () { ws.classList.add('done'); $('wsOut').textContent = 'Approved. In your workspace, this is the moment it goes out. Nothing left this page.'; });
    $('wsNo').addEventListener('click', function () { ws.classList.remove('done'); $('wsOut').textContent = "You'd tell it what to fix in plain English. It can save the correction in your files for next time."; });
    name(); job(form.querySelector('[name=yrJob]:checked').value, false);
    var c0 = form.querySelector('[name=yrCol]:checked'); if (c0) paint(c0.value);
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
    var L = ['Hi Anthony,', '', 'The job that takes too much time:', $('lJob').value.trim(), '', 'Hours in a normal week: ' + (radio('hours') || 'not answered'), 'When to start: ' + (radio('when') || 'not answered'), 'Plan: ' + plan, '',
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
