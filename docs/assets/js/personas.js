/*
  PSPA persona views. The Overview is curated for one of three people:
    exec        VP / Executive          "How is our seller base doing?"
    partner     Vendor / Partner manager "Who do I call this week, and why?"
    procurement Procurement lead         "Who should we renegotiate with or replace?"
  Plus shared controls: persona switch, category, PHS weight sliders,
  3-month standards popup, seller summary card, "Behind the numbers".
  app.js calls window.PSPA_PERSONAS(UI) with its helpers.
*/
window.PSPA_PERSONAS = function(UI) {
  var NA = UI.NA || 'Data not available';
  var D = UI.D, CFG = UI.CFG, S = UI.S, e = UI.e, $ = UI.$, $$ = UI.$$, pct = UI.pct, money = UI.money, kpi = UI.kpi, css = UI.css;

  var PERSONAS = [
    { id: 'exec', short: 'Executive', label: 'VP / Executive', q: 'How is our seller base doing?' },
    { id: 'partner', short: 'Partner manager', label: 'Vendor / Partner manager', q: 'Who do I call this week, and why?' },
    { id: 'procurement', short: 'Procurement', label: 'Procurement lead', q: 'Who should we renegotiate with or replace?' }
  ];
  var TILES = {
    protect: { name: 'Protect', tone: 'good', what: 'Healthy, high-value. Keep them happy.' },
    grow: { name: 'Grow', tone: 'info', what: 'Healthy, smaller. Help them sell more.' },
    fix: { name: 'Fix now', tone: 'bad', what: 'Breaking a rule with big sales at stake.' },
    replace: { name: 'Replace / Review', tone: 'warn', what: 'Weak and low value. Review the contract.' },
    coach: { name: 'Coach', tone: 'info', what: 'Passing the rules, PHS under 50.' }
  };
  var NEXT = {
    protect: 'Keep terms steady and feature them in promotions.',
    grow: 'Offer growth support: more listings and visibility.',
    fix: 'Call this week and agree a fix for the main issue.',
    replace: 'Review the contract and line up a backup seller.',
    coach: 'Coach on the weakest area before it becomes a breach.'
  };
  function persona() { return PERSONAS.filter(function(p) { return p.id === S.persona; })[0] || PERSONAS[0]; }
  function score(v) { return v == null ? NA : v.toFixed(0); }
  function opsNote(P) { return P.hasOps ? '' : '<p class="na-block">Data not available for ' + D.labelMonth(P.month) + ': shipping, courier and review rates exist for ' + D.labelMonth(P.opsMonth) + ' only.</p>'; }

  /* ------------------------------------------------------------ toolbar -- */
  function toolbar() {
    var w = D.weights(), names = D.dimNames;
    return '<div class="ptools reveal" style="--i:1">' +
      (UI.isAdmin() ? '<div class="seg" role="group" aria-label="View as">' + PERSONAS.map(function(p) {
        return '<button type="button" data-persona="' + p.id + '" aria-pressed="' + (S.persona === p.id) + '">' + e(p.short) + '</button>'; }).join('') + '</div>' : '') +
      '<label class="ptools-cat"><span class="label">Category</span><select class="input" id="pCat"><option value="">All categories</option>' +
        D.categories().map(function(c) { return '<option' + (c === S.category ? ' selected' : '') + '>' + e(c) + '</option>'; }).join('') + '</select></label>' +
      '<button type="button" class="btn btn-text" id="wToggle" aria-expanded="' + !!S.weightsOpen + '" aria-controls="wPanel">' + (S.weightsOpen ? '▾' : '▸') + ' Test different PHS priorities' + (D.weights().join() === D.defaultWeights().join() ? '' : ' <span class="tag-on">custom</span>') + '</button>' +
      '<button type="button" class="btn btn-text" id="stdInfo" aria-haspopup="dialog"><span class="info-i" aria-hidden="true">i</span> 3-month standards</button>' +
      '</div>' +
      '<div class="wpanel' + (S.weightsOpen ? '' : ' hidden') + '" id="wPanel">' +
        '<p class="fine" style="margin:0 0 10px">Move a slider and the others rebalance so the total stays 100%. Scores, ranks and PHS counts update live. Seller actions still come from the engine.</p>' +
        '<div class="wgrid">' + names.map(function(n, i) {
          return '<label class="wrow"><span>' + e(n) + '</span><input type="range" min="0" max="60" step="5" value="' + w[i] + '" data-w="' + i + '" aria-label="' + e(n) + ' weight"><b class="num" id="wv' + i + '">' + w[i] + '%</b></label>'; }).join('') + '</div>' +
        '<div class="row" style="gap:16px;margin-top:8px"><span class="fine" id="wTotal">Total 100%</span><button type="button" class="btn btn-text" id="wReset">Reset to engine defaults (' + D.defaultWeights().join(' / ') + ')</button></div>' +
      '</div>';
  }
  function bindToolbar(v) {
    $$('[data-persona]', v).forEach(function(b) { b.addEventListener('click', function() { UI.setPersona(b.dataset.persona); }); });
    $('#pCat').addEventListener('change', function() { S.category = this.value; S.vendor = ''; S.focus = ''; UI.rerender(); });
    $('#wToggle').addEventListener('click', function() { S.weightsOpen = !S.weightsOpen; UI.renderView(); });
    $('#stdInfo').addEventListener('click', openStandards);
    var w = D.weights();
    $$('[data-w]', v).forEach(function(inp) {
      inp.addEventListener('input', function() {
        w = rebalance(w, +inp.dataset.w, +inp.value);
        $$('[data-w]', v).forEach(function(x, i) { x.value = w[i]; $('#wv' + i).textContent = w[i] + '%'; });
        $('#wTotal').textContent = 'Total ' + w.reduce(function(a, b) { return a + b; }, 0) + '%';
      });
      inp.addEventListener('change', function() { D.setWeights(w); UI.store.set('weights', w.join(',')); UI.rerender(); });
    });
    $('#wReset').addEventListener('click', function() { D.setWeights(D.defaultWeights()); UI.store.set('weights', null); UI.rerender(); });
  }
  /** Set weight i to val and spread the difference over the others (total stays 100). */
  function rebalance(w, i, val) {
    var others = w.map(function(x, j) { return j; }).filter(function(j) { return j !== i; });
    var rest = 100 - val, cur = others.reduce(function(t, j) { return t + w[j]; }, 0), out = w.slice();
    out[i] = val;
    others.forEach(function(j) { out[j] = cur > 0 ? Math.round(w[j] / cur * rest) : Math.round(rest / others.length); });
    var diff = 100 - out.reduce(function(a, b) { return a + b; }, 0);
    var big = others.slice().sort(function(a, b) { return out[b] - out[a]; })[0];
    out[big] = Math.max(0, out[big] + diff);
    return out;
  }
  function openStandards() {
    var st = D.standards;
    UI.openDrawer('<div class="drawer-h"><div style="flex:1"><div class="label">How sellers are judged</div><h2 id="drTitle">3-month standards</h2></div><button class="btn btn-text" data-close type="button">Close ✕</button></div>' +
      '<div class="drawer-b"><p style="margin:0">To avoid punishing a seller for one bad week, we average their last 3 active months. Sellers pass when:</p>' +
      '<ul class="stdlist"><li><b>Overall defects</b><span class="num">≤ ' + st.odr + '%</span></li><li><b>Late shipping</b><span class="num">≤ ' + st.lateDisp + '%</span></li><li><b>Bad reviews</b><span class="num">≤ ' + st.negRev + '%</span></li><li><b>Cancellations</b><span>≤ 1 a month, never 2 months in a row</span></li></ul>' +
      '<p class="fine" style="margin:0">PHS (0–100) compares each seller with others in its category. 50+ is healthy, 75+ is top tier.</p></div>');
  }

  /* ------------------------------------------------- confidence / why ---- */
  /** High / Medium / Low badge + order count; the defect-rate range shows how sure we are. */
  function confBadge(s, withRange) {
    var c = s.conf; if (!c) return '';
    var orders = c.orders != null ? c.orders.toFixed(0) + ' orders' : 'orders: Need more info';
    return '<span class="conf ' + e(c.level) + '" title="' + e(c.level + ' confidence · ' + orders) + '">' + e(c.level) + ' · ' + orders + '</span>' +
      (withRange && c.defect != null ? '<div class="conf-line">Defect rate ' + c.defect.toFixed(0) + '% (likely ' + c.lo.toFixed(0) + '–' + c.hi.toFixed(0) + '%)' + (c.level === 'Low' ? ' · few orders, read with care' : '') + '</div>' : '');
  }
  function whyLine(s) { return s.why && s.why.length ? '<span class="why"><b>Why flagged:</b> ' + e(s.why.join(' · ')) + '</span>' : ''; }
  var SHORT = ['Cust. exp.', 'Fulfilment', 'Speed', 'Price', 'Consistency'];
  /** Seller segments P1-P3 (engine_persona_summary). */
  function segmentsHtml(P, i) {
    var segs = P.segments || [];
    if (!segs.length) return '';
    return '<section class="section reveal" style="--i:' + i + '"><div class="section-h"><div><div class="label">Seller segments</div><h2>Three kinds of sellers, three playbooks</h2>' +
      '<p>Each seller is grouped by its five-area profile over the whole period. Profiles overlap, so treat segments as descriptive. <a class="go-link" href="#/proof">How segments were tested →</a></p></div></div>' +
      '<div class="segs">' + segs.map(function(g) {
        return '<article class="seg-card"><div class="label">' + e(String(g.name).split(':')[0]) + '</div><h3>' + e(String(g.name).split(':').slice(1).join(':').trim() || g.name) + '</h3>' +
          '<div class="meta"><span class="share num">' + (g.share == null ? NA : g.share.toFixed(0) + '%') + '</span> of sales · ' + (g.sellers == null ? NA : g.sellers.toFixed(0)) + ' sellers · avg PHS ' + score(g.avgPhs) + ' · ' + (g.pass == null ? NA : g.pass.toFixed(0) + '% passing') + '</div>' +
          g.dims.map(function(v, k) {
            var col = v >= 55 ? 'var(--good)' : v < 40 ? 'var(--bad)' : 'var(--chart-1)';
            return '<div class="hbar"><span class="hbar-l">' + SHORT[k] + '</span><div class="hbar-t"><i style="width:' + (v || 0) + '%;background:' + col + '"></i><b class="fifty"></b></div><span class="num">' + score(v) + '</span></div>';
          }).join('') +
          '<div class="play"><b>Playbook:</b> ' + e(g.playbook || 'Need more info') + '</div></article>';
      }).join('') + '</div></section>';
  }
  /** Top risk drivers (engine_risk_drivers): what most predicts a breach next month. */
  function driversHtml(P, i) {
    var d = (P.drivers || []).slice(0, 6);
    if (!d.length) return '';
    var mx = Math.max.apply(null, d.map(function(x) { return Math.abs(x.coef || 0); }).concat([0.01]));
    return '<section class="section reveal" style="--i:' + i + '"><div class="section-h"><div><div class="label">Early warning</div><h2>What predicts a breach next month?</h2>' +
      '<p>From the engine’s early-warning model. These are the signals behind each “Why flagged” line in the call list. <a class="go-link" href="#/proof">Model accuracy →</a></p></div></div>' +
      d.map(function(x) {
        var up = x.coef > 0;
        return '<div class="hbar"><span class="hbar-l">' + e(x.name) + '</span><div class="hbar-t"><i style="width:' + (Math.abs(x.coef) / mx * 100) + '%;background:' + (up ? 'var(--bad)' : 'var(--chart-1)') + '"></i></div>' +
          '<span class="num">' + (up ? '↑ risk' : '↓ risk') + '</span></div>';
      }).join('') + '<p class="fine">Bar length = strength of the signal (standardised coefficient). ↑ risk: higher values make a breach more likely; ↓ risk: higher values make it less likely.</p></section>';
  }
  /** “AI summary”: ask Stella to summarise this page in a few lines. */
  function stellaSummary(page) {
    return '<div class="stella-sum reveal"><p><b>Want the short version?</b> Stella can summarise this page from the same data, in plain English.</p>' +
      '<button type="button" class="btn" data-stella-sum="' + e(page) + '">✦ Summarise with Stella</button></div>';
  }
  function bindStella(root) {
    $$('[data-stella-sum]', root).forEach(function(b) {
      b.addEventListener('click', function() {
        var page = b.dataset.stellaSum;
        var q = { exec: 'Summarise how our seller base is doing this month: health, sales at risk, what to act on first.',
          partner: 'Summarise who I should call this week and why, in 4 short bullet points.',
          procurement: 'Summarise which vendors we should renegotiate with or replace, and which categories need backups.',
          insights: 'Summarise the most important findings and what we should do about them.',
          proof: 'Summarise why the health score can be trusted, including where it is weaker than the defect rate alone.' }[page] || 'Summarise this page.';
        if (window.PSPA_AGENT) { window.PSPA_AGENT.open(); window.PSPA_AGENT.ask(q); }
      });
    });
  }

  /* ------------------------------------------------------- summary card -- */
  /** ≤ 80 words: verdict · biggest strength · main issue · next step. */
  function card(s) {
    var best = null;
    s.dims.forEach(function(v, i) { if (v != null && s.catDims[i] != null && (best == null || v - s.catDims[i] > s.dims[best] - s.catDims[best])) best = i; });
    var f = s.flags[0];
    var issue = f ? f.label + ' ' + (f.unit ? f.v.toFixed(1) + '% (limit ' + f.lim + '%)' : f.v + ' cancels (limit ' + f.lim + ')') :
      (s.mainIssue === 'No issue' ? 'None this month' : s.mainIssue);
    var t = TILES[s.tile] || TILES.coach;
    return '<div class="scard" data-tone="' + t.tone + '">' +
      '<div class="scard-h"><span class="mono">' + e(s.id) + '</span><span class="dim">' + e(s.category) + '</span></div>' +
      '<dl>' +
        '<dt>Verdict</dt><dd><b>' + e(t.name) + '</b> · PHS ' + score(s.phs3) + ' · ' + e(s.statusLabel.toLowerCase()) + '</dd>' +
        '<dt>Biggest strength</dt><dd>' + (best != null ? e(s.dimNames[best]) + ' ' + score(s.dims[best]) + ' vs ' + score(s.catDims[best]) + ' category' : NA) + '</dd>' +
        '<dt>Main issue</dt><dd>' + e(issue) + '</dd>' +
        '<dt>Next step</dt><dd>' + e(NEXT[s.tile] || NEXT.coach) + (s.playbook ? '<br><span class="fine">Segment ' + e(String(s.persona || '').split(':')[0]) + ': ' + e(String(s.playbook).replace(/^Focus:\s*/, '')) + '</span>' : '') + '</dd>' +
        '<dt>Confidence</dt><dd>' + (s.conf ? confBadge(s, true) : 'Need more info') + '</dd>' +
        (s.why && s.why.length ? '<dt>Why flagged</dt><dd>' + e(s.why.join(' · ')) + '</dd>' : '') +
      '</dl></div>';
  }
  function openCard(id) {
    var s = D.sellerDetail(id, S.month); if (!s) return;
    UI.openDrawer('<div class="drawer-h"><div style="flex:1"><div class="label">Seller summary · ' + D.labelMonth(S.month) + '</div><h2 id="drTitle" style="font-family:var(--mono);font-size:24px">' + e(s.id) + '</h2></div><button class="btn btn-text" data-close type="button">Close ✕</button></div>' +
      '<div class="drawer-b">' + card(s) +
      (s.ops ? '<div class="facts"><div><div class="label">Late shipping</div><div class="v">' + pct(s.ops.lateDisp) + '</div></div><div><div class="label">' + (s.ops.carrierLate != null ? 'Courier late' : 'Days to ship') + '</div><div class="v">' + (s.ops.carrierLate != null ? pct(s.ops.carrierLate) : (s.ops.dispDays == null ? NA : s.ops.dispDays.toFixed(1) + ' d')) + '</div></div>' +
        '<div><div class="label">Bad reviews</div><div class="v">' + pct(s.ops.negRev) + '</div></div><div><div class="label">Avg rating</div><div class="v">' + (s.ops.avgReview == null ? NA : s.ops.avgReview.toFixed(2) + '★') + '</div></div></div>' : '') +
      (UI.isAdmin() ? '<div class="row"><button class="btn btn-primary" id="fullCard" type="button">Open full scorecard →</button></div>' : '') + '</div>');
    var fc = $('#fullCard'); if (fc) fc.addEventListener('click', function() { UI.closeDrawer(); UI.selectVendor(id); });
  }
  function bindCards(root) { $$('[data-card]', root).forEach(function(b) { b.addEventListener('click', function(ev) { ev.stopPropagation(); openCard(b.dataset.card); }); }); }

  /* ======================================================== EXECUTIVE ==== */
  function viewExec(v, P) {
    var X = P.exec, wf = X.waterfall;
    v.insertAdjacentHTML('beforeend',
      '<section class="kpis reveal" style="--i:2" aria-label="Key metrics">' +
        kpi('Average 3-mo PHS', score(X.avgPhs) + '<span class="of">/100</span>', X.healthyN + ' healthy (50+) · ' + X.topTier + ' top tier (75+)') +
        kpi('Sales from healthy sellers', pct(X.healthy), 'Sellers meeting every rule · target ' + CFG.NORTH_STAR_TARGET + '%') +
        kpi('Sales at risk right now', money(X.atRisk, true), 'From sellers breaking a rule') +
        kpi('Verified problem sellers', String(X.verified), X.uncertain + ' more flagged, too few orders to be sure') +
      '</section>' +
      '<section class="section reveal" style="--i:3"><div class="section-h"><div><div class="label">Act today</div><h2>Which sellers need action today?</h2>' +
        '<p>Click a tile to see its sellers. Pass mark PHS 50 · a typical seller sells ' + money(X.typicalSales, true) + ' in 3 months.</p></div></div>' +
        '<div class="tiles">' + ['protect', 'grow', 'fix', 'replace'].map(function(k) {
          var t = X.tiles[k], d = TILES[k];
          return '<button type="button" class="tile" data-tone="' + d.tone + '" data-tile="' + k + '" aria-pressed="' + (S.tile === k) + '">' +
            '<span class="label">' + e(d.name) + '</span><span class="tile-v num">' + t.n + '<small> sellers</small></span>' +
            '<span class="tile-m num">' + money(t.gmv3, true) + ' <small>3-mo sales</small></span><span class="tile-w">' + e(d.what) + '</span></button>';
        }).join('') + '</div>' +
        '<p class="fine coachnote">+ ' + X.tiles.coach.n + ' Coach sellers (' + money(X.tiles.coach.gmv3, true) + '): passing every rule but PHS under 50.' +
          (X.tiles.coach.n ? ' <button type="button" class="btn btn-text" data-tile="coach">Show</button>' : '') + '</p>' +
        '<div id="tileList"></div>' + (UI.isAdmin() ? '<p class="fine"><a class="go-link" href="#/sellers">See every seller in Seller health →</a> · <a class="go-link" href="#/insights">Key insights →</a></p>' : '') + '</section>' +
      '<section class="section split reveal" style="--i:4">' +
        '<div><div class="section-h"><div><div class="label">Trend</div><h2>Are our sellers getting better or worse?</h2></div>' +
          '<div class="legend"><span><i class="sq" style="background:var(--chart-1)"></i>Healthy sales</span><span><i class="sq" style="background:var(--accent)"></i>At-risk sales</span></div></div>' +
          '<div class="chart" id="stackChart"></div><p class="fine">Dashed sand line = 2017 normal (' + pct(X.normal2017, 0) + ' of sales healthy). Shaded = Feb–Mar 2018 carrier disruption.</p></div>' +
        '<div><div class="section-h"><div><div class="label">Impact</div><h2>What if we fixed just our top 10 risky sellers?</h2></div></div>' +
          '<div class="chart" id="wfChart"></div>' +
          (wf ? '<p class="fine">Biggest wins first: ' + wf.top5ids.map(function(s) { return '<button type="button" class="linkid" data-card="' + e(s.fullId) + '">' + e(s.id) + '</button>'; }).join(' ') + '</p>' : '') + '</div>' +
      '</section>');
    $$('[data-tile]', v).forEach(function(b) { b.addEventListener('click', function() { S.tile = S.tile === b.dataset.tile ? '' : b.dataset.tile; tileList(X); $$('.tile', v).forEach(function(t) { t.setAttribute('aria-pressed', t.dataset.tile === S.tile); }); }); });
    tileList(X);
    v.insertAdjacentHTML('beforeend', segmentsHtml(P, 5));
    stackChart($('#stackChart'), X.monthly, { normal: X.normal2017, mark: P.month });
    waterfall($('#wfChart'), wf);
    bindCards(v);
  }
  function tileList(X) {
    var box = $('#tileList'); if (!box) return;
    if (!S.tile || !X.tiles[S.tile]) { box.innerHTML = ''; return; }
    var t = X.tiles[S.tile], xs = t.sellers.slice(0, 8);
    box.innerHTML = '<div class="tilelist"><div class="label">' + e(TILES[S.tile].name) + ' · top ' + xs.length + ' of ' + t.n + ' by sales</div>' +
      (xs.length ? '<ul class="plain">' + xs.map(function(s) {
        return '<li><button type="button" class="rowbtn" data-card="' + e(s.fullId) + '"><span class="mono">' + e(s.id) + '</span><span class="dim" style="width:180px">' + e(s.category) + '</span>' +
          '<span class="num" style="width:70px">PHS ' + score(s.phs3) + '</span><span class="muted grow">' + e(s.mainIssue) + '</span><span class="num">' + money(s.gmv3, true) + '</span></button></li>';
      }).join('') + '</ul>' : '<p class="na-block">Data not available: no sellers in this group for the current filter.</p>') + '</div>';
    bindCards(box);
  }

  /* ==================================================== PARTNER MANAGER == */
  function viewPartner(v, P) {
    var M = P.pm;
    if (!S.focus || !P.sellers.some(function(s) { return s.fullId === S.focus; })) S.focus = (M.callList[0] || P.sellers[0] || {}).fullId || '';
    var f = P.sellers.filter(function(s) { return s.fullId === S.focus; })[0];
    var maxWrong = Math.max.apply(null, M.wrong.map(function(w) { return w.n; }).concat([1]));
    var list = S.callAll ? M.callList : M.callList.slice(0, 12);
    v.insertAdjacentHTML('beforeend',
      '<section class="kpis reveal" style="--i:2" aria-label="Key metrics">' +
        kpi('Big sellers to fix now', String(M.bigFix.length), money(M.bigFix.reduce(function(t, s) { return t + (s.gmv3 || 0); }, 0), true) + ' of 3-mo sales, breaking a rule') +
        kpi('Sales at risk next month', M.riskNext == null ? NA : money(M.riskNext, true), M.riskNext == null ? 'Forecast for ' + D.labelMonth(P.forecastMonth) + ' only' : 'Likely to slip without action') +
        kpi('Sudden drop alerts', String(M.drops.length), 'Passed last month, now flagged') +
        kpi('Passing, but slipping', String(M.slipping.length), 'OK today, trending down') +
      '</section>' +
      '<section class="section split reveal" style="--i:3">' +
        '<div><div class="section-h"><div><div class="label">Coaching</div><h2>Where is this seller falling behind?</h2></div>' +
          '<label class="field" style="min-width:220px"><span>Seller</span><select class="input" id="focusSel">' +
            M.callList.concat(P.sellers.filter(function(s) { return M.callList.indexOf(s) < 0; })).map(function(s) {
              return '<option value="' + e(s.fullId) + '"' + (s.fullId === S.focus ? ' selected' : '') + '>' + e(s.id) + ' · ' + e(s.category) + '</option>'; }).join('') + '</select></label></div>' +
          (f ? f.dims.map(function(val, i) {
            var c = f.catDims[i], low = val != null && c != null && val < c;
            return '<div class="hbar"><span class="hbar-l"' + (low ? ' style="color:var(--bad)"' : '') + '>' + e(f.dimNames[i]) + '</span>' +
              '<div class="hbar-t"><i style="width:' + (val || 0) + '%;background:' + (low ? 'var(--bad)' : 'var(--chart-1)') + '"></i>' +
              (c != null ? '<b class="cat" style="left:' + c + '%" title="Category average ' + c.toFixed(0) + '"></b>' : '') + '<b class="fifty"></b></div>' +
              '<span class="num">' + score(val) + '<span class="dim"> / ' + score(c) + '</span></span></div>';
          }).join('') + '<p class="fine">Bar = seller · tick = same-category average · dashed = typical seller (50).</p>' : '<p class="na-block">Data not available: no sellers for this month and filter.</p>') + '</div>' +
        '<div><div class="section-h"><div><div class="label">Summary card</div><h2>The short version</h2></div></div>' + (f ? card(f) : '<p class="na-block">Data not available.</p>') + '</div>' +
      '</section>' +
      '<section class="section split reveal" style="--i:4">' +
        '<div><div class="section-h"><div><div class="label">Fairness</div><h2>Is it the seller’s fault or the courier’s?</h2></div>' +
          '<div class="legend"><span><i></i>Late packing (seller)</span><span><i class="d"></i>Late delivery (courier)</span></div></div>' +
          '<div class="chart" id="courierChart"></div>' +
          '<p class="fine">Marketplace, by month. Dashed line = 18% late-shipping limit: above it, the seller is responsible.</p>' +
          (f && f.ops && f.ops.lateDisp != null ? (function() {
            var cl = f.ops.carrierLate != null ? f.ops.carrierLate : M.marketCourier, own = f.ops.carrierLate != null;
            return '<p class="verdict">' + e(f.id) + ': late packing <b>' + pct(f.ops.lateDisp) + '</b>, ' + (own ? 'courier late' : 'marketplace courier lateness') + ' <b>' + pct(cl) + '</b> → ' +
              (f.ops.lateDisp > 18 ? 'the seller’s responsibility.' : cl != null && cl > f.ops.lateDisp ? 'mostly the courier; don’t penalise the seller.' : 'within the limit.') + '</p>';
          })() : opsNote(P)) + '</div>' +
        '<div><div class="section-h"><div><div class="label">Root cause</div><h2>What goes wrong most often?</h2></div></div>' +
          M.wrong.map(function(w, i) {
            return '<div class="hbar"><span class="hbar-l">' + e(w.label) + '</span><div class="hbar-t"><i style="width:' + (w.n / maxWrong * 100) + '%;background:' + (i === 0 && w.n ? 'var(--accent)' : 'var(--chart-2)') + '"></i></div><span class="num">' + w.n + '</span></div>';
          }).join('') + '<p class="fine">Sellers breaking each rule. Longest bar = #1 coaching priority' + (M.wrong[0] && M.wrong[0].n ? ': <b>' + e(M.wrong[0].label.toLowerCase()) + '</b>' : '') + '.</p></div>' +
      '</section>' +
      '<section class="section reveal" style="--i:5"><div class="section-h"><div><div class="label">This week</div><h2>Priority call list</h2>' +
        '<p>Ranked by sales at risk next month. Red values break a limit: defects > 33%, late shipping > 18%, bad reviews > 22%, cancels ≥ 2.</p></div></div>' +
        (list.length ? '<div class="table-wrap"><table class="table calls"><thead><tr><th>Seller</th><th>Category</th><th class="r">3-mo PHS</th><th>What went wrong</th><th>Real issue?</th><th>Trend</th><th>Next step</th><th>Last 6 months</th></tr></thead><tbody>' +
          list.map(function(s) {
            return '<tr class="click" data-card="' + e(s.fullId) + '" tabindex="0"><td><span class="mono">' + e(s.id) + '</span> ' + confBadge(s, false) + whyLine(s) + '</td><td>' + e(s.category) + '</td><td class="r num">' + score(s.phs3) + '</td>' +
              '<td>' + wentWrong(s) + '</td><td>' + e(s.real) + '</td><td>' + e(s.trend || NA) + '</td><td>' + e((TILES[s.tile] || TILES.coach).name) + '</td><td>' + spark(s) + '</td></tr>';
          }).join('') + '</tbody></table></div>' +
          (M.callList.length > 12 ? '<p><button type="button" class="btn btn-text" id="callAll">' + (S.callAll ? 'Show top 12' : 'Show all ' + M.callList.length) + '</button></p>' : '') :
          '<p class="na-block">Data not available: nobody needs a call for this month and filter.</p>') +
        '<p class="fine">Red dot = sudden drop alert. Badge = confidence (order volume); low-volume sellers are easy to over-read.</p></section>' + driversHtml(P, 6) + segmentsHtml(P, 7));
    $('#focusSel') && $('#focusSel').addEventListener('change', function() { S.focus = this.value; UI.renderView(); });
    var ca = $('#callAll'); if (ca) ca.addEventListener('click', function() { S.callAll = !S.callAll; UI.renderView(); });
    $$('tr[data-card]', v).forEach(function(r) { r.addEventListener('keydown', function(ev) { if (ev.key === 'Enter') openCard(r.dataset.card); }); });
    bindCards(v);
    UI.lineChart($('#courierChart'), M.courier, { h: 220, axis: true, label: 'Late packing vs courier late delivery by month',
      series: [{ key: 'seller', color: '--chart-1', w: 2.2 }, { key: 'courier', color: '--chart-2', dash: true, w: 1.8 }], target: 18, mark: P.month,
      tip: function(p) { return D.labelMonth(p.m) + ' · late packing ' + pct(p.seller) + ' · courier late ' + pct(p.courier); } });
  }
  function wentWrong(s) {
    if (s.flags.length) return s.flags.map(function(f) { return '<span class="flag">' + e(f.label) + ' ' + (f.unit ? f.v.toFixed(0) + '%' : f.v) + '</span>'; }).join(' ');
    if (s.breaches.length) return e(s.breaches.map(function(b) { return { late_dispatch: 'Late shipping', neg_review: 'Bad reviews', odr: 'Overall defects', cancel: 'Repeated cancels' }[b] || b; }).join(', '));
    return '<span class="dim">' + e(s.slipping ? 'Trending down' : s.suddenDrop ? 'Sudden drop' : s.mainIssue) + '</span>';
  }
  function spark(s) {
    var h = s.history.slice(-6).filter(function(x) { return x.v != null; });
    if (h.length < 2) return '<span class="dim">' + NA + '</span>';
    var W = 84, H = 22, lo = Math.min.apply(null, h.map(function(x) { return x.v; }).concat([50])) - 2, hi = Math.max.apply(null, h.map(function(x) { return x.v; }).concat([50])) + 2;
    var X = function(i) { return 2 + i * (W - 6) / (h.length - 1); }, Y = function(val) { return H - 2 - (val - lo) / (hi - lo) * (H - 4); };
    var last = h[h.length - 1];
    return '<svg class="spark" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" role="img" aria-label="PHS last 6 months: ' + h.map(function(x) { return x.v.toFixed(0); }).join(', ') + '">' +
      '<line x1="0" x2="' + W + '" y1="' + Y(50) + '" y2="' + Y(50) + '" stroke="' + css('--rule') + '" stroke-dasharray="2 2"/>' +
      '<polyline fill="none" stroke="' + css('--chart-1') + '" stroke-width="1.5" points="' + h.map(function(x, i) { return X(i).toFixed(1) + ',' + Y(x.v).toFixed(1); }).join(' ') + '"/>' +
      '<circle cx="' + X(h.length - 1) + '" cy="' + Y(last.v) + '" r="' + (s.suddenDrop ? 3.5 : 2) + '" fill="' + css(s.suddenDrop ? '--bad' : '--chart-1') + '"/></svg>';
  }

  /* ======================================================= PROCUREMENT === */
  function viewProcurement(v, P) {
    var R = P.proc;
    v.insertAdjacentHTML('beforeend',
      '<section class="kpis reveal" style="--i:2" aria-label="Key metrics">' +
        kpi('Sales with weak vendors', money(R.weakSales, true), R.weakN + ' Replace / Review sellers · 3-mo sales') +
        kpi('Costly or slow vendors', P.hasOps ? String(R.costly.length) + '<span class="of"> of ' + R.opsN + '</span>' : NA, P.hasOps ? 'Freight over 40% of sales, or slow to ship' : D.labelMonth(P.opsMonth) + ' only') +
        kpi('Sales tied to top 10% vendors', pct(R.top10Share, 0), R.topN + ' sellers · exposure if they leave') +
        kpi('Avg. shipping cost vs sales', R.avgFreight == null ? NA : R.avgFreight.toFixed(1) + '%', R.avgFreight == null ? 'Need more info' : 'Freight as a share of sales, sales-weighted') +
      '</section>' +
      '<section class="section split reveal" style="--i:3">' +
        '<div><div class="section-h"><div><div class="label">Deal vs reliability</div><h2>Who gives us the best deal and reliability?</h2></div></div>' +
          '<div class="chart" id="quadChart"></div>' + (R.quad.length ? '<p class="fine">Each dot is a seller (size = sales). Lines = average cost and on-time %' + (S.category ? ' for ' + e(S.category) : '') + '. Extreme values sit on the edge. Click a dot for its summary.</p>' : '') + '</div>' +
        '<div><div class="section-h"><div><div class="label">Concentration</div><h2>Which categories need backup vendors first?</h2></div>' +
          '<div class="legend"><span><i class="sq" style="background:var(--good)"></i>Healthy</span><span><i class="sq" style="background:var(--warn)"></i>Coach</span><span><i class="sq" style="background:var(--accent)"></i>Breaking a rule</span></div></div>' +
          '<div class="mix">' + R.catMix.map(function(c) {
            return '<div class="mixrow' + (S.category === c.name ? ' sel' : '') + '"><span class="mix-l">' + e(c.name) + '</span><div class="mix-b" data-tip="' + e(c.name + ' · healthy ' + c.healthy.toFixed(0) + '% · coach ' + c.coach.toFixed(0) + '% · breaking a rule ' + c.failing.toFixed(0) + '%') + '">' +
              '<i style="width:' + c.healthy + '%;background:var(--good)"></i><i style="width:' + c.coach + '%;background:var(--warn)"></i><i style="width:' + c.failing + '%;background:var(--accent)"></i>' +
              '<b style="left:' + (R.marketHealthy || 0) + '%"></b></div><span class="num">' + c.failing.toFixed(0) + '%</span></div>';
          }).join('') + '</div><p class="fine">Share of each category’s sales. Black tick = marketplace healthy sales (' + pct(R.marketHealthy, 0) + '). Sorted by share breaking a rule.</p></div>' +
      '</section>' +
      '<section class="section reveal" style="--i:4"><div class="section-h"><div><div class="label">Replace or renegotiate</div><h2>Weak vendors &amp; ready backup options</h2>' +
        '<p>Vendors with PHS under 50, paired with proven backups (PHS 75+) in the same category.</p></div>' +
        '<label class="field" style="min-width:220px"><span>Filter</span><input class="input" id="pairQ" placeholder="Seller ID or category" value="' + e(S.pairQ || '') + '"></label></div>' +
        (R.top10 && R.bottom10 ? '<div class="bench"><div><span class="label">Typical top 10</span> ' + R.top10.pass.toFixed(0) + '% passing · ' + R.top10.days.toFixed(1) + ' days to ship · ' + R.top10.stars.toFixed(1) + '★</div>' +
          '<div><span class="label">Typical bottom 10</span> ' + R.bottom10.pass.toFixed(0) + '% passing · ' + R.bottom10.days.toFixed(1) + ' days to ship · ' + R.bottom10.stars.toFixed(1) + '★</div></div>' : '') +
        '<div class="table-wrap"><table class="table"><thead><tr><th>Weak vendor</th><th>Category</th><th class="r">PHS</th><th class="r">3-mo sales</th><th>Main issue</th><th>Backup options</th></tr></thead><tbody id="pairBody"></tbody></table></div>' +
        '<p class="fine" id="pairNote"></p></section>');
    var draw = function() {
      var q = (S.pairQ || '').toLowerCase();
      var rows = R.pairs.filter(function(p) { return !q || p.weak.fullId.indexOf(q) === 0 || p.weak.category.toLowerCase().indexOf(q) >= 0; });
      $('#pairBody').innerHTML = rows.slice(0, S.pairAll ? 200 : 12).map(function(p) {
        var s = p.weak;
        return '<tr><td><button type="button" class="linkid" data-card="' + e(s.fullId) + '">' + e(s.id) + '</button></td><td>' + e(s.category) + '</td><td class="r num" style="color:var(--bad)">' + score(s.phs3) + '</td><td class="r num">' + money(s.gmv3, true) + '</td>' +
          '<td class="muted">' + e(s.flags[0] ? s.flags[0].label : s.mainIssue) + '</td><td>' +
          (p.backups.length ? p.backups.map(function(b) { return '<button type="button" class="linkid" data-card="' + e(b.fullId) + '">' + e(b.id) + '</button> <span class="num' + (p.ready ? '" style="color:var(--good)"' : ' dim"') + '>' + score(b.phs3) + '</span>'; }).join(' · ') +
            (p.ready ? '' : ' <span class="dim">(closest; no 75+ yet)</span>') : '<span class="dim">Need more info: no passing seller in this category yet</span>') + '</td></tr>';
      }).join('') || '<tr><td colspan="6" class="na-block">Data not available: no weak vendors match.</td></tr>';
      var more = rows.length > 12;
      $('#pairNote').innerHTML = rows.length + ' weak vendor' + (rows.length === 1 ? '' : 's') + (more ? ' · <button type="button" class="btn btn-text" id="pairAll">' + (S.pairAll ? 'Show top 12' : 'Show all') + '</button>' : '');
      var pa = $('#pairAll'); if (pa) pa.addEventListener('click', function() { S.pairAll = !S.pairAll; draw(); });
      bindCards($('#pairBody'));
    };
    draw();
    $('#pairQ').addEventListener('input', function() { S.pairQ = this.value.trim(); draw(); });
    UI.bindTips(v);
    if (R.quad.length) quadChart($('#quadChart'), R); else UI.emptyChart($('#quadChart'), 300, 'Data not available for ' + D.labelMonth(P.month) + ': shipping cost and on-time rates exist for ' + D.labelMonth(P.opsMonth) + ' only.');
  }

  /* ------------------------------------------------------- shared views -- */
  function behind() {
    var V = D.validation();
    var bt = V.backtest, top = bt.filter(function(b) { return /Top/.test(b.tier_2017); })[0], bot = bt.filter(function(b) { return /Bottom/.test(b.tier_2017); })[0];
    var an = V.anomaly;
    return '<details class="behind reveal" style="--i:6"><summary><span class="label">Technical validation</span> Behind the numbers</summary><div class="behind-b">' +
      '<div><div class="label">7-check scorecard</div><table class="table"><tbody>' + V.checks.map(function(c) {
        return '<tr><td>' + e(c.check) + '</td><td class="num">' + e(c.result) + '</td><td><span class="status ' + (c.status === 'PASS' ? 'green' : 'amber') + '">' + e(c.status === 'PASS' ? 'Pass' : 'Below target') + '</span></td></tr>'; }).join('') + '</tbody></table></div>' +
      '<div class="facts">' +
        (top && bot ? '<div><div class="label">2017 → 2018 proof</div><div class="v">' + (+top.pass_rate_2018_pct).toFixed(0) + '% vs ' + (+bot.pass_rate_2018_pct).toFixed(0) + '%</div><div class="fine">2018 pass rate, top vs bottom 2017 tier</div></div>' +
          '<div><div class="label">Defect-rate baseline</div><div class="v">' + (+top.odr_2018_pct).toFixed(1) + '% vs ' + (+bot.odr_2018_pct).toFixed(1) + '%</div><div class="fine">2018 defects, top vs bottom tier</div></div>' : '') +
        (V.best ? '<div><div class="label">Early-warning accuracy</div><div class="v">AUC ' + (+V.best.ROC_AUC).toFixed(3) + '</div><div class="fine">' + e(V.best.Model) + (V.naive ? ' vs ' + (+V.naive.ROC_AUC).toFixed(3) + ' naive' : '') + '</div></div>' : '') +
        (V.silhouette ? '<div><div class="label">Clustering score</div><div class="v">' + V.silhouette.v.toFixed(3) + '</div><div class="fine">Silhouette, k = ' + V.silhouette.k + ' (target ≥ 0.40)</div></div>' : '') +
        (an ? '<div><div class="label">Alert rate</div><div class="v">' + (+an.binom_test_alert_rate_pct).toFixed(1) + '%</div><div class="fine">Target ≤ ' + (+an.binom_alert_budget_pct).toFixed(0) + '% of seller-months</div></div>' : '') +
      '</div></div></details>';
  }

  function render(v) {
    var p = persona(), P = D.persona(S.month, S.category);
    var trust = P.exec.trust;
    v.innerHTML = '<div class="page-title reveal"><div><div class="label">' + e(p.label) + ' · ' + e(D.labelMonth(P.month)) + ' · ' + e(S.category || 'All categories') + '</div>' +
        '<h1>' + e(p.q) + '</h1><p>' + P.cur.sellers + ' sellers scored. Click any seller for a short summary.</p></div>' +
        (S.persona === 'exec' && trust ? '<aside class="trust"><span class="label">✓ Proven to work</span>Top 2017 sellers stayed healthy <b>' + trust.top.toFixed(0) + '%</b> of the time in 2018, vs. <b>' + trust.bottom.toFixed(0) + '%</b> for bottom sellers. <a class="go-link" href="#/proof">See the proof →</a></aside>' : '') +
      '</div>' + toolbar();
    ({ exec: viewExec, partner: viewPartner, procurement: viewProcurement })[p.id](v, P);
    v.insertAdjacentHTML('beforeend', behind() + stellaSummary(p.id));
    bindToolbar(v); bindStella(v);
  }

  /* ------------------------------------------------------------- charts -- */
  function stackChart(node, pts, o) {
    if (!node) return;
    if (!pts.some(function(p) { return p.share != null; })) { UI.emptyChart(node, 236, 'Data not available for this filter.'); return; }
    var W = Math.max(320, node.clientWidth || 600), H = 236, Pd = { l: 34, r: 6, t: 18, b: 26 };
    var bw = (W - Pd.l - Pd.r) / pts.length, y = function(v) { return H - Pd.b - v / 100 * (H - Pd.t - Pd.b); };
    var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Healthy vs at-risk share of sales by month">';
    pts.forEach(function(p, i) { if (p.m === '2018-02' || p.m === '2018-03') s += '<rect x="' + (Pd.l + i * bw) + '" y="' + (Pd.t - 6) + '" width="' + bw + '" height="' + (H - Pd.t - Pd.b + 6) + '" fill="' + css('--band') + '" stroke="' + css('--rule') + '"/>'; });
    var fi = pts.map(function(p) { return p.m; }).indexOf('2018-02');
    if (fi >= 0) s += '<text x="' + (Pd.l + (fi + 1) * bw) + '" y="' + (Pd.t - 9) + '" text-anchor="middle" class="qaxis">disruption</text>';
    var step = Math.ceil(pts.length / 7);
    [0, 50, 100].forEach(function(v) { s += '<line class="grid" x1="' + Pd.l + '" x2="' + (W - Pd.r) + '" y1="' + y(v) + '" y2="' + y(v) + '"/><text x="' + (Pd.l - 6) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + v + '%</text>'; });
    pts.forEach(function(p, i) {
      var sh = p.share == null ? 0 : p.share, x = Pd.l + i * bw + bw * 0.22, w = bw * 0.56, on = p.m === o.mark;
      s += '<g class="bar-in" style="--i:' + i + '"><rect x="' + x + '" y="' + y(100) + '" width="' + w + '" height="' + (y(sh) - y(100)) + '" fill="' + css('--accent') + '"' + (on ? '' : ' fill-opacity=".55"') + '/>' +
        '<rect x="' + x + '" y="' + y(sh) + '" width="' + w + '" height="' + (y(0) - y(sh)) + '" fill="' + css('--chart-1') + '"' + (on ? '' : ' fill-opacity=".8"') + '/></g>';
      if ((i % step === 0 && i <= pts.length - 1 - step / 2) || i === pts.length - 1) s += '<text x="' + (x + w / 2) + '" y="' + (H - 8) + '" text-anchor="middle">' + D.labelMonth(p.m).replace(' 20', ' ’') + '</text>';
      s += '<rect x="' + (Pd.l + i * bw) + '" y="' + Pd.t + '" width="' + bw + '" height="' + (H - Pd.t - Pd.b) + '" fill="transparent" data-tip="' + e(D.labelMonth(p.m) + ' · healthy ' + pct(p.share, 0) + ' (' + money(p.healthy, true) + ') · at risk ' + money(p.risk, true)) + '"/>';
    });
    if (o.normal != null) s += '<line x1="' + Pd.l + '" x2="' + (W - Pd.r) + '" y1="' + y(o.normal) + '" y2="' + y(o.normal) + '" stroke="' + css('--bg') + '" stroke-width="3"/><line x1="' + Pd.l + '" x2="' + (W - Pd.r) + '" y1="' + y(o.normal) + '" y2="' + y(o.normal) + '" stroke="' + css('--warn') + '" stroke-dasharray="5 4" stroke-width="1.5"/>';
    node.innerHTML = s + '</svg>'; UI.bindTips(node);
  }
  function waterfall(node, wf) {
    if (!node) return;
    if (!wf) { UI.emptyChart(node, 230, 'Data not available for this month and filter.'); return; }
    var W = Math.max(320, node.clientWidth || 480), H = 230, Pd = { l: 34, r: 6, t: 22, b: 40 };
    var lo = Math.max(0, Math.floor((wf.now - 8) / 10) * 10), hi = 100;
    var y = function(v) { return H - Pd.b - (v - lo) / (hi - lo) * (H - Pd.t - Pd.b); };
    var steps = [
      { k: 'Healthy sales today', a: lo, b: wf.now, c: '--chart-1' },
      { k: '+ Fix top 5', a: wf.now, b: wf.now + wf.top5, c: '--good' },
      { k: '+ Fix next 5', a: wf.now + wf.top5, b: wf.now + wf.top5 + wf.next5, c: '--good' },
      { k: 'After fixes', a: lo, b: wf.after, c: '--chart-1' }
    ];
    var bw = (W - Pd.l - Pd.r) / steps.length;
    var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Healthy sales share today ' + wf.now.toFixed(1) + '%, after fixing top 10 risky sellers ' + wf.after.toFixed(1) + '%">';
    [lo, (lo + hi) / 2, hi].forEach(function(v) { s += '<line class="grid" x1="' + Pd.l + '" x2="' + (W - Pd.r) + '" y1="' + y(v) + '" y2="' + y(v) + '"/><text x="' + (Pd.l - 6) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + Math.round(v) + '%</text>'; });
    steps.forEach(function(st, i) {
      var x = Pd.l + i * bw + bw * 0.18, w = bw * 0.64, top = y(Math.max(st.a, st.b)), h = Math.max(1, Math.abs(y(st.a) - y(st.b)));
      s += '<rect class="bar-in" style="--i:' + i + '" x="' + x + '" y="' + top + '" width="' + w + '" height="' + h + '" fill="' + css(st.c) + '"/>';
      s += '<text x="' + (x + w / 2) + '" y="' + (top - 6) + '" text-anchor="middle" class="vlab">' + (i === 1 || i === 2 ? '+' + (st.b - st.a).toFixed(1) + ' pts' : st.b.toFixed(1) + '%') + '</text>';
      s += '<text x="' + (x + w / 2) + '" y="' + (H - 22) + '" text-anchor="middle">' + e(st.k) + '</text>';
      if (i < steps.length - 1) s += '<line x1="' + (x + w) + '" x2="' + (x + bw) + '" y1="' + y(st.b) + '" y2="' + y(st.b) + '" stroke="' + css('--ink-3') + '" stroke-dasharray="2 2"/>';
    });
    node.innerHTML = s + '</svg>';
  }
  function quadChart(node, R) {
    var W = Math.max(320, node.clientWidth || 600), H = 300, Pd = { l: 40, r: 10, t: 26, b: 34 };
    var xs = R.quad.map(function(s) { return s.ops.freightShare; }).sort(function(a, b) { return a - b; }), ys = R.quad.map(function(s) { return 100 - s.ops.lateDisp; }).sort(function(a, b) { return a - b; });
    var q = function(a, p) { return a[Math.min(a.length - 1, Math.floor(a.length * p))]; };
    var x0 = Math.max(0, Math.floor(Math.min(q(xs, 0.02), R.avgCost - 5) / 5) * 5), x1 = Math.ceil(Math.max(q(xs, 0.97), R.avgCost + 5) / 5) * 5;
    var y0 = Math.max(0, Math.floor(Math.min(q(ys, 0.05), R.avgOnTime - 5) / 10) * 10), y1 = 100;
    var cl = function(v, a, b) { return Math.max(a, Math.min(b, v)); };
    var X = function(v) { return Pd.l + (cl(v, x0, x1) - x0) / (x1 - x0) * (W - Pd.l - Pd.r); }, Y = function(v) { return H - Pd.b - (cl(v, y0, y1) - y0) / (y1 - y0) * (H - Pd.t - Pd.b); };
    var maxG = Math.max.apply(null, R.quad.map(function(s) { return s.gmv3 || 0; }).concat([1]));
    var col = { keep: '--good', negotiate: '--warn', coach: '--info', replace: '--bad' };
    var cx = X(R.avgCost), cy = Y(R.avgOnTime);
    var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Sellers by shipping cost share and on-time dispatch">';
    s += '<line x1="' + cx + '" x2="' + cx + '" y1="' + Pd.t + '" y2="' + (H - Pd.b) + '" stroke="' + css('--ink-3') + '" stroke-dasharray="4 4"/><line x1="' + Pd.l + '" x2="' + (W - Pd.r) + '" y1="' + cy + '" y2="' + cy + '" stroke="' + css('--ink-3') + '" stroke-dasharray="4 4"/>';
    [['Keep', Pd.l + 6, Pd.t + 12, 'start'], ['Negotiate price', W - Pd.r - 6, Pd.t + 12, 'end'], ['Coach speed', Pd.l + 6, H - Pd.b - 8, 'start'], ['Replace', W - Pd.r - 6, H - Pd.b - 8, 'end']].forEach(function(q) {
      s += '<text x="' + q[1] + '" y="' + q[2] + '" text-anchor="' + q[3] + '" class="qlab">' + q[0] + '</text>'; });
    R.quad.slice().sort(function(a, b) { return (b.gmv3 || 0) - (a.gmv3 || 0); }).forEach(function(se) {
      var r = 3 + Math.sqrt((se.gmv3 || 0) / maxG) * 9;
      s += '<circle class="dot" data-card="' + e(se.fullId) + '" cx="' + X(se.ops.freightShare).toFixed(1) + '" cy="' + Y(100 - se.ops.lateDisp).toFixed(1) + '" r="' + r.toFixed(1) + '" fill="' + css(col[se.quad]) + '" fill-opacity=".55" stroke="' + css(col[se.quad]) + '"' +
        ' data-tip="' + e(se.id + ' · ' + se.category + ' · shipping ' + se.ops.freightShare.toFixed(0) + '% of sales · on time ' + (100 - se.ops.lateDisp).toFixed(0) + '% · ' + money(se.gmv3, true)) + '"/>';
    });
    s += '<text x="' + (W - Pd.r) + '" y="' + (H - 6) + '" text-anchor="end">Shipping cost, % of sales → (avg ' + R.avgCost.toFixed(0) + '%)</text><text x="' + Pd.l + '" y="' + (H - 6) + '">' + x0.toFixed(0) + '%</text>';
    s += '<text x="' + (Pd.l - 6) + '" y="' + (Y(y1) + 4) + '" text-anchor="end">100%</text><text x="' + (Pd.l - 6) + '" y="' + (Y(y0) + 4) + '" text-anchor="end">' + y0 + '%</text>' +
      (Math.abs(cy - Y(y1)) > 14 && Math.abs(cy - Y(y0)) > 14 ? '<text x="' + (Pd.l - 6) + '" y="' + (cy + 4) + '" text-anchor="end">' + R.avgOnTime.toFixed(0) + '%</text>' : '');
    s += '<text x="' + (Pd.l - 30) + '" y="' + (Pd.t - 12) + '" class="qaxis">On-time dispatch ↑</text>';
    node.innerHTML = s + '</svg>';
    UI.bindTips(node); bindCards(node);
  }

  return { render: render, openCard: openCard, PERSONAS: PERSONAS, stellaSummary: function(page) { return stellaSummary(page); }, bindStella: bindStella, confBadge: confBadge };
};
