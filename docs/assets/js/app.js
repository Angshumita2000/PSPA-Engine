/*
  PSPA Partner Health -- app.
  Routes:  #/          splash + sign-in (existing user / new user)
           #/consult   "Consult us" form for new users
           #/dashboard the dashboard (needs an email from sign-in)
*/
(function() {
  var CFG = window.PSPA_CONFIG, D = window.PSPA_DATA;
  var app = document.getElementById('app');
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var store = {
    get: function(k, d) { try { var v = localStorage.getItem('pspa_' + k); return v == null ? d : v; } catch (x) { return d; } },
    set: function(k, v) { try { if (v == null) localStorage.removeItem('pspa_' + k); else localStorage.setItem('pspa_' + k, v); } catch (x) {} }
  };
  var API = window.PSPA_API;
  var NA = 'Data not available';
  var who = CFG.DEMO_MODE ? null : API.info();
  var S = {
    user: CFG.DEMO_MODE ? store.get('user', '') : (who ? who.email : ''),
    role: CFG.DEMO_MODE ? 'exec' : (who ? who.role : ''),
    name: who ? who.name : '',
    owner: !!(who && who.admin),
    currency: store.get('currency', CFG.CURRENCY_DEFAULT || 'INR'),
    month: '', category: '', actFilter: 'all',
    persona: store.get('persona', CFG.PERSONA_DEFAULT || 'exec'),
    focus: '', tile: '', weightsOpen: false, callAll: false, pairQ: ''
  };
  /** Executives are admins (all tabs + Users). Partner and procurement see only their own view. */
  /** Executives get the full dashboard. Only the site owner (ADMIN_EMAILS) manages users. */
  function isAdmin() { return S.role === 'exec'; }
  function isOwner() { return !!S.owner; }
  function lockPersona() { if (S.role && !isAdmin()) S.persona = S.role; }
  lockPersona();

  /* ------------------------------------------------------------- helpers -- */
  function e(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function(c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function pct(v, d) { return v == null || isNaN(v) ? NA : v.toFixed(d == null ? 1 : d) + '%'; }
  function toast(msg) { var t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t); setTimeout(function() { t.remove(); }, 2600); }

  /** Money: source values are R$; shown in ₹ (Indian grouping, lakh/crore) or $. */
  function money(brl, compact) {
    if (brl == null || isNaN(brl)) return NA;
    var inr = brl * CFG.INR_PER_BRL;
    if (S.currency === 'USD') {
      var usd = inr / CFG.INR_PER_USD;
      return compact ? new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 1 }).format(usd)
                     : new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(usd);
    }
    if (compact) {
      if (inr >= 1e7) return '₹' + (inr / 1e7).toFixed(2) + ' Cr';
      if (inr >= 1e5) return '₹' + (inr / 1e5).toFixed(1) + ' L';
    }
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(inr);
  }

  /* --------------------------------------------------------------- theme -- */
  function theme() { return document.documentElement.dataset.theme; }
  function setTheme(t) { document.documentElement.dataset.theme = t; store.set('theme', t); }

  /* =========================================================== SPLASH ===== */
  var splash = { el: null, timer: 0, i: 0, paused: false };
  function ensureSplash() {
    if (splash.el && document.body.contains(splash.el)) return splash.el;
    var art = CFG.SPLASH_ART || [];
    app.innerHTML = '<section class="splash" aria-label="Sign in">' +
      '<div class="slides" aria-hidden="true">' + art.map(function(a, i) { return '<div class="slide' + (i === 0 ? ' on' : '') + '" data-src="' + e(a.src) + '"' + (i === 0 ? ' style="background-image:url(\'' + e(a.src) + '\')"' : '') + '></div>'; }).join('') + '</div>' +
      '<div class="splash-ui"><div class="splash-top"><div class="wordmark">PSPA<small>Partner health</small></div></div>' +
      '<div class="splash-mid" id="splashMid"></div>' +
      '<div class="splash-bottom"><button class="pause" id="pauseArt" type="button" aria-pressed="false">Pause background</button>' +
      '<div class="credit" id="credit" aria-live="off"></div></div></div></section>';
    splash.el = $('.splash', app);
    splash.i = 0; showCredit(0);
    $('#pauseArt').addEventListener('click', function() {
      splash.paused = !splash.paused;
      this.setAttribute('aria-pressed', splash.paused); this.textContent = splash.paused ? 'Play background' : 'Pause background';
      if (splash.paused) clearInterval(splash.timer); else startSlides();
    });
    if (!reduced) startSlides(); else { splash.paused = true; $('#pauseArt').textContent = 'Play background'; }
    return splash.el;
  }
  function showCredit(i) {
    var a = (CFG.SPLASH_ART || [])[i]; if (!a) return;
    var c = $('#credit'); if (c) c.innerHTML = '<b>' + e(a.title) + '</b> · ' + e(a.artist) + ', ' + e(a.year) + ' · public domain';
  }
  function startSlides() {
    clearInterval(splash.timer);
    var slides = $$('.slide', splash.el);
    if (slides.length < 2) return;
    preload(slides[1]);
    splash.timer = setInterval(function() {
      var cur = slides[splash.i], next = slides[(splash.i + 1) % slides.length];
      preload(next); preload(slides[(splash.i + 2) % slides.length]);
      next.classList.remove('on'); void next.offsetWidth; next.classList.add('on');
      cur.classList.remove('on');
      splash.i = (splash.i + 1) % slides.length; showCredit(splash.i);
    }, CFG.SPLASH_INTERVAL_MS || 3200);
  }
  function preload(s) { if (s && !s.style.backgroundImage) s.style.backgroundImage = 'url(\'' + s.dataset.src + '\')'; }
  function stopSplash() { clearInterval(splash.timer); splash.el = null; }

  /* ----------------------------------------------------------- sign in ---- */
  // Only people on the allow-list (or approved in UserRequests) get in. The
  // check happens in the private backend; the browser never sees the list.
  var AUTH_MSG = {
    not_listed: 'This email isn’t on the access list yet. Use “New user” to request access.',
    pending: 'Your request is waiting for approval. You can sign in once an admin approves it.',
    blocked: 'This account doesn’t have access. Please contact the PSPA team.',
    bad_email: 'Enter a valid email address.',
    google_required: 'Please use the “Sign in with Google” button.',
    bad_token: 'Google sign-in could not be verified. Please try again.',
    network: 'Couldn’t reach the sign-in service. Check your connection and try again.',
    rate_limited: 'Too many attempts. Please wait a few minutes.',
    domain_not_allowed: 'Please use your work email address.',
    not_configured: 'Sign-in isn’t switched on yet. The site owner needs to deploy the backend (backend/SETUP.md).'
  };
  function viewSignIn() {
    ensureSplash();
    document.title = 'PSPA · Sign in';
    var google = !!CFG.GOOGLE_CLIENT_ID && !CFG.DEMO_MODE;
    var off = !CFG.DEMO_MODE && !API.configured();
    $('#splashMid').innerHTML = '<div class="panel" role="dialog" aria-labelledby="siTitle">' +
      '<div class="label">Partner Synergy &amp; Performance Analytics</div>' +
      '<h1 id="siTitle">Know which partners to protect, grow or fix.</h1>' +
      '<p class="lede">One health score per seller, checked against its category, with a warning a month ahead.</p>' +
      '<div class="tabs" role="tablist"><button role="tab" aria-selected="true" data-t="existing" id="tabExisting">Existing user</button><button role="tab" aria-selected="false" data-t="new" id="tabNew">New user</button></div>' +
      '<div id="existingPane" class="stack">' +
        (google ? '<div id="gBtn" class="gbtn"></div><p class="fine" style="margin:0">Use the Google account that is on the access list.</p>' :
          '<form id="signinForm" class="stack" novalidate><label class="field"><span>Work email</span><input class="input" type="email" id="email" autocomplete="email" placeholder="name@company.com" required></label>' +
          '<button class="btn btn-primary" type="submit" id="continueBtn"' + (off ? ' disabled' : '') + '>Continue to dashboard →</button></form>') +
        '<div class="error" id="emailErr" role="alert">' + (off ? e(AUTH_MSG.not_configured) : '') + '</div></div>' +
      '<div id="newPane" class="stack hidden"><p class="muted" style="margin:0">New here? Request access for your role. Once an admin approves you, sign in with the same email.</p>' +
        '<a class="btn btn-primary" href="#/consult" id="consultBtn">Request access →</a></div>' +
      '<p class="fine" style="margin:20px 0 0">Access is limited to approved users. <a href="#/welcome">← The story</a></p></div>';
    $$('.tabs button').forEach(function(b) {
      b.addEventListener('click', function() {
        $$('.tabs button').forEach(function(x) { x.setAttribute('aria-selected', x === b); });
        $('#existingPane').classList.toggle('hidden', b.dataset.t !== 'existing');
        $('#newPane').classList.toggle('hidden', b.dataset.t !== 'new');
      });
    });
    var form = $('#signinForm');
    if (form) form.addEventListener('submit', async function(ev) {
      ev.preventDefault();
      var em = $('#email').value.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) { showAuthErr('bad_email'); return; }
      if (CFG.DEMO_MODE) { handleAuth({ ok: true, demo: true, user: { email: em, role: 'exec', name: '' } }); return; }
      var btn = $('#continueBtn'); btn.disabled = true; btn.textContent = 'Checking access…';
      var res = await API.api('auth', { email: em });
      btn.disabled = false; btn.textContent = 'Continue to dashboard →';
      handleAuth(res);
    });
    if (google) loadGoogle(function() {
      google.accounts.id.initialize({ client_id: CFG.GOOGLE_CLIENT_ID, callback: async function(r) {
        showAuthErr(null, 'Checking access…');
        handleAuth(await API.api('auth', { idToken: r.credential }));
      } });
      google.accounts.id.renderButton($('#gBtn'), { theme: theme() === 'dark' ? 'filled_black' : 'outline', size: 'large', text: 'signin_with', width: 320 });
    });
    setTimeout(function() { var i = $('#email'); if (i && window.innerWidth > 720) i.focus(); }, 300);
  }
  function loadGoogle(cb) {
    if (window.google && window.google.accounts) { cb(); return; }
    var s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true; s.onload = cb;
    s.onerror = function() { showAuthErr('network'); }; document.head.appendChild(s);
  }
  function showAuthErr(code, text) { var el = $('#emailErr'); if (el) el.textContent = text || (code ? (AUTH_MSG[code] || 'Sign-in failed. Please try again.') : ''); var i = $('#email'); if (i) i.classList.toggle('invalid', !!code); }
  function handleAuth(res) {
    if (!res || !res.ok) { showAuthErr((res && (res.reason || res.error)) || 'network'); return; }
    if (res.session) API.setSession(res.session);
    S.user = res.user.email; S.role = res.user.role; S.name = res.user.name || ''; S.owner = !!res.user.admin;
    if (CFG.DEMO_MODE) store.set('user', S.user);
    S.persona = isAdmin() ? (store.get('persona', 'exec')) : S.role; lockPersona(); store.set('persona', S.persona);
    var next = ''; try { next = sessionStorage.getItem('pspa_next') || ''; sessionStorage.removeItem('pspa_next'); } catch (x) {}
    location.hash = '#/' + (next && canOpen(next) ? next : 'overview');
  }

  /* ------------------------------------------------- request access ------- */
  function viewConsult() {
    ensureSplash();
    document.title = 'PSPA · Request access';
    $('#splashMid').innerHTML = '<div class="panel wide" role="dialog" aria-labelledby="cTitle">' +
      '<div class="label">New user</div><h1 id="cTitle">Request access</h1>' +
      '<p class="lede">Tell us who you are and which view you need. You get the view for the role you pick; Executive / VP is the admin view.</p>' +
      '<form id="consultForm" class="stack" novalidate>' +
        '<div class="grid2"><label class="field"><span>Full name</span><input class="input" name="name" required autocomplete="name" maxlength="120"></label>' +
        '<label class="field"><span>Work email</span><input class="input" name="email" type="email" required autocomplete="email" maxlength="160"></label></div>' +
        '<div class="grid2"><label class="field"><span>Company</span><input class="input" name="company" required autocomplete="organization" maxlength="160"></label>' +
        '<label class="field"><span>Your role</span><select class="input" name="role"><option value="exec">Executive / VP</option><option value="partner" selected>Partner or vendor manager</option><option value="procurement">Procurement lead</option></select></label></div>' +
        '<label class="field"><span>What do you most want to know?</span><select class="input" name="interest"><option>Which sellers put revenue at risk</option><option>Why sellers fail standards</option><option>Category performance</option><option>Early warning for next month</option><option>Something else</option></select></label>' +
        '<label class="field"><span>Anything else (optional)</span><textarea class="input" name="message" maxlength="1000"></textarea></label>' +
        '<div class="error" id="consultErr" role="alert"></div>' +
        '<div class="row"><button class="btn btn-primary" type="submit" id="sendConsult">Send request</button><a class="btn-text btn" href="#/signin">← Back to sign in</a></div>' +
      '</form></div>';
    $('#consultForm').addEventListener('submit', async function(ev) {
      ev.preventDefault();
      var f = ev.target, data = {};
      ['name', 'email', 'company', 'role', 'interest', 'message'].forEach(function(k) { data[k] = (f[k].value || '').trim(); });
      data.email = data.email.toLowerCase();
      var bad = [];
      ['name', 'company'].forEach(function(k) { if (!data[k]) bad.push(k); });
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) bad.push('email');
      $$('.input', f).forEach(function(i) { i.classList.toggle('invalid', bad.indexOf(i.name) >= 0); });
      if (bad.length) { $('#consultErr').textContent = 'Please fill in your name, a valid work email and your company.'; return; }
      $('#consultErr').textContent = '';
      var btn = $('#sendConsult'); btn.disabled = true; btn.textContent = 'Sending…';
      var res = await API.api('request', data);
      if (res.ok && res.session) { handleAuth(res); return; }   // auto-approved: straight into the dashboard
      if (!res.ok && res.reason === 'domain_not_allowed') { btn.disabled = false; btn.textContent = 'Send request'; $('#consultErr').textContent = AUTH_MSG.domain_not_allowed; return; }
      consultDone(res.ok ? (res.status === 'Approved' ? 'approved' : 'sent') : (res.error === 'not_configured' ? 'unconfigured' : 'failed'), data);
    });
  }
  function consultDone(result, data) {
    var first = e(data.name.split(' ')[0]);
    var msg = {
      sent: ['Thank you, ' + first + '.', 'Your request is in and waiting for an admin. Once approved you can sign in with ' + e(data.email) + '.'],
      approved: ['You already have access.', 'Sign in with ' + e(data.email) + '.'],
      failed: ['That didn’t go through.', 'The request could not be sent right now. Please try again in a minute.'],
      unconfigured: ['Thanks, ' + first + '.', 'Requests aren’t switched on yet, so nothing was sent. The site owner needs to deploy the backend (backend/SETUP.md).']
    }[result];
    $('#splashMid').innerHTML = '<div class="panel" role="status"><div class="done-mark">' + (result === 'failed' ? '×' : '✓') + '</div><h1>' + msg[0] + '</h1><p class="lede">' + msg[1] + '</p>' +
      '<div class="row">' + (result === 'failed' ? '<a class="btn btn-primary" href="#/consult">Try again</a>' : '') + '<a class="btn" href="#/signin">Back to sign in</a></div></div>';
  }

  /* ========================================================= APP SHELL ==== */
  /*
    Signed-in layout: left sidebar (tabs, filters, display, account links) +
    content. Tabs: Overview · Seller health · Categories. Sidebar links:
    Account · Consult us · Feedback. A vendor picked in the sidebar turns the
    Overview scorecards into that seller's scorecard.
  */
  var ALL_TABS = [
    { id: 'overview', label: 'Overview', emo: '📊' },
    { id: 'sellers', label: 'Seller health', emo: '🩺', admin: true },
    { id: 'categories', label: 'Categories', emo: '🗂️', admin: true },
    { id: 'insights', label: 'Insights', emo: '💡' },
    { id: 'proof', label: 'Proof & methods', emo: '🔬' },
    { id: 'users', label: 'Users & access', emo: '🔐', owner: true }
  ];
  function tabsFor() { return ALL_TABS.filter(function(t) { return t.owner ? isOwner() : (isAdmin() || !t.admin); }); }
  function canOpen(view) { if (view === 'users') return isOwner(); return isAdmin() || ['overview', 'insights', 'proof', 'settings', 'account', 'consult', 'feedback'].indexOf(view) >= 0; }
  var LINKS = [
    { id: 'account', label: 'Account', emo: '👤' },
    { id: 'settings', label: 'Settings', emo: '⚙️' },
    { id: 'consult', label: 'Consult us', emo: '💬' },
    { id: 'feedback', label: 'Feedback', emo: '📝' }
  ];
  S.vendor = '';            // full seller id when a vendor is selected
  S.status = 'all';         // all | red | amber | green  (lists)
  S.sort = 'risk';          // risk | sales | score
  S.view = 'overview';

  async function viewApp(view) {
    if (!S.user) { try { sessionStorage.setItem('pspa_next', view); } catch (x) {} location.hash = '#/signin'; return; }
    if (!canOpen(view)) { location.hash = '#/overview'; return; }
    if (!isAdmin()) S.vendor = '';
    stopSplash();
    S.view = view;
    if (!document.querySelector('.shell')) {
      app.innerHTML = '<div class="main"><p class="muted">Loading data…</p></div>';
      try { await D.load(); } catch (err) { app.innerHTML = '<div class="main"><p class="error">Could not load data: ' + e(err.message) + '</p></div>'; return; }
      if (!S.month) S.month = D.latest();
      var sw = store.get('weights', '');
      if (sw) { var wv = sw.split(',').map(Number); if (wv.length === 5 && wv.reduce(function(a, b) { return a + b; }, 0) === 100) D.setWeights(wv); }
      app.innerHTML = '<div class="shell"><aside class="sidebar" id="sidebar" aria-label="Navigation and filters"></aside>' +
        '<div class="content"><header class="mbar"><button class="icon-btn" id="menuBtn" type="button" aria-controls="sidebar" aria-expanded="false">☰ Menu</button><div class="brand">PSPA</div></header>' +
        '<button class="theme-fab" id="themeFab" type="button"></button>' +
        '<main class="main" id="view" tabindex="-1"></main>' +
        '<footer class="foot"><span>Data: PSPA engine on Olist marketplace sellers, Jan 2017 – Aug 2018</span><span id="rateNote"></span></footer></div></div>' +
        '<div class="scrim" id="scrim"></div><aside class="drawer" id="drawer" role="dialog" aria-modal="true" aria-labelledby="drTitle"></aside>';
      $('#themeFab').addEventListener('click', function() { setTheme(theme() === 'dark' ? 'light' : 'dark'); rerender(); });
      $('#scrim').addEventListener('click', function() { closeDrawer(); closeSidebar(); });
      document.onkeydown = function(ev) { if (ev.key === 'Escape') { closeDrawer(); closeSidebar(); } };
      $('#menuBtn').addEventListener('click', function() { var o = !document.body.classList.contains('nav-open'); document.body.classList.toggle('nav-open', o); this.setAttribute('aria-expanded', o); $('#scrim').classList.toggle('open', o); });
    }
    renderSidebar();
    renderView();
    syncThemeFab();
  }
  function closeSidebar() { document.body.classList.remove('nav-open'); var m = $('#menuBtn'); if (m) m.setAttribute('aria-expanded', 'false'); }
  function rerender() { renderSidebar(); renderView(); syncThemeFab(); }
  /** Small sun / moon button, top-right corner of every dashboard page. */
  function syncThemeFab() {
    var b = $('#themeFab'); if (!b) return;
    var dark = theme() === 'dark';
    b.innerHTML = '<span class="emo" aria-hidden="true">' + (dark ? '☀️' : '🌙') + '</span>';
    b.setAttribute('aria-label', dark ? 'Switch to light theme' : 'Switch to dark theme');
    b.title = dark ? 'Light theme' : 'Dark theme';
  }

  /* -------------------------------------------------------------- sidebar -- */
  function renderSidebar() {
    var sb = $('#sidebar'); if (!sb) return;
    var idx = D.sellerIndex();
    var vend = S.vendor ? idx.filter(function(x) { return x.fullId === S.vendor; })[0] : null;
    var filtered = S.category || S.vendor || S.status !== 'all' || S.month !== D.latest();
    sb.innerHTML =
      '<div class="sb-brand">PSPA<small>Partner health</small></div>' +
      '<nav class="sb-nav" aria-label="Tabs">' + tabsFor().map(function(t) {
        return '<a href="#/' + t.id + '" class="sb-link' + (S.view === t.id ? ' on' : '') + '"' + (S.view === t.id ? ' aria-current="page"' : '') + '><span class="emo" aria-hidden="true">' + t.emo + '</span>' + t.label + '</a>';
      }).join('') + '</nav>' +
      (isAdmin() ? '<div class="sb-sec"><div class="label">View as</div>' +
        '<select class="input" id="fPersona" aria-label="View as">' + PV.PERSONAS.map(function(p) { return '<option value="' + p.id + '"' + (S.persona === p.id ? ' selected' : '') + '>' + e(p.label) + '</option>'; }).join('') + '</select></div>' :
        '<div class="sb-sec"><div class="label">Your view</div><div class="sb-role">' + e((PV.PERSONAS.filter(function(p) { return p.id === S.persona; })[0] || {}).label || '') + '</div></div>') +
      '<div class="sb-sec"><div class="label">Filters</div>' +
        '<label class="field"><span>Month</span><select class="input" id="fMonth">' + D.months().slice().reverse().map(function(m) { return '<option value="' + m + '"' + (m === S.month ? ' selected' : '') + '>' + D.labelMonth(m) + (m === D.latest() ? ' (latest)' : '') + '</option>'; }).join('') + '</select></label>' +
        '<label class="field"><span>Category</span><select class="input" id="fCat"><option value="">All categories</option>' + D.categories().map(function(x) { return '<option' + (x === S.category ? ' selected' : '') + '>' + e(x) + '</option>'; }).join('') + '</select></label>' +
        (isAdmin() ? '<label class="field"><span>Vendor (seller)</span><div class="vend"><input class="input" id="fVendor" list="vendorList" placeholder="Search seller ID…" autocomplete="off" value="' + (vend ? e(vend.id) : '') + '">' +
          (vend ? '<button class="vend-x" id="vendClear" type="button" aria-label="Clear vendor">×</button>' : '') + '</div>' +
          '<datalist id="vendorList">' + idx.filter(function(x) { return !S.category || x.category === S.category; }).map(function(x) { return '<option value="' + x.id + '">' + e(x.category) + '</option>'; }).join('') + '</datalist></label>' +
        '<div class="field"><span>Status</span><div class="seg seg-full" role="group" aria-label="Status">' +
          [['all', 'All'], ['red', 'Breach'], ['amber', 'At risk'], ['green', 'Healthy']].map(function(o) { return '<button type="button" data-status="' + o[0] + '" aria-pressed="' + (S.status === o[0]) + '">' + o[1] + '</button>'; }).join('') + '</div></div>' : '') +
        (filtered ? '<button class="btn-text btn" id="fReset" type="button">Reset filters</button>' : '') +
      '</div>' +
      '<div class="sb-sec"><div class="label">Display</div>' +
        '<div class="row" style="gap:8px"><div class="seg" role="group" aria-label="Currency"><button type="button" data-cur="INR" aria-pressed="' + (S.currency === 'INR') + '">₹ INR</button><button type="button" data-cur="USD" aria-pressed="' + (S.currency === 'USD') + '">$ USD</button></div>' +
        '</div></div>' +
      '<nav class="sb-sec sb-links" aria-label="Account and support">' + LINKS.map(function(t) {
        return '<a href="#/' + t.id + '" class="sb-link' + (S.view === t.id ? ' on' : '') + '"><span class="emo" aria-hidden="true">' + t.emo + '</span>' + t.label + '</a>';
      }).join('') + '<a href="#/welcome" class="sb-link"><span class="emo" aria-hidden="true">🏛️</span>The story</a><button class="sb-link" id="askBtn" type="button"><span class="emo" aria-hidden="true">✨</span>Ask ' + e(CFG.AI_NAME || 'Stella') + '</button></nav>' +
      '<div class="sb-user"><span class="dim">Signed in as</span><br>' + e(S.user) + '<br><span class="dim">' + e(roleLabel()) + '</span><br><button class="btn-text btn" id="sbSignOut" type="button">Sign out</button></div>';

    $('#fMonth').addEventListener('change', function() { S.month = this.value; rerender(); });
    var fp = $('#fPersona'); if (fp) fp.addEventListener('change', function() { setPersona(this.value); });
    $('#fCat').addEventListener('change', function() {
      S.category = this.value;
      if (S.vendor && vend && S.category && vend.category !== S.category) S.vendor = '';
      rerender();
    });
    var vin = $('#fVendor') || document.createElement('input');
    var pick = function() {
      var q = vin.value.trim().toLowerCase(); if (!q) { if (S.vendor) { S.vendor = ''; rerender(); } return; }
      var hit = idx.filter(function(x) { return x.fullId.toLowerCase().indexOf(q) === 0; });
      if (hit.length === 1 || (hit.length && hit[0].id.toLowerCase() === q)) { selectVendor(hit[0].fullId); }
      else if (!hit.length) toast('No seller starts with “' + vin.value.trim() + '”');
    };
    vin.addEventListener('change', pick);
    vin.addEventListener('keydown', function(ev) { if (ev.key === 'Enter') { ev.preventDefault(); pick(); } });
    var vx = $('#vendClear'); if (vx) vx.addEventListener('click', function() { S.vendor = ''; rerender(); });
    $$('[data-status]', sb).forEach(function(b) { b.addEventListener('click', function() { S.status = b.dataset.status; rerender(); }); });
    var rs = $('#fReset'); if (rs) rs.addEventListener('click', function() { S.category = ''; S.vendor = ''; S.status = 'all'; S.month = D.latest(); rerender(); });
    $$('[data-cur]', sb).forEach(function(b) { b.addEventListener('click', function() { S.currency = b.dataset.cur; store.set('currency', S.currency); rerender(); }); });

    $('#askBtn').addEventListener('click', function() { closeSidebar(); if (window.PSPA_AGENT) window.PSPA_AGENT.open(); });
    $('#sbSignOut').addEventListener('click', signOut);
    $$('.sb-link[href]', sb).forEach(function(a) { a.addEventListener('click', closeSidebar); });
    var rn = $('#rateNote'); if (rn) rn.textContent = 'Money converted from R$: 1 R$ = ₹' + CFG.INR_PER_BRL.toFixed(2) + ' · $1 = ₹' + CFG.INR_PER_USD.toFixed(2) + ' (' + CFG.RATES_NOTE + ')';
  }

  /** Select a vendor everywhere: sidebar shows it, Overview becomes its scorecard. */
  function selectVendor(fullId) {
    if (!isAdmin()) { PV.openCard(fullId); return; }
    S.vendor = fullId;
    var info = D.sellerIndex().filter(function(x) { return x.fullId === fullId; })[0];
    if (info && S.category && info.category !== S.category) S.category = info.category;
    if (S.view !== 'overview') { location.hash = '#/overview'; return; }
    rerender(); window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
  }

  function renderView() {
    var v = $('#view'); if (!v) return;
    ({ overview: S.vendor ? viewVendor : PV.render, sellers: viewSellers, categories: viewCategories,
       account: viewAccount, consult: viewConsultIn, feedback: viewFeedback, users: viewUsers, settings: viewSettings,
       insights: PAGES.insights, proof: PAGES.proof })[S.view](v);
    document.title = 'PSPA · ' + ({ overview: 'Overview', sellers: 'Seller health', categories: 'Categories', account: 'Account', consult: 'Consult us', feedback: 'Feedback', users: 'Users & access', settings: 'Settings', insights: 'Insights', proof: 'Proof & methods' })[S.view];
    if (window.PSPA_AGENT) window.PSPA_AGENT.mount();
  }
  function filterChips() {
    var c = [D.labelMonth(S.month), S.category || 'All categories'];
    if (S.status !== 'all') c.push({ red: 'Breach', amber: 'At risk', green: 'Healthy' }[S.status]);
    return c.map(e).join(' · ');
  }

  /* ------------------------------------------------------------- overview -- */
  function viewOverview(v) {
    var snap = D.snapshot(S.month, S.category);
    var c = snap.cur, p = snap.prev;
    var dHealthy = p && p.healthy != null && c.healthy != null ? c.healthy - p.healthy : null;
    var gap = c.healthy != null ? c.healthy - CFG.NORTH_STAR_TARGET : null;
    v.innerHTML =
      '<div class="page-title reveal"><div><div class="label">Overview · ' + filterChips() + '</div><h1>Partner health, ' + D.labelMonth(snap.month) + '</h1>' +
        '<p>' + c.sellers + ' sellers scored · pick a vendor in the sidebar to see its own scorecard</p></div></div>' +
      '<section class="north reveal" style="--i:1" aria-label="North star metric"><div>' +
        '<div class="label">North star · Healthy sales share</div><div class="big num">' + pct(c.healthy) + '</div>' +
        '<div>' + deltaPill(dHealthy, 'pts vs ' + (snap.prevMonth ? D.labelMonth(snap.prevMonth) : 'last month')) +
          (gap != null ? '<span class="target">' + (gap >= 0 ? 'Above' : 'Below') + ' the ' + CFG.NORTH_STAR_TARGET + '% target by ' + Math.abs(gap).toFixed(1) + ' pts</span>' : '') + '</div>' +
        '<p class="meaning" style="margin-top:14px">Share of sales from sellers meeting every 3-month standard (defects, late dispatch, negative reviews). Higher is better.</p>' +
      '</div><div class="chart" id="nsChart"></div></section>' +
      '<section class="kpis reveal" style="--i:2" aria-label="Key metrics">' +
        kpi('Sales at risk this month', money(c.atRisk, true), 'From sellers below standard') +
        kpi('Expected at risk next month', snap.expected != null ? money(snap.expected, true) : NA, snap.expected != null ? 'Model forecast' : 'Latest month only') +
        kpi('Sellers meeting standards', pct(c.pass, 0), deltaText(p && p.pass != null ? c.pass - p.pass : null)) +
        kpi('Sellers below standard', String(c.confirmed + c.uncertain), c.confirmed + ' breach · ' + c.uncertain + ' at risk') +
      '</section>' +
      '<section class="section reveal" style="--i:3"><div class="section-h"><div><div class="label">What this means</div><h2>Key insights</h2></div></div>' +
        '<div class="insights">' + snap.insights.map(insightHtml).join('') + '</div></section>' +
      '<section class="section split reveal" style="--i:4">' +
        '<div><div class="section-h"><div><div class="label">Trend</div><h2>Healthy sales vs sellers passing</h2></div><div class="legend"><span><i></i>Healthy sales share</span><span><i class="d"></i>Sellers meeting standards</span></div></div>' +
          '<div class="chart" id="trendChart"></div><p class="fine">Dashed line = ' + CFG.NORTH_STAR_TARGET + '% target.</p></div>' +
        '<div><div class="section-h"><div><div class="label">Act now</div><h2>Top sellers to call</h2></div><a class="btn-text btn" href="#/sellers">See all →</a></div>' +
          '<div id="topList"></div></div>' +
      '</section>';
    var top = snap.actNow.filter(statusOk).slice(0, 6);
    $('#topList').innerHTML = top.length ? '<ul class="plain">' + top.map(function(s) {
      return '<li><button type="button" class="rowbtn" data-sid="' + e(s.fullId) + '"><span class="mono">' + e(s.id) + '</span><span class="status ' + s.status + '">' + e(s.statusLabel) + '</span>' +
        '<span class="muted grow">' + e(s.mainIssue) + '</span><span class="num">' + money(s.gmv3, true) + '</span></button></li>';
    }).join('') + '</ul>' : '<p class="muted">No sellers need action for this filter.</p>';
    $$('#topList [data-sid]').forEach(function(b) { b.addEventListener('click', function() { selectVendor(b.dataset.sid); }); });
    lineChart($('#nsChart'), snap.trend, { h: 170, label: 'Healthy sales share by month', series: [{ key: 'healthy', color: '--chart-1', w: 2.5 }], target: CFG.NORTH_STAR_TARGET, mark: snap.month, axis: false });
    lineChart($('#trendChart'), snap.trend, { h: 240, axis: true, label: 'Healthy sales share and sellers passing by month', series: [{ key: 'healthy', color: '--chart-1', w: 2.2 }, { key: 'pass', color: '--chart-2', dash: true, w: 1.6 }], target: CFG.NORTH_STAR_TARGET, mark: snap.month });
  }
  function statusOk(s) { return S.status === 'all' || s.status === S.status; }
  function insightHtml(ins) {
    return '<article class="insight" data-tone="' + ins.tone + '"><div class="label tag">' + e(ins.tag) + '</div><h3>' + e(ins.title) + '</h3><p>' + e(ins.body).replace('{money}', '<b>' + money(ins.money, true) + '</b>') + '</p></article>';
  }

  /* ------------------------------------------------- vendor scorecard view -- */
  function viewVendor(v) {
    var info = D.sellerIndex().filter(function(x) { return x.fullId === S.vendor; })[0];
    var sv = D.sellerView(S.vendor, S.month);
    if (sv.missing) {
      var last = sv.months[sv.months.length - 1];
      v.innerHTML = '<div class="page-title"><div><div class="label">Vendor scorecard</div><h1 class="mono-h">' + e(info ? info.id : S.vendor.slice(0, 8)) + '</h1>' +
        '<p>This seller was not scored in ' + D.labelMonth(S.month) + '.</p></div></div>' +
        (last ? '<button class="btn btn-primary" id="jump" type="button">Show ' + D.labelMonth(last) + ' instead</button>' : '') +
        ' <button class="btn" id="back" type="button">Back to overview</button>';
      var j = $('#jump'); if (j) j.addEventListener('click', function() { S.month = last; rerender(); });
      $('#back').addEventListener('click', function() { S.vendor = ''; rerender(); });
      return;
    }
    var s = sv.s, d = s.phs3 != null && sv.prev != null ? s.phs3 - sv.prev : null;
    var vsCat = s.phs3 != null && sv.catAvg != null ? s.phs3 - sv.catAvg : null;
    var ins = [
      { tag: 'Next step', tone: s.status === 'green' ? 'good' : s.status === 'red' ? 'bad' : 'warn', title: s.action, body: s.mainIssue === 'No issue' ? 'Meets every standard this month. Protect and grow this partner.' : s.mainIssue + '.' + (s.playbook ? ' ' + s.playbook.replace(/^Focus:\s*/, 'Focus on ') + '.' : '') },
      s.weakest != null ? { tag: 'Weakest area', tone: 'warn', title: s.dimNames[s.weakest] + ': ' + (s.dims[s.weakest] == null ? NA : s.dims[s.weakest].toFixed(0)) + ' vs ' + (s.catDims[s.weakest] == null ? NA : s.catDims[s.weakest].toFixed(0)) + ' for the category', body: 'The biggest gap against similar sellers. Improving this lifts the health score fastest.' } : null,
      { tag: 'Trend', tone: d == null ? 'info' : d >= 0 ? 'good' : 'bad', title: d == null ? 'First scored month' : 'Score ' + (d >= 0 ? 'up ' : 'down ') + Math.abs(d).toFixed(1) + ' pts since ' + D.labelMonth(sv.prevMonth), body: sv.catAvg != null ? 'The category average this month is ' + sv.catAvg.toFixed(0) + '; the pass mark is 50.' : '' },
      { tag: 'Next month', tone: s.risk == null ? 'info' : s.risk >= 50 ? 'bad' : s.risk >= 30 ? 'warn' : 'good', title: s.risk == null ? 'Forecast only for the latest month' : s.risk.toFixed(0) + '% chance of a breach next month', body: s.expected != null ? 'About ' + '{money}' + ' of 3-month sales is at risk if it happens.' : 'Switch to ' + D.labelMonth(D.latest()) + ' to see the forecast.', money: s.expected }
    ].filter(Boolean);
    v.innerHTML =
      '<div class="page-title reveal"><div><div class="label">Vendor scorecard · ' + e(s.category) + ' · ' + D.labelMonth(S.month) + '</div>' +
        '<h1 class="mono-h">' + e(s.id) + ' <span class="status ' + s.status + '" style="font:500 15px var(--sans);vertical-align:middle">' + e(s.statusLabel) + '</span></h1>' +
        '<p>Scorecards below are for this seller only. <button class="btn-text btn" id="clearVendor" type="button">Back to all sellers</button></p>' +
        '<div style="margin-top:10px">' + PV.confBadge(s, true) + (s.why && s.why.length ? '<span class="why"><b>Why flagged:</b> ' + e(s.why.join(' · ')) + '</span>' : '') + '</div></div></div>' +
      '<section class="north reveal" style="--i:1" aria-label="Seller health score"><div>' +
        '<div class="label">Seller health score · 3 months</div><div class="big num">' + (s.phs3 == null ? NA : s.phs3.toFixed(0)) + '<span class="of">/100</span></div>' +
        '<div>' + deltaPill(d, 'pts vs ' + (sv.prevMonth ? D.labelMonth(sv.prevMonth) : 'last month')) +
          (vsCat != null ? '<span class="target">' + (vsCat >= 0 ? vsCat.toFixed(1) + ' above' : Math.abs(vsCat).toFixed(1) + ' below') + ' the category average (' + sv.catAvg.toFixed(0) + ')</span>' : '') + '</div>' +
        '<p class="meaning" style="margin-top:14px">0–100, compared with sellers in the same category. 50 is the pass mark.</p>' +
      '</div><div><div class="legend" style="margin-bottom:6px"><span><i></i>This seller</span><span><i class="d"></i>Category average</span></div><div class="chart" id="vChart"></div></div></section>' +
      '<section class="kpis reveal" style="--i:2" aria-label="Seller metrics">' +
        kpi('3-month sales', money(s.gmv3, true), 'This month: ' + money(s.gmv, true)) +
        kpi('Rank in category', sv.rank ? '#' + sv.rank + '<span class="of"> of ' + sv.of + '</span>' : NA, 'By health score') +
        kpi('Risk of breach next month', s.risk == null ? NA : s.risk.toFixed(0) + '%', s.risk == null ? 'Latest month only' : 'Model forecast') +
        kpi('Expected sales at risk', s.expected == null ? NA : money(s.expected, true), 'Sales × risk') +
      '</section>' +
      '<section class="section reveal" style="--i:3"><div class="section-h"><div><div class="label">What this means</div><h2>Insights for this seller</h2></div></div><div class="insights">' + ins.map(insightHtml).join('') + '</div></section>' +
      '<section class="section split reveal" style="--i:4"><div><div class="section-h"><div><div class="label">Health dimensions</div><h2>Where it stands</h2></div></div>' +
        s.dims.map(function(val, i) {
          return '<div class="dimrow"><span' + (i === s.weakest ? ' style="color:var(--bad)"' : '') + '>' + e(s.dimNames[i]) + '</span><div class="dimbar"><i style="width:' + (val || 0) + '%"></i>' + (s.catDims[i] != null ? '<b style="left:' + s.catDims[i] + '%"></b>' : '') + '</div><span class="num dim">' + (val == null ? NA : val.toFixed(0)) + '</span></div>';
        }).join('') + '<p class="fine">Bar = seller · tick = category average</p></div>' +
        '<div><div class="section-h"><div><div class="label">Same category</div><h2>Other sellers to watch</h2></div></div>' +
        (sv.peers.length ? '<ul class="plain">' + sv.peers.map(function(x) {
          return '<li><button type="button" class="rowbtn" data-sid="' + e(x.fullId) + '"><span class="mono">' + e(x.id) + '</span><span class="status ' + x.status + '">' + e(x.statusLabel) + '</span><span class="muted grow">' + e(x.mainIssue) + '</span><span class="num">' + money(x.gmv3, true) + '</span></button></li>';
        }).join('') + '</ul>' : '<p class="muted">Every other seller in this category meets the standards.</p>') + '</div></section>';
    $('#clearVendor').addEventListener('click', function() { S.vendor = ''; rerender(); });
    $$('.rowbtn[data-sid]', v).forEach(function(b) { b.addEventListener('click', function() { selectVendor(b.dataset.sid); }); });
    lineChart($('#vChart'), sv.history, { h: 190, axis: true, unit: '', label: 'Seller health score vs category average', series: [{ key: 'healthy', color: '--chart-1', w: 2.5 }, { key: 'pass', color: '--chart-2', dash: true, w: 1.5 }], target: 50, mark: S.month,
      tip: function(p) { return D.labelMonth(p.m) + ' · seller ' + (p.healthy == null ? NA : p.healthy.toFixed(0)) + ' · category ' + (p.pass == null ? NA : p.pass.toFixed(0)); } });
  }

  /* ------------------------------------------------- seller health (feed) -- */
  var feed = { rows: [], shown: 0, io: null };
  function viewSellers(v) {
    var all = D.sellersFor(S.month, S.category);
    var rows = all.filter(statusOk);
    rows.sort({
      risk: function(a, b) { return (b.expected || 0) - (a.expected || 0) || (b.gmv3 || 0) - (a.gmv3 || 0); },
      sales: function(a, b) { return (b.gmv3 || 0) - (a.gmv3 || 0); },
      score: function(a, b) { return (a.phs3 == null ? 999 : a.phs3) - (b.phs3 == null ? 999 : b.phs3); }
    }[S.sort]);
    var avg = rows.length ? rows.reduce(function(t, s) { return t + (s.phs3 || 0); }, 0) / rows.length : null;
    var breach = rows.filter(function(s) { return s.status !== 'green'; }).length;
    v.innerHTML =
      '<div class="page-title reveal"><div><div class="label">Seller health · ' + filterChips() + '</div><h1>Every seller, scored</h1>' +
        '<p>Scroll to load more. Click a seller to open its scorecard.</p></div>' +
        '<label class="field" style="min-width:200px"><span>Sort by</span><select class="input" id="sortBy"><option value="risk"' + (S.sort === 'risk' ? ' selected' : '') + '>Expected risk / sales</option><option value="sales"' + (S.sort === 'sales' ? ' selected' : '') + '>3-month sales</option><option value="score"' + (S.sort === 'score' ? ' selected' : '') + '>Lowest health score first</option></select></label></div>' +
      '<section class="kpis reveal" style="--i:1" aria-label="Summary of the filtered sellers">' +
        kpi('Sellers', String(rows.length), rows.length === all.length ? 'Matching the filters' : 'of ' + all.length + ' in view') +
        kpi('Average health score', avg == null ? NA : avg.toFixed(0), 'Pass mark 50') +
        kpi('Below standard', String(breach), rows.length ? (breach / rows.length * 100).toFixed(0) + '% of these sellers' : '') +
        kpi('3-month sales', money(rows.reduce(function(t, s) { return t + (s.gmv3 || 0); }, 0), true), 'Of these sellers') +
      '</section>' +
      '<section class="section" style="margin-top:24px"><ul class="feed" id="feed" aria-live="polite"></ul><div id="sentinel" class="sentinel"></div><p class="fine center" id="feedEnd"></p></section>';
    $('#sortBy').addEventListener('change', function() { S.sort = this.value; renderView(); });
    feed.rows = rows; feed.shown = 0;
    if (feed.io) feed.io.disconnect();
    appendFeed();
    if ('IntersectionObserver' in window) {
      feed.io = new IntersectionObserver(function(entries) { if (entries[0].isIntersecting) appendFeed(); }, { rootMargin: '600px 0px' });
      feed.io.observe($('#sentinel'));
    } else { $('#feedEnd').innerHTML = '<button class="btn" id="moreBtn">Load more</button>'; $('#moreBtn').addEventListener('click', appendFeed); }
  }
  // Backup trigger for endless scroll (older browsers / throttled observers).
  window.addEventListener('scroll', function() {
    var sen = document.getElementById('sentinel');
    if (sen && S.view === 'sellers' && feed.shown < feed.rows.length && sen.getBoundingClientRect().top < window.innerHeight + 600) appendFeed();
  }, { passive: true });
  function appendFeed() {
    var ul = $('#feed'); if (!ul) return;
    var next = feed.rows.slice(feed.shown, feed.shown + 24);
    ul.insertAdjacentHTML('beforeend', next.map(function(s, i) {
      var sc = s.phs3 == null ? 0 : s.phs3;
      return '<li class="feed-item reveal" style="--i:' + Math.min(i, 8) + '"><button type="button" data-sid="' + e(s.fullId) + '">' +
        '<span class="fi-id"><span class="mono">' + e(s.id) + '</span><span class="dim">' + e(s.category) + '</span></span>' +
        '<span class="fi-score"><span class="num">' + (s.phs3 == null ? NA : s.phs3.toFixed(0)) + '</span><span class="scorebar"><i style="width:' + sc + '%;--c:' + (sc >= 50 ? 'var(--good)' : sc >= 40 ? 'var(--warn)' : 'var(--bad)') + '"></i><b></b></span></span>' +
        '<span class="status ' + s.status + '">' + e(s.statusLabel) + '</span>' +
        '<span class="fi-issue muted">' + e(s.mainIssue) + '</span>' +
        '<span class="fi-act">' + e(s.action) + '</span>' +
        '<span class="fi-money num">' + money(s.gmv3, true) + (s.risk != null ? '<span class="dim"> · ' + s.risk.toFixed(0) + '% risk</span>' : '') + '</span></button></li>';
    }).join(''));
    feed.shown += next.length;
    $$('#feed [data-sid]').forEach(function(b) { if (!b._w) { b._w = 1; b.addEventListener('click', function() { selectVendor(b.dataset.sid); }); } });
    var end = $('#feedEnd');
    if (end) end.textContent = feed.rows.length ? (feed.shown >= feed.rows.length ? 'All ' + feed.rows.length + ' sellers loaded.' : 'Showing ' + feed.shown + ' of ' + feed.rows.length + '…') : 'No sellers match these filters.';
    if (feed.shown >= feed.rows.length && feed.io) feed.io.disconnect();
  }

  /* ------------------------------------------------------------ categories -- */
  function viewCategories(v) {
    var snap = D.snapshot(S.month, '');
    var cats = snap.categories.slice().sort(function(a, b) { return b.salesInBreach - a.salesInBreach; });
    v.innerHTML = '<div class="page-title reveal"><div><div class="label">Categories · ' + D.labelMonth(S.month) + '</div><h1>Where risk sits</h1><p>Click a category to filter every tab by it.</p></div></div>' +
      '<div class="table-wrap reveal" style="--i:1"><table class="table"><thead><tr><th>Category</th><th class="r">Sellers</th><th class="r">Healthy sales</th><th class="r">Passing</th><th class="r">Below standard</th><th class="r">Sales in breach</th><th class="r">Avg score</th></tr></thead><tbody>' +
      cats.map(function(x) {
        var col = x.pass < 80 ? 'var(--bad)' : x.pass < 90 ? 'var(--warn)' : 'var(--good)';
        return '<tr class="click' + (x.name === S.category ? ' sel' : '') + '" data-cat="' + e(x.name) + '" tabindex="0"><td>' + e(x.name) + '</td><td class="r num">' + x.sellers + '</td><td class="r num">' + pct(x.healthy) + '</td>' +
          '<td class="r num"><span class="minibar" style="--c:' + col + '"><i style="width:' + x.pass + '%"></i></span>' + pct(x.pass, 0) + '</td><td class="r num">' + x.breaches + '</td><td class="r num">' + money(x.salesInBreach, true) + '</td><td class="r num">' + (D.catAvg(S.month, x.name) || 0).toFixed(0) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
    $$('[data-cat]', v).forEach(function(r) {
      var go = function() { S.category = r.dataset.cat === S.category ? '' : r.dataset.cat; S.vendor = ''; location.hash = '#/overview'; };
      r.addEventListener('click', go); r.addEventListener('keydown', function(ev) { if (ev.key === 'Enter') go(); });
    });
  }

  /* ------------------------------------------------ users & access (admin) -- */
  var ROLE_OPTS = [['exec', 'Executive / VP'], ['partner', 'Partner manager'], ['procurement', 'Procurement lead']];
  function roleSelect(cur, email) {
    return '<select class="input input-sm" data-role-for="' + e(email) + '" aria-label="Role for ' + e(email) + '">' + ROLE_OPTS.map(function(o) { return '<option value="' + o[0] + '"' + (o[0] === cur ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>';
  }
  function viewUsers(v) {
    if (!isOwner()) { location.hash = '#/overview'; return; }
    v.innerHTML = '<div class="page-title reveal"><div><div class="label">Admin · site owner only</div><h1>Users &amp; access</h1>' +
      '<p>See who has access, approve waiting requests and change the one view each person can open. Changes are saved to the private access list.</p></div>' +
      '<button class="btn" id="usersReload" type="button">Refresh</button></div><div id="usersBox" class="reveal" style="--i:1"><p class="muted">Loading users…</p></div>';
    $('#usersReload').addEventListener('click', function() { loadUsers(); });
    loadUsers();
  }
  async function loadUsers() {
    var box = $('#usersBox'); if (!box) return;
    if (CFG.DEMO_MODE || !API.configured()) { box.innerHTML = '<p class="na-block">Data not available: the backend isn’t connected yet, so the user list can’t be shown. See backend/SETUP.md.</p>'; return; }
    var r = await API.api('admin.list');
    if (!r.ok) { box.innerHTML = '<p class="na-block">Data not available: ' + e(r.error === 'forbidden' ? 'only the site owner (admin) can manage users.' : 'the user list could not be loaded.') + '</p>'; return; }
    var pending = r.requests.filter(function(q) { return /^pending/i.test(q.status || 'Pending'); });
    var fmt = function(d) { return d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Need more info'; };
    box.innerHTML =
      '<section class="section" style="margin-top:0"><div class="section-h"><div><div class="label">Waiting for you</div><h2>Access requests <span class="count">' + pending.length + '</span></h2></div></div>' +
        (pending.length ? '<div class="table-wrap"><table class="table"><thead><tr><th>Name</th><th>Email</th><th>Company</th><th>Role</th><th>Wants to know</th><th>Asked on</th><th></th></tr></thead><tbody>' +
          pending.map(function(q) {
            return '<tr><td>' + e(q.name || 'Need more info') + '</td><td class="mono">' + e(q.email) + '</td><td>' + e(q.company || 'Need more info') + '</td><td>' + roleSelect(q.requested_role, q.email) + '</td>' +
              '<td class="muted">' + e(q.interest || 'Need more info') + (q.message ? '<br><span class="fine">' + e(String(q.message).slice(0, 140)) + '</span>' : '') + '</td><td>' + fmt(q.timestamp) + '</td>' +
              '<td class="actions"><button class="btn btn-primary btn-sm" data-act="Approved" data-email="' + e(q.email) + '" type="button">Approve</button><button class="btn btn-sm" data-act="Rejected" data-email="' + e(q.email) + '" type="button">Reject</button></td></tr>';
          }).join('') + '</tbody></table></div>' : '<p class="muted">No requests waiting. New users who ask for access appear here.</p>') + '</section>' +
      '<section class="section"><div class="section-h"><div><div class="label">Allow-list</div><h2>People with access <span class="count">' + r.allow.length + '</span></h2></div></div>' +
        (r.allow.length ? '<div class="table-wrap"><table class="table"><thead><tr><th>Email</th><th>Name</th><th>Role</th><th>Status</th><th>Added</th><th></th></tr></thead><tbody>' +
          r.allow.map(function(a) {
            var on = /^approved/i.test(a.status || 'Approved'), me = String(a.email).toLowerCase() === S.user;
            return '<tr><td class="mono">' + e(a.email) + (me ? ' <span class="dim">(you)</span>' : '') + '</td><td>' + e(a.name || 'Need more info') + '</td><td>' + roleSelect(a.role, a.email) + '</td>' +
              '<td><span class="status ' + (on ? 'green' : 'red') + '">' + (on ? 'Approved' : 'Blocked') + '</span></td><td>' + fmt(a.added_on) + '</td>' +
              '<td class="actions"><button class="btn btn-sm" data-act="save" data-email="' + e(a.email) + '" type="button">Save role</button>' +
              (me ? '' : '<button class="btn btn-sm" data-act="' + (on ? 'Blocked' : 'Approved') + '" data-email="' + e(a.email) + '" type="button">' + (on ? 'Remove access' : 'Restore') + '</button>') + '</td></tr>';
          }).join('') + '</tbody></table></div>' : '<p class="muted">Data not available: nobody is on the allow-list yet.</p>') +
        '<p class="fine">Executive / VP sees every dashboard view. Partner manager and Procurement lead see their own view, Insights and Proof &amp; methods. Only you (the admin in ADMIN_EMAILS) can open this page.</p></section>';
    $$('[data-act]', box).forEach(function(b) {
      b.addEventListener('click', async function() {
        var email = b.dataset.email, sel = $('[data-role-for="' + email.replace(/"/g, '') + '"]', box);
        var payload = { email: email, role: sel ? sel.value : undefined };
        if (b.dataset.act !== 'save') payload.status = b.dataset.act;
        b.disabled = true; b.textContent = 'Saving…';
        var res = await API.api('admin.update', payload);
        toast(res.ok ? 'Saved' : 'Could not save: ' + (res.error || 'error'));
        loadUsers();
      });
    });
  }

  /* ------------------------------------------------------------- settings -- */
  function viewSettings(v) {
    var w = D.weights(), dw = D.defaultWeights(), custom = w.join() !== dw.join();
    v.innerHTML = '<div class="page-title reveal"><div><div class="label">Settings</div><h1>Settings</h1><p>Saved on this device. For light / dark, use the 🌙 button in the top-right corner.</p></div></div>' +
      '<div class="narrow stack reveal" style="--i:1">' +
        '<div class="setrow"><div><b>Currency</b><p class="fine">Data is in Brazilian reais, shown as ₹ or $ (' + e(CFG.RATES_NOTE) + ').</p></div>' +
          '<div class="seg" role="group" aria-label="Currency"><button type="button" data-cur-set="INR" aria-pressed="' + (S.currency === 'INR') + '">₹ INR</button><button type="button" data-cur-set="USD" aria-pressed="' + (S.currency === 'USD') + '">$ USD</button></div></div>' +
        '<div class="setrow"><div><b>Health score weights</b><p class="fine">' + (custom ? 'Custom: ' + w.join(' / ') : 'Engine defaults: ' + dw.join(' / ')) + ' (customer experience / fulfilment / speed / price / consistency). Change them on the Overview with “Test different PHS priorities”.</p></div>' +
          (custom ? '<button class="btn" id="wResetSet" type="button">Reset</button>' : '<a class="btn" href="#/overview">Open Overview</a>') + '</div>' +
        '<div class="setrow"><div><b>Signed in as</b><p class="fine">' + e(S.user) + ' · ' + e(roleLabel()) + '</p></div><a class="btn" href="#/account">Account</a></div>' +
      '</div>';
    $$('[data-cur-set]', v).forEach(function(b) { b.addEventListener('click', function() { S.currency = b.dataset.curSet; store.set('currency', S.currency); rerender(); }); });
    var wr = $('#wResetSet'); if (wr) wr.addEventListener('click', function() { D.setWeights(dw); store.set('weights', null); rerender(); toast('Weights reset to engine defaults'); });
  }

  /* -------------------------------------------------- account / support ---- */
  function viewAccount(v) {
    v.innerHTML = '<div class="page-title reveal"><div><div class="label">Account</div><h1>Your account</h1></div></div>' +
      '<div class="narrow stack reveal" style="--i:1">' +
        '<div class="facts"><div><div class="label">Signed in as</div><div class="v" style="font-size:20px;word-break:break-all">' + e(S.user) + '</div></div>' +
        '<div><div class="label">Access</div><div class="v" style="font-size:20px">' + e(roleLabel()) + '</div></div>' +
        '<div><div class="label">Default currency</div><div class="v" style="font-size:20px">' + (S.currency === 'INR' ? '₹ Rupees' : '$ US dollars') + '</div></div>' +
        '<div><div class="label">Theme</div><div class="v" style="font-size:20px">' + (theme() === 'dark' ? 'Dark' : 'Light') + '</div></div></div>' +
        '<p class="muted" style="margin:0">Currency and theme can be changed in the sidebar and are remembered on this device.</p>' +
        '<div class="row"><button class="btn btn-primary" id="signOut2" type="button">Sign out</button><a class="btn" href="#/feedback">Send feedback</a></div></div>';
    $('#signOut2').addEventListener('click', signOut);
  }
  function roleLabel() { return ({ exec: 'Executive / VP', partner: 'Partner manager', procurement: 'Procurement lead' }[S.role] || 'Viewer') + (isOwner() ? ' · admin' : ''); }
  function signOut() {
    S.user = ''; S.role = ''; S.owner = false; S.vendor = ''; store.set('user', null); API.setSession('');
    if (window.PSPA_AGENT) window.PSPA_AGENT.unmount();
    app.innerHTML = ''; location.hash = '#/signin';
  }
  window.addEventListener('pspa:signedout', function() { if (S.user) { toast('Your session ended. Please sign in again.'); signOut(); } });

  function viewConsultIn(v) {
    v.innerHTML = '<div class="page-title reveal"><div><div class="label">Consult us</div><h1>Talk to the team</h1><p>Ask for a walkthrough, a new data source or a custom view.</p></div></div>' +
      '<form id="ciForm" class="narrow stack reveal" style="--i:1" novalidate>' +
        '<label class="field"><span>Topic</span><select class="input" name="interest"><option>Walkthrough of my sellers</option><option>Add my own data</option><option>Custom metric or view</option><option>Something else</option></select></label>' +
        '<label class="field"><span>Message</span><textarea class="input" name="message" required maxlength="1500"></textarea></label>' +
        '<div class="error" id="ciErr" role="alert"></div><div class="row"><button class="btn btn-primary" type="submit">Send</button></div></form>';
    $('#ciForm').addEventListener('submit', async function(ev) {
      ev.preventDefault();
      var f = ev.target, data = { kind: 'consult', email: S.user, interest: f.interest.value, message: f.message.value.trim() };
      if (!data.message) { $('#ciErr').textContent = 'Please write a short message.'; f.message.classList.add('invalid'); return; }
      showSent(v, await sendForm({ kind: 'consult', topic: data.interest, message: data.message }), 'Consult us');
    });
  }
  function viewFeedback(v) {
    v.innerHTML = '<div class="page-title reveal"><div><div class="label">Feedback</div><h1>How is the dashboard?</h1><p>Tell us what helps and what is missing.</p></div></div>' +
      '<form id="fbForm" class="narrow stack reveal" style="--i:1" novalidate>' +
        '<div class="field"><span>How useful is it?</span><div class="seg" role="radiogroup" aria-label="Rating" id="rating">' + [1, 2, 3, 4, 5].map(function(n) { return '<button type="button" role="radio" aria-checked="false" aria-pressed="false" data-r="' + n + '">' + n + '</button>'; }).join('') + '</div><span class="fine">1 = not useful · 5 = very useful</span></div>' +
        '<label class="field"><span>What should we improve?</span><textarea class="input" name="message" maxlength="1500"></textarea></label>' +
        '<div class="error" id="fbErr" role="alert"></div><div class="row"><button class="btn btn-primary" type="submit">Send feedback</button></div></form>';
    var rating = 0;
    $$('#rating [data-r]').forEach(function(b) { b.addEventListener('click', function() { rating = +b.dataset.r; $$('#rating [data-r]').forEach(function(x) { var on = +x.dataset.r === rating; x.setAttribute('aria-pressed', on); x.setAttribute('aria-checked', on); }); }); });
    $('#fbForm').addEventListener('submit', async function(ev) {
      ev.preventDefault();
      if (!rating) { $('#fbErr').textContent = 'Please choose a rating from 1 to 5.'; return; }
      showSent(v, await sendForm({ kind: 'feedback', rating: rating, message: ev.target.message.value.trim() }), 'Feedback');
    });
  }
  /** Consult + feedback are stored privately by the backend (Firestore). */
  async function sendForm(data) {
    if (CFG.DEMO_MODE || !API.configured()) return 'unconfigured';
    var r = await API.api('feedback', data);
    return r.ok ? 'sent' : 'failed';
  }
  function showSent(v, result, label) {
    var m = { sent: ['Thank you.', 'Sent. We will reply to ' + e(S.user) + '.'], mail: ['Almost done.', 'Your email app opened with the message filled in. Press send there.'],
      failed: ['That didn’t go through.', 'Please try again in a minute.'], unconfigured: ['Thank you.', 'Messages aren’t switched on yet, so nothing was sent. The site owner needs to connect the backend.'] }[result];
    v.innerHTML = '<div class="narrow stack reveal"><div class="label">' + e(label) + '</div><div class="done-mark">' + (result === 'failed' ? '×' : '✓') + '</div><h1 style="font:400 40px/1 var(--serif);margin:0">' + m[0] + '</h1><p class="muted" style="margin:0">' + m[1] + '</p>' +
      '<div class="row"><a class="btn" href="#/overview">Back to overview</a></div></div>';
  }

  /* --------------------------------------------------------------- shared -- */
  function kpi(label, value, sub) { return '<div class="kpi"><div class="label">' + e(label) + '</div><div class="v' + (String(value).indexOf(NA) >= 0 ? ' na' : '') + '">' + value + '</div><div class="s">' + e(sub) + '</div></div>'; }
  function deltaPill(d, suffix) {
    if (d == null) return '<span class="pill flat">No earlier month</span>';
    var k = Math.abs(d) < 0.05 ? 'flat' : d > 0 ? 'up' : 'down';
    return '<span class="pill ' + k + '">' + (d > 0 ? '▲' : d < 0 ? '▼' : '•') + ' ' + Math.abs(d).toFixed(1) + ' ' + e(suffix) + '</span>';
  }
  function deltaText(d) { return d == null ? 'Share of scored sellers' : (d >= 0 ? '▲ ' : '▼ ') + Math.abs(d).toFixed(1) + ' pts vs last month'; }

  /* -------------------------------------------------------------- charts -- */
  function css(v) { return getComputedStyle(document.documentElement).getPropertyValue(v).trim(); }
  /** Chart colours: one softer, stakeholder-friendly palette (see --viz-* in app.css). */
  var VIZ = { '--chart-1': '--viz-1', '--chart-2': '--viz-2', '--accent': '--viz-neg', '--good': '--viz-pos', '--bad': '--viz-neg', '--warn': '--viz-warn', '--info': '--viz-info', '--band': '--viz-band', '--target': '--viz-target' };
  function vz(v) { return css(VIZ[v] || v); }
  /** Empty chart frame (axes + message) so a chart never disappears. */
  function emptyChart(node, h, msg) {
    if (!node) return;
    var W = Math.max(320, node.clientWidth || 600), H = h || 220;
    node.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + e(msg) + '">' +
      [0.25, 0.5, 0.75].map(function(f) { return '<line class="grid" x1="36" x2="' + (W - 8) + '" y1="' + (H * f) + '" y2="' + (H * f) + '"/>'; }).join('') +
      '<line x1="36" x2="36" y1="10" y2="' + (H - 26) + '" stroke="' + css('--rule-strong') + '"/><line x1="36" x2="' + (W - 8) + '" y1="' + (H - 26) + '" y2="' + (H - 26) + '" stroke="' + css('--rule-strong') + '"/>' +
      '<text x="' + (W / 2) + '" y="' + (H / 2) + '" text-anchor="middle" class="na-text">' + e(msg) + '</text></svg>';
  }
  function lineChart(node, pts, opts) {
    if (!node) return;
    var nOk = 0; opts.series.forEach(function(se) { pts.forEach(function(p) { if (p[se.key] != null && !isNaN(p[se.key])) nOk++; }); });
    if (nOk < 2) { emptyChart(node, opts.h, 'Data not available for this ' + (opts.axis ? 'period' : 'month') + '.'); return; }
    var W = Math.max(320, node.clientWidth || 600), H = opts.h || 220, P = { l: opts.axis ? 36 : 4, r: 8, t: 10, b: opts.axis ? 26 : 6 };
    var vals = []; opts.series.forEach(function(s) { pts.forEach(function(p) { if (p[s.key] != null) vals.push(p[s.key]); }); });
    if (opts.target != null) vals.push(opts.target);
    var lo = Math.floor(Math.min.apply(null, vals) / 10) * 10, hi = Math.min(100, Math.ceil(Math.max.apply(null, vals) / 10) * 10);
    if (hi - lo < 20) lo = Math.max(0, hi - 20);
    var x = function(i) { return P.l + i * (W - P.l - P.r) / Math.max(1, pts.length - 1); };
    var y = function(v) { return H - P.b - (v - lo) / (hi - lo) * (H - P.t - P.b); };
    var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + e(opts.label) + '">';
    var y18 = pts.map(function(p) { return p.m; }).indexOf('2018-01');
    if (opts.axis && y18 > 0) s += '<rect x="' + x(y18) + '" y="' + P.t + '" width="' + (x(pts.length - 1) - x(y18)) + '" height="' + (H - P.t - P.b) + '" fill="' + vz('--band') + '"/>';
    if (opts.axis) for (var k = 0; k <= 4; k++) { var v = lo + (hi - lo) * k / 4; s += '<line class="grid" x1="' + P.l + '" x2="' + (W - P.r) + '" y1="' + y(v) + '" y2="' + y(v) + '"/><text x="' + (P.l - 6) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + Math.round(v) + (opts.unit == null ? '%' : opts.unit) + '</text>'; }
    if (opts.axis) { var step = Math.ceil(pts.length / 8); pts.forEach(function(p, i) { if (i % step === 0 || i === pts.length - 1) s += '<text x="' + x(i) + '" y="' + (H - 6) + '" text-anchor="middle">' + D.labelMonth(p.m).replace(' 20', ' ’') + '</text>'; }); }
    if (opts.target != null) s += '<line x1="' + P.l + '" x2="' + (W - P.r) + '" y1="' + y(opts.target) + '" y2="' + y(opts.target) + '" stroke="' + vz('--target') + '" stroke-dasharray="5 4" stroke-width="1"/>';
    var mi = pts.map(function(p) { return p.m; }).indexOf(opts.mark);
    if (mi >= 0) s += '<line x1="' + x(mi) + '" x2="' + x(mi) + '" y1="' + P.t + '" y2="' + (H - P.b) + '" stroke="' + vz('--ink-3') + '" stroke-width="1"/>';
    opts.series.forEach(function(se) {
      var p2 = []; pts.forEach(function(p, i) { if (p[se.key] != null) p2.push([x(i), y(p[se.key])]); });
      if (p2.length < 2) return;
      var d = 'M' + p2.map(function(q) { return q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join(' L'), len = 0;
      for (var j = 1; j < p2.length; j++) len += Math.hypot(p2[j][0] - p2[j - 1][0], p2[j][1] - p2[j - 1][1]);
      s += '<path class="' + (se.dash ? '' : 'draw') + '" style="--len:' + Math.ceil(len + 2) + '" d="' + d + '" fill="none" stroke="' + vz(se.color) + '" stroke-width="' + (se.w || 2) + '"' + (se.dash ? ' stroke-dasharray="5 4"' : '') + ' stroke-linejoin="round" stroke-linecap="round"/>';
    });
    if (mi >= 0 && opts.series[0] && pts[mi][opts.series[0].key] != null) s += '<circle cx="' + x(mi) + '" cy="' + y(pts[mi][opts.series[0].key]) + '" r="4.5" fill="' + vz('--accent') + '" stroke="' + vz('--bg') + '" stroke-width="2"/>';
    // Hover targets
    if (opts.axis) pts.forEach(function(p, i) {
      s += '<rect x="' + (x(i) - (W / pts.length) / 2) + '" y="' + P.t + '" width="' + (W / pts.length) + '" height="' + (H - P.t - P.b) + '" fill="transparent" data-tip="' + e(opts.tip ? opts.tip(p) : D.labelMonth(p.m) + ' · healthy ' + pct(p.healthy) + ' · passing ' + pct(p.pass)) + '"/>';
    });
    node.innerHTML = s + '</svg>';
    bindTips(node);
  }
  var tipEl;
  function bindTips(root) {
    $$('[data-tip]', root).forEach(function(n) {
      n.addEventListener('pointerenter', function(ev) { if (!tipEl) { tipEl = document.createElement('div'); tipEl.className = 'tip'; document.body.appendChild(tipEl); } tipEl.textContent = n.getAttribute('data-tip'); tipEl.classList.add('on'); move(ev); });
      n.addEventListener('pointermove', move);
      n.addEventListener('pointerleave', function() { if (tipEl) tipEl.classList.remove('on'); });
    });
    function move(ev) { if (!tipEl) return; var w = tipEl.offsetWidth; tipEl.style.left = Math.min(ev.clientX + 12, window.innerWidth - w - 8) + 'px'; tipEl.style.top = (ev.clientY + 14) + 'px'; }
  }
  function northChart(snap) {
    lineChart($('#nsChart'), snap.trend, { h: 170, label: 'Healthy sales share by month', series: [{ key: 'healthy', color: '--chart-1', w: 2.5 }], target: CFG.NORTH_STAR_TARGET, mark: snap.month, axis: false });
  }
  function trendChart(snap) {
    lineChart($('#trendChart'), snap.trend, { h: 260, axis: true, label: 'Healthy sales share and sellers meeting standards by month',
      series: [{ key: 'healthy', color: '--chart-1', w: 2.2 }, { key: 'pass', color: '--chart-2', dash: true, w: 1.6 }], target: CFG.NORTH_STAR_TARGET, mark: snap.month });
  }

  /* -------------------------------------------------------------- drawer -- */
  function openDrawer(html) {
    var dr = $('#drawer'); dr.innerHTML = html;
    $('#scrim').classList.add('open'); requestAnimationFrame(function() { dr.classList.add('open'); });
    var close = $('[data-close]', dr); if (close) { close.addEventListener('click', closeDrawer); setTimeout(function() { close.focus(); }, 50); }
  }
  function closeDrawer() { var dr = $('#drawer'); if (!dr) return; dr.classList.remove('open'); $('#scrim').classList.remove('open'); }
  function openSeller(id, m) {
    var s = D.sellerDetail(id, m); if (!s) return;
    var hist = s.history.map(function(h) { return { m: h.m, healthy: h.v }; });
    openDrawer('<div class="drawer-h"><div style="flex:1"><div class="label">Seller · ' + e(s.category) + '</div><h2 id="drTitle" class="mono" style="font-family:var(--mono);font-size:24px">' + e(s.id) + '</h2>' +
        '<span class="status ' + s.status + '">' + e(s.statusLabel) + '</span></div><button class="btn btn-text" data-close type="button">Close ✕</button></div>' +
      '<div class="drawer-b">' +
        '<div class="note"><b>Next step: ' + e(s.action) + '.</b> ' + e(s.mainIssue === 'No issue' ? 'Meets every standard this month.' : s.mainIssue + '.') + (s.playbook ? ' ' + e(s.playbook.replace(/^Focus:\s*/, 'Focus on ')) + '.' : '') + '</div>' +
        '<div class="facts">' +
          '<div><div class="label">Health score (3 months)</div><div class="v">' + (s.phs3 == null ? NA : s.phs3.toFixed(0)) + '<span class="dim" style="font-size:16px"> / 100</span></div></div>' +
          '<div><div class="label">3-month sales</div><div class="v">' + money(s.gmv3, true) + '</div></div>' +
          '<div><div class="label">Risk of breach next month</div><div class="v">' + (s.risk == null ? NA : s.risk.toFixed(0) + '%') + '</div></div>' +
          '<div><div class="label">Expected sales at risk</div><div class="v">' + (s.expected == null ? NA : money(s.expected, true)) + '</div></div>' +
        '</div>' +
        '<div><div class="label" style="margin-bottom:8px">Five health dimensions · bar = seller, tick = category average</div>' +
          s.dims.map(function(v, i) {
            return '<div class="dimrow"><span' + (i === s.weakest ? ' style="color:var(--bad)"' : '') + '>' + e(s.dimNames[i]) + '</span><div class="dimbar"><i style="width:' + (v || 0) + '%"></i>' + (s.catDims[i] != null ? '<b style="left:' + s.catDims[i] + '%"></b>' : '') + '</div><span class="num dim">' + (v == null ? NA : v.toFixed(0)) + '</span></div>';
          }).join('') + '</div>' +
        (hist.length > 1 ? '<div><div class="label" style="margin-bottom:8px">Health score history · dashed = pass mark 50</div><div class="chart" id="drChart"></div></div>' : '') +
      '</div>');
    if (hist.length > 1) lineChart($('#drChart'), hist, { h: 150, axis: true, label: 'Seller health score history', series: [{ key: 'healthy', color: '--chart-1', w: 2 }], target: 50, mark: m, unit: '', tip: function(p) { return D.labelMonth(p.m) + ' · score ' + (p.healthy == null ? NA : p.healthy.toFixed(0)); } });
  }
  function openAsk() {
    openDrawer('<div class="drawer-h"><div style="flex:1"><div class="label"><span class="emo">✨</span> Coming soon</div><h2 id="drTitle">Ask AI</h2></div><button class="btn btn-text" data-close type="button">Close ✕</button></div>' +
      '<div class="drawer-b"><p style="margin:0">Soon you will be able to ask questions in plain language, such as:</p>' +
      '<ul style="margin:0;padding-left:18px;line-height:1.9"><li>Which sellers put the most revenue at risk next month?</li><li>Why is Home, Furniture &amp; Appliances below standard?</li><li>Draft a coaching note for seller 1025f0e2.</li></ul>' +
      '<p class="fine" style="margin:0">AI answers are not switched on for this public site yet.</p></div>');
  }

  /* --------------------------------------------------------------- router -- */
  function setPersona(id) {
    if (!isAdmin()) id = S.role;
    S.persona = id; store.set('persona', id); S.vendor = ''; S.tile = ''; S.callAll = false;
    if (S.view !== 'overview') { location.hash = '#/overview'; return; }
    rerender(); window.scrollTo({ top: 0 });
  }
  var PV = window.PSPA_PERSONAS({
    D: D, CFG: CFG, S: S, store: store, NA: NA, isAdmin: isAdmin, e: e, $: $, $$: $$, pct: pct, money: money, kpi: kpi, css: vz, toast: toast,
    lineChart: lineChart, emptyChart: emptyChart, bindTips: bindTips, openDrawer: openDrawer, closeDrawer: closeDrawer,
    selectVendor: selectVendor, rerender: rerender, renderView: renderView, setPersona: setPersona
  });
  var PAGES = window.PSPA_PAGES({ D: D, CFG: CFG, S: S, NA: NA, isAdmin: isAdmin, e: e, $: $, $$: $$, pct: pct, kpi: kpi, css: vz, bindTips: bindTips, openCard: PV.openCard, stellaSummary: PV.stellaSummary, emptyChart: emptyChart });
  if (window.PSPA_AGENT) window.PSPA_AGENT.init(function() {
    return { user: S.user, name: S.name, role: S.role, view: S.view, month: S.month, category: S.category, seller: S.vendor || S.focus || '', persona: S.persona, currency: S.currency };
  });
  var APP_VIEWS = ['overview', 'sellers', 'categories', 'account', 'consult', 'feedback', 'users', 'settings', 'insights', 'proof'];
  function route() {
    var h = location.hash.replace(/^#\/?/, '');
    if (h === 'dashboard') h = 'overview';
    var L = window.PSPA_LANDING;
    // Landing (scroll story) comes first for visitors; signed-in users can reopen it at #/welcome.
    if (L && (h === 'welcome' || (!h && !S.user))) { stopSplash(); document.body.classList.remove('nav-open'); L.mount(app); document.title = 'PSPA · Ten thousand years of sellers'; return; }
    if (L) L.destroy();
    if (h === 'consult' && !S.user) { viewConsult(); return; }
    if (APP_VIEWS.indexOf(h) >= 0) { viewApp(h); return; }
    if (S.user && !h) { location.hash = '#/overview'; return; }
    viewSignIn();
  }
  window.addEventListener('hashchange', route);
  route();
})();
