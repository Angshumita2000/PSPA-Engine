/*
  PSPA data model. Loads the sheet export and answers one question:
  "what does the business need to know for this month and category?"
  All money is kept in R$ (source currency); the UI converts for display.
*/
(function() {
  var CFG = window.PSPA_CONFIG;
  var RAW = null;

  var DIMS = ['dim_cx', 'dim_fulfillment', 'dim_speed', 'dim_price', 'dim_consistency'];
  var DIM_NAMES = ['Customer experience', 'Fulfilment reliability', 'Dispatch speed', 'Price', 'Consistency'];
  var ISSUE = { late_dispatch: 'Late shipping', odr: 'Overall defects', neg_review: 'Bad reviews', cancel: 'Repeated cancels',
                LateDisp: 'late shipping', ODR: 'overall defects', NegRev: 'bad reviews', Cancel: 'cancellations' };
  var ACTIONS = ['Promote / Protect', 'Grow', 'Coach', 'Coach urgently', 'Review / Offboard'];

  function num(v) { if (typeof v === 'number') return v; if (v == null || v === '') return null; var n = parseFloat(v); return isNaN(n) ? null : n; }
  function bool(v) { return v === true || String(v).toUpperCase() === 'TRUE'; }
  function month(v) { return v == null ? '' : String(v).slice(0, 7); }
  function sum(a, f) { return a.reduce(function(s, x) { return s + (f(x) || 0); }, 0); }
  function action(a) {
    a = String(a || '');
    if (a.indexOf('Coach Urgently') === 0) return 'Coach urgently';
    return ACTIONS.filter(function(x) { return a.indexOf(x) === 0; })[0] || a;
  }

  /* -------------------------------------------------------------- loading -- */
  function parseCsv(text) {
    var rows = [], row = [], f = '', q = false;
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
      else f += c;
    }
    if (f !== '' || row.length) { row.push(f); rows.push(row); }
    var h = rows.shift() || [];
    return rows.filter(function(r) { return r.some(function(x) { return x !== ''; }); })
      .map(function(r) { var o = {}; h.forEach(function(k, j) { o[k] = r[j] === '' ? null : r[j]; }); return o; });
  }
  async function load() {
    if (RAW) return RAW;
    var src = new URLSearchParams(location.search).get('source') || CFG.DATA_SOURCE;
    if (CFG.DATA_VIA_BACKEND && window.PSPA_API && window.PSPA_API.configured()) {
      var res = await window.PSPA_API.api('data');
      if (!res.ok) throw new Error(res.error === 'session_expired' ? 'Your session has ended. Please sign in again.' : 'Data is not available right now.');
      RAW = res.data.main; RAW.v3 = res.data.v3 || null;
      index();
      return RAW;
    }
    if (src === 'sheet') {
      var tabs = {};
      await Promise.all(Object.keys(CFG.TABS).map(async function(k) {
        var url = 'https://docs.google.com/spreadsheets/d/' + CFG.SHEET_ID + '/gviz/tq?tqx=out:csv&headers=1&sheet=' +
          encodeURIComponent(CFG.TABS[k]) + (CFG.RESOURCE_KEY ? '&resourcekey=' + encodeURIComponent(CFG.RESOURCE_KEY) : '');
        var res = await fetch(url); var t = await res.text();
        if (!res.ok || /^\s*</.test(t)) throw new Error('The Google Sheet is not public. Set DATA_SOURCE to "local".');
        tabs[CFG.TABS[k]] = parseCsv(t);
      }));
      RAW = { generatedAt: new Date().toISOString(), tabs: tabs, live: true };
    } else {
      var r = await fetch(CFG.LOCAL_JSON + '?v=' + Date.now());
      if (!r.ok) throw new Error('Could not load ' + CFG.LOCAL_JSON);
      RAW = await r.json();
    }
    // Per-seller operating rates (late shipping, courier delays, reviews, freight).
    try {
      var v3 = await fetch((CFG.V3_JSON || 'data/pspa_v3.json') + '?v=' + Date.now());
      if (v3.ok) RAW.v3 = await v3.json();
    } catch (x) { RAW.v3 = null; }
    normalise();
    index();
    return RAW;
  }
  /** engine_* tabs use slightly different column names; alias them once so every view works. */
  function normalise() {
    var a = function(r, to, from, f) { if (r[to] == null && r[from] != null) r[to] = f ? f(r[from]) : r[from]; };
    tab('scorecard').forEach(function(r) { a(r, 'trend_label', 'trend'); });
    tab('watch').forEach(function(r) {
      a(r, 'pred_overall_risk_prob', 'breach_prob_next_month'); a(r, 'expected_gmv_at_risk_brl', 'expected_sales_at_risk_brl'); a(r, 'trend_label', 'trend');
      if (r.uncertain_breach == null) r.uncertain_breach = !bool(r.passes_standards) && !bool(r.confirmed_breach);
    });
    tab('personas').forEach(function(r) { a(r, 'persona_tier', 'persona'); });
    tab('personaSummary').forEach(function(r) { a(r, 'persona_tier', 'persona'); });
    tab('earlyWarning').forEach(function(r) { a(r, 'Model', 'model'); a(r, 'ROC_AUC', 'roc_auc'); a(r, 'PR_AUC', 'pr_auc'); a(r, 'Lift_Top20pct', 'lift_top20pct'); });
    tab('silhouette').forEach(function(r) { a(r, 'silhouette_5dim', 'silhouette'); });
    tab('anomaly').forEach(function(r) { a(r, 'binom_test_alert_rate_pct', 'test_alert_rate_real', function(v) { return num(v) * 100; }); a(r, 'binom_alert_budget_pct', 'alert_budget', function(v) { return num(v) * 100; }); });
    tab('topBottom').forEach(function(r) { a(r, 'avg_rev', 'avg_review'); a(r, 'disp_med', 'dispatch_days'); });
    tab('hypothesesAll').forEach(function(r) { a(r, 't_stat', 't'); });
    tab('hypotheses').forEach(function(r) { a(r, 't_stat', 't'); });
    tab('baseline').forEach(function(r) { a(r, '2018_outcome', '2018 outcome'); });
  }
  function tab(k) { return (RAW.tabs[CFG.TABS[k]] || []); }

  /* ---------------------------------------------------------------- index -- */
  var IDX = {};
  function index() {
    var sc = tab('scorecard');
    IDX.months = Array.from(new Set(sc.map(function(r) { return month(r.month); }))).filter(String).sort();
    IDX.latest = IDX.months[IDX.months.length - 1];
    IDX.categories = Array.from(new Set(sc.map(function(r) { return r.peer_group; }))).filter(Boolean).sort();
    IDX.bySeller = {};
    sc.forEach(function(r) { (IDX.bySeller[r.seller_id] = IDX.bySeller[r.seller_id] || []).push(r); });
    Object.keys(IDX.bySeller).forEach(function(k) { IDX.bySeller[k].sort(function(a, b) { return month(a.month) < month(b.month) ? -1 : 1; }); });
    IDX.persona = {};
    tab('personas').forEach(function(p) { IDX.persona[p.seller_id] = p; });
    IDX.watch = {};
    tab('watch').forEach(function(w) { IDX.watch[w.seller_id] = w; });
    IDX.watchMonth = tab('watch').length ? month(tab('watch')[0].month) : null;
    IDX.exec = {};
    tab('exec').forEach(function(r) { IDX.exec[month(r.month)] = r; });
    IDX.execMonths = Object.keys(IDX.exec).sort();
    IDX.market = {};
    tab('market').forEach(function(r) { IDX.market[month(r.month)] = r; });
    IDX.v3 = {}; IDX.v3Month = null; IDX.v3Exec = [];
    if (RAW.v3) {
      IDX.v3Month = RAW.v3.watchMonth;
      (RAW.v3.watch || []).forEach(function(w) { IDX.v3[w.seller_id] = w; });
      IDX.v3Exec = (RAW.v3.execMonth || []).slice().sort(function(a, b) { return a.month < b.month ? -1 : 1; });
    }
    // Category averages of the 5 dimensions (whole year), for seller comparison.
    IDX.catDims = {};
    computeCatDims();
  }
  function computeCatDims() {
    var sc = tab('scorecard');
    IDX.categories.forEach(function(c) {
      var rs = sc.filter(function(r) { return r.peer_group === c; });
      IDX.catDims[c] = DIMS.map(function(d) { var v = rs.map(function(r) { return num(r[d]); }).filter(function(x) { return x != null; }); return v.length ? sum(v, Number) / v.length : null; });
    });
  }

  /* ------------------------------------------------------ live PHS weights -- */
  // PHS = weighted sum of the 5 dimensions. Defaults match the engine
  // (25/25/20/15/15). The "Test different PHS priorities" sliders change them.
  var DEFAULT_W = (CFG.PHS_WEIGHTS || [25, 25, 20, 15, 15]).slice();
  var WTS = DEFAULT_W.slice();
  function isDefaultW() { return WTS.every(function(w, i) { return w === DEFAULT_W[i]; }); }
  function wphs(r) { var t = 0; DIMS.forEach(function(d, i) { t += (num(r[d]) || 0) * WTS[i] / 100; }); return t; }
  /** 3-month PHS under the current weights (exactly the sheet value at default weights). */
  function phs3(r) {
    var base = num(r.phs_3m);
    if (base == null || isDefaultW()) return base;
    var hist = (IDX.bySeller[r.seller_id] || []).filter(function(h) { return month(h.month) <= month(r.month); }).slice(-3);
    if (!hist.length) return base;
    var delta = sum(hist, function(h) { return wphs(h) - num(h.phs); }) / hist.length;
    return Math.max(0, Math.min(100, base + delta));
  }
  function phsNow(r) { return isDefaultW() ? num(r.phs) : wphs(r); }

  /* --------------------------------------------------------------- seller -- */
  function status(r) {
    if (bool(r.confirmed_breach)) return { key: 'red', label: 'Breach' };
    if (bool(r.uncertain_breach) || !bool(r.passes_standards)) return { key: 'amber', label: 'At risk' };
    return { key: 'green', label: 'Healthy' };
  }
  function seller(r, m) {
    var st = status(r), w = (m === IDX.watchMonth) ? IDX.watch[r.seller_id] : null, p = IDX.persona[r.seller_id] || {};
    var issues = (r.breach_list ? String(r.breach_list).split(',') : []).map(function(b) { return ISSUE[b.trim()] || b; });
    var dims = DIMS.map(function(d) { return num(r[d]); });
    var cat = IDX.catDims[r.peer_group] || [];
    var weakest = null;
    dims.forEach(function(v, i) { if (v != null && cat[i] != null && (weakest == null || v - cat[i] < dims[weakest] - cat[weakest])) weakest = i; });
    var main = issues[0] ? issues.join(', ') :
      (bool(r.is_borderline) && r.borderline_metrics ? 'Close to the limit on ' + String(r.borderline_metrics).split(',').map(function(b) { return ISSUE[b.trim()] || b; }).join(', ') :
      (weakest != null && dims[weakest] < cat[weakest] ? 'Weak on ' + DIM_NAMES[weakest].toLowerCase() : 'No issue'));
    if (!main || (main === 'No issue' && !bool(r.passes_standards))) main = 'Need more info';
    var v = (m === IDX.v3Month) ? IDX.v3[r.seller_id] : null;
    var pc = function(x) { x = num(x); return x == null ? null : x * 100; };
    var ops = null;
    if (r.late_dispatch_rate != null || r.order_defect_rate != null) {     // engine_scorecard, every month
      ops = { odr: pc(r.order_defect_rate), lateDisp: pc(r.late_dispatch_rate), negRev: pc(r.negative_review_rate),
        avgReview: num(r.avg_review_score), dispDays: num(r.dispatch_days_median), freightShare: pc(r.freight_share),
        orders: num(r.orders_resolved), carrierLate: null, cancels: null, freight: null };
    }
    if (v) {                                                                // courier detail (Aug 2018 only)
      ops = ops || { odr: num(v.raw_odr_pct), lateDisp: num(v.late_dispatch_pct), negRev: num(v.neg_review_pct), avgReview: num(v.avg_review_score), dispDays: num(v.dispatch_median_days), orders: num(v.orders_resolved_aug) };
      ops.carrierLate = num(v.carrier_late_delivery_pct); ops.cancels = num(v.canceled_n); ops.freight = num(v.freight_idx_ols);
      ops.city = v.city; ops.state = v.state; ops.carrierOnly = bool(v.carrier_only_false_flag);
    }
    // Confidence: order volume + a 95% range on the defect rate (Wilson), so small sellers aren't over-read.
    var n = num(r.orders_resolved), pd = num(r.order_defect_rate), conf = null;
    if (r.confidence || n != null) {
      conf = { level: r.confidence || (n >= 50 ? 'High' : n >= 15 ? 'Medium' : 'Low'), orders: n };
      if (n && pd != null) {
        var z = 1.96, den = 1 + z * z / n, ctr = (pd + z * z / (2 * n)) / den, half = z * Math.sqrt(pd * (1 - pd) / n + z * z / (4 * n * n)) / den;
        conf.defect = pd * 100; conf.lo = Math.max(0, ctr - half) * 100; conf.hi = Math.min(1, ctr + half) * 100;
      }
    }
    var flags = [];
    if (ops) {
      if (ops.odr > STD.odr) flags.push({ k: 'odr', label: 'Overall defects', v: ops.odr, lim: STD.odr, unit: '%' });
      if (ops.lateDisp > STD.lateDisp) flags.push({ k: 'late_dispatch', label: 'Late shipping', v: ops.lateDisp, lim: STD.lateDisp, unit: '%' });
      if (ops.negRev > STD.negRev) flags.push({ k: 'neg_review', label: 'Bad reviews', v: ops.negRev, lim: STD.negRev, unit: '%' });
      if (ops.cancels >= 2) flags.push({ k: 'cancel', label: 'Repeated cancels', v: ops.cancels, lim: 1, unit: '' });
    }
    var hist = IDX.bySeller[r.seller_id] || [];
    var prevRow = hist.filter(function(h) { return month(h.month) < m; }).pop();
    var suddenDrop = bool(r.anomaly_flag) && !!prevRow && bool(prevRow.passes_standards);
    var real = bool(r.confirmed_breach) ? 'Yes' : (!bool(r.passes_standards) ? 'Not yet sure' : 'Need more info');
    var why = whyFlagged(r, hist, m, dims, ops, suddenDrop);
    return {
      id: String(r.seller_id).slice(0, 8), fullId: String(r.seller_id), category: r.peer_group,
      status: st.key, statusLabel: st.label, phs3: phs3(r), phs: phsNow(r), trend: r.trend_label || r.trend || 'Need more info',
      passes: bool(r.passes_standards), confirmed: bool(r.confirmed_breach), real: real,
      tile: TILE[action(r.recommended_action)] || 'coach', suddenDrop: suddenDrop,
      slipping: bool(r.passes_standards) && /Declin/.test(r.trend_label || ''),
      ops: ops, flags: flags, breaches: r.breach_list ? String(r.breach_list).split(',').map(function(b) { return b.trim(); }) : [],
      action: action(r.recommended_action) || 'Need more info', issues: issues, mainIssue: main,
      gmv: num(r.gmv), gmv3: num(r.gmv_3m),
      risk: w ? (num(w.pred_overall_risk_prob) || 0) * 100 : null,
      expected: w ? num(w.expected_gmv_at_risk_brl) : null,
      dims: dims, catDims: cat, weakest: weakest, dimNames: DIM_NAMES,
      persona: p.persona_tier || null, playbook: p.playbook || null, conf: conf, why: why,
      history: hist.filter(function(h) { return month(h.month) <= m; }).map(function(h) { return { m: month(h.month), v: phs3(h) }; })
    };
  }
  /** Plain-English reasons, ordered like the engine's top risk drivers (dispatch speed, past breaches, negative reviews). */
  function whyFlagged(r, hist, m, dims, ops, suddenDrop) {
    var out = [];
    (r.breach_list ? String(r.breach_list).split(',') : []).forEach(function(b) {
      b = b.trim();
      var val = ops ? { late_dispatch: ops.lateDisp, odr: ops.odr, neg_review: ops.negRev }[b] : null;
      var lim = { late_dispatch: STD.lateDisp, odr: STD.odr, neg_review: STD.negRev }[b];
      out.push((ISSUE[b] || b) + (val != null && lim != null && val > lim ? ' ' + val.toFixed(0) + '%' : ' (3-month average)'));
    });
    if (dims[2] != null && dims[2] < 35) out.push('slow dispatch (speed score ' + dims[2].toFixed(0) + ')');
    var past = hist.filter(function(h) { return month(h.month) < m; }).slice(-6);
    var fails = past.filter(function(h) { return !bool(h.passes_standards); }).length;
    if (fails >= 2) out.push('broke a rule in ' + fails + ' of the last ' + past.length + ' months');
    if (ops && ops.negRev != null && ops.negRev >= 15 && !/neg_review/.test(r.breach_list || '')) out.push('bad reviews ' + ops.negRev.toFixed(0) + '%');
    if (suddenDrop) out.push('sudden drop vs last month');
    if (/Declin/.test(r.trend_label || r.trend || '')) out.push('score trending down');
    return out.slice(0, 3);
  }
  var STD = { odr: 33, lateDisp: 18, negRev: 22 };
  var TILE = { 'Promote / Protect': 'protect', 'Grow': 'grow', 'Coach urgently': 'fix', 'Review / Offboard': 'replace', 'Coach': 'coach' };

  /* ------------------------------------------------------------- snapshot -- */
  function rowsFor(m, cat) {
    return tab('scorecard').filter(function(r) { return month(r.month) === m && (!cat || r.peer_group === cat); });
  }
  function metrics(rows) {
    var tot = sum(rows, function(r) { return num(r.gmv); });
    var ok = sum(rows.filter(function(r) { return bool(r.passes_standards); }), function(r) { return num(r.gmv); });
    return {
      sellers: rows.length,
      healthy: tot ? ok / tot * 100 : null,
      atRisk: tot - ok,
      pass: rows.length ? rows.filter(function(r) { return bool(r.passes_standards); }).length / rows.length * 100 : null,
      confirmed: rows.filter(function(r) { return bool(r.confirmed_breach); }).length,
      uncertain: rows.filter(function(r) { return !bool(r.confirmed_breach) && (bool(r.uncertain_breach) || !bool(r.passes_standards)); }).length
    };
  }
  function prevMonth(m) {
    var all = IDX.execMonths, i = all.indexOf(m);
    return i > 0 ? all[i - 1] : null;
  }

  function snapshot(m, cat) {
    m = IDX.months.indexOf(m) >= 0 ? m : IDX.latest;
    var rows = rowsFor(m, cat);
    var cur = metrics(rows);
    var pm = prevMonth(m), prev = pm ? (cat ? metrics(rowsFor(pm, cat)) : execMetrics(pm)) : null;
    if (prev && prev.sellers === 0) prev = null;
    var sellers = rows.map(function(r) { return seller(r, m); });
    var isLatest = m === IDX.watchMonth;
    var expected = isLatest ? sum(sellers, function(s) { return s.expected; }) : null;

    // Categories for this month (not narrowed by the category filter).
    var all = rowsFor(m, null);
    var categories = IDX.categories.map(function(c) {
      var rs = all.filter(function(r) { return r.peer_group === c; }), mt = metrics(rs);
      return { name: c, sellers: mt.sellers, pass: mt.pass, healthy: mt.healthy,
        salesInBreach: sum(rs.filter(function(r) { return !bool(r.passes_standards); }), function(r) { return num(r.gmv_3m); }),
        breaches: mt.confirmed + mt.uncertain };
    }).filter(function(c) { return c.sellers > 0; });

    // Act now: anyone not healthy, or flagged to coach urgently / review.
    var actNow = sellers.filter(function(s) { return s.status !== 'green' || s.action === 'Coach urgently' || s.action === 'Review / Offboard'; })
      .sort(function(a, b) { return (b.expected || 0) - (a.expected || 0) || (b.gmv3 || 0) - (a.gmv3 || 0); });

    return {
      month: m, category: cat || null, isLatest: isLatest, latest: IDX.latest,
      cur: cur, prev: prev, prevMonth: pm, expected: expected,
      sellers: sellers, categories: categories, actNow: actNow,
      trend: trend(cat), insights: insights(m, cat, cur, prev, sellers, categories, pm)
    };
  }
  function execMetrics(m) {
    var r = IDX.exec[m]; if (!r) return null;
    return { sellers: num(r.scored_sellers), healthy: num(r.healthy_sales_share_pct), atRisk: num(r.sales_at_risk_brl), pass: num(r.pass_rate_pct) };
  }

  /* ---------------------------------------------------------------- trend -- */
  function trend(cat) {
    if (!cat) return IDX.execMonths.map(function(m) { var x = execMetrics(m); return { m: m, healthy: x.healthy, pass: x.pass }; });
    return IDX.months.map(function(m) { var x = metrics(rowsFor(m, cat)); return { m: m, healthy: x.healthy, pass: x.pass }; });
  }

  /* ------------------------------------------------------------- insights -- */
  // Each insight: { tag, title, body, tone: 'good'|'warn'|'bad'|'info', value? }
  function insights(m, cat, cur, prev, sellers, categories, pm) {
    var out = [];
    var gmv3 = sum(sellers, function(s) { return s.gmv3; });

    // 1. Where the money is: sellers to coach urgently.
    var urgent = sellers.filter(function(s) { return s.action === 'Coach urgently'; });
    if (urgent.length) {
      var ug = sum(urgent, function(s) { return s.gmv3; });
      out.push({ tag: 'Biggest lever', tone: 'warn', money: ug,
        title: urgent.length + ' high-value seller' + (urgent.length > 1 ? 's' : '') + ' need urgent coaching',
        body: 'They carry {money} of 3-month sales (' + (gmv3 ? (ug / gmv3 * 100).toFixed(0) : 0) + '% of the total) and are failing at least one standard. Fixing them protects the most revenue.' });
    }

    // 2. Root cause.
    var counts = {}, breaching = sellers.filter(function(s) { return s.issues.length; });
    breaching.forEach(function(s) { s.issues.forEach(function(i) { counts[i] = (counts[i] || 0) + 1; }); });
    var top = Object.keys(counts).sort(function(a, b) { return counts[b] - counts[a]; })[0];
    if (top) {
      out.push({ tag: 'Root cause', tone: 'bad',
        title: top + ': ' + counts[top] + ' of ' + breaching.length + ' sellers below standard',
        body: top === 'Late shipping' ? 'Dispatch is in the seller’s control, and slow dispatch lowers review scores in 7 of 8 categories. Coach handling time first.' :
          'This is the most common reason sellers fall below the standard this month.' });
    }

    // 3. Category hotspot (only meaningful across categories).
    if (!cat && categories.length) {
      var byMoney = categories.slice().sort(function(a, b) { return b.salesInBreach - a.salesInBreach; })[0];
      var byPass = categories.slice().sort(function(a, b) { return a.pass - b.pass; })[0];
      out.push({ tag: 'Hotspot', tone: 'warn', money: byMoney.salesInBreach,
        title: byMoney.name + ' has the most sales in breach',
        body: '{money} of 3-month sales sit with sellers below standard.' + (byPass.name !== byMoney.name ? ' ' + byPass.name + ' has the lowest pass rate (' + byPass.pass.toFixed(0) + '%).' : '') });
    }

    // 4. Direction of travel.
    if (prev && prev.healthy != null && cur.healthy != null) {
      var d = cur.healthy - prev.healthy;
      out.push({ tag: 'Trend', tone: d >= 0 ? 'good' : 'bad',
        title: 'Healthy sales share ' + (d >= 0 ? 'rose ' : 'fell ') + Math.abs(d).toFixed(1) + ' pts vs last month',
        body: !cat ? (m === '2018-03' ? 'This is the low point of the period: a carrier disruption delayed deliveries across the marketplace.' :
          m < '2018-03' ? 'Watch March 2018: a carrier disruption pushed the share down to 48%.' :
          'The low point was 48% in March 2018, when a carrier disruption delayed deliveries; it has recovered since.') :
          'Compared with ' + labelMonth(pm) + ', for ' + cat + ' only.' });
    }

    // 5. Why trust the score (from the 2017 → 2018 backtest).
    var bt = tab('backtest');
    var bottom = bt.filter(function(b) { return /Bottom/.test(b.tier_2017); })[0], topT = bt.filter(function(b) { return /Top/.test(b.tier_2017); })[0];
    if (bottom && topT) {
      out.push({ tag: 'Why trust it', tone: 'info',
        title: 'The score predicts next year’s quality',
        body: 'Sellers in the top 2017 tier had a ' + num(topT.odr_2018_pct).toFixed(0) + '% defect rate in 2018, against ' + num(bottom.odr_2018_pct).toFixed(0) + '% for the bottom tier.' });
    }
    return out.slice(0, 4);
  }

  function labelMonth(m) {
    if (!m) return '';
    var d = new Date(m + '-01T00:00:00Z');
    return d.toLocaleString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });
  }

  /* ------------------------------------------------------- vendor level -- */
  /** Every seller in a month (optionally one category), as seller cards. */
  function sellersFor(m, cat) { return rowsFor(m, cat).map(function(r) { return seller(r, m); }); }

  /** Average 3-month health score of a category in a month. */
  function catAvg(m, cat) {
    var v = rowsFor(m, cat).map(function(r) { return phs3(r); }).filter(function(x) { return x != null; });
    return v.length ? sum(v, Number) / v.length : null;
  }

  /** Everything the vendor scorecard needs for one seller in one month. */
  function sellerView(fullId, m) {
    var rows = IDX.bySeller[fullId] || [];
    var r = rows.filter(function(x) { return month(x.month) === m; })[0];
    if (!r) return { missing: true, months: rows.map(function(x) { return month(x.month); }) };
    var s = seller(r, m);
    var peers = rowsFor(m, r.peer_group).map(function(x) { return { id: x.seller_id, v: phs3(x) }; })
      .filter(function(x) { return x.v != null; }).sort(function(a, b) { return b.v - a.v; });
    var rank = peers.map(function(x) { return x.id; }).indexOf(fullId) + 1;
    var prevRow = rows.filter(function(x) { return month(x.month) < m; }).pop();
    var hist = rows.filter(function(x) { return month(x.month) <= m; }).map(function(x) {
      var mm = month(x.month); return { m: mm, healthy: phs3(x), pass: catAvg(mm, r.peer_group) };
    });
    var peerList = sellersFor(m, r.peer_group).filter(function(x) { return x.fullId !== fullId && x.status !== 'green'; })
      .sort(function(a, b) { return (b.gmv3 || 0) - (a.gmv3 || 0); }).slice(0, 5);
    return { s: s, prev: prevRow ? phs3(prevRow) : null, prevMonth: prevRow ? month(prevRow.month) : null,
      catAvg: catAvg(m, r.peer_group), rank: rank, of: peers.length, history: hist, peers: peerList,
      months: rows.map(function(x) { return month(x.month); }) };
  }

  /** Searchable list of all sellers: [{ fullId, id, category, months }] */
  function sellerIndex() {
    return Object.keys(IDX.bySeller).map(function(k) {
      var rs = IDX.bySeller[k];
      return { fullId: k, id: k.slice(0, 8), category: rs[rs.length - 1].peer_group, months: rs.map(function(x) { return month(x.month); }) };
    }).sort(function(a, b) { return a.id < b.id ? -1 : 1; });
  }

  /* ============================================================ personas == */
  function median(a) { a = a.filter(function(x) { return x != null; }).sort(function(x, y) { return x - y; }); if (!a.length) return null; var h = a.length >> 1; return a.length % 2 ? a[h] : (a[h - 1] + a[h]) / 2; }
  function mean(a) { a = a.filter(function(x) { return x != null; }); return a.length ? sum(a, Number) / a.length : null; }
  function gsum(a) { return sum(a, function(s) { return s.gmv; }); }
  function g3sum(a) { return sum(a, function(s) { return s.gmv3; }); }
  var BREACH_LABEL = { late_dispatch: 'Late shipping', neg_review: 'Bad reviews', odr: 'Overall defects', cancel: 'Repeated cancels' };

  /** Monthly healthy vs at-risk sales (whole marketplace from exec tab, or one category from the scorecard). */
  function monthlySales(cat) {
    if (!cat) return IDX.execMonths.map(function(m) {
      var r = IDX.exec[m], share = num(r.healthy_sales_share_pct), risk = num(r.sales_at_risk_brl);
      var total = share != null && share < 100 ? risk / (1 - share / 100) : risk;
      return { m: m, healthy: total - risk, risk: risk, share: share, pass: num(r.pass_rate_pct) };
    });
    return IDX.months.map(function(m) {
      var rs = rowsFor(m, cat), tot = sum(rs, function(r) { return num(r.gmv); });
      var ok = sum(rs.filter(function(r) { return bool(r.passes_standards); }), function(r) { return num(r.gmv); });
      return { m: m, healthy: ok, risk: tot - ok, share: tot ? ok / tot * 100 : null, pass: metrics(rs).pass };
    });
  }

  function persona(m, cat) {
    m = IDX.months.indexOf(m) >= 0 ? m : IDX.latest;
    var rows = rowsFor(m, cat), cur = metrics(rows);
    var sellers = rows.map(function(r) { return seller(r, m); });
    var hasForecast = m === IDX.watchMonth;
    var hasOps = rows.some(function(r) { return r.late_dispatch_rate != null; }) || (m === IDX.v3Month && !!RAW.v3);
    var totG = gsum(sellers);

    /* ---------- executive ---------- */
    var tiles = ['protect', 'grow', 'fix', 'replace', 'coach'].reduce(function(o, k) {
      var xs = sellers.filter(function(s) { return s.tile === k; });
      o[k] = { n: xs.length, gmv3: g3sum(xs), sellers: xs.sort(function(a, b) { return (b.gmv3 || 0) - (a.gmv3 || 0); }) };
      return o;
    }, {});
    var failing = sellers.filter(function(s) { return !s.passes; }).sort(function(a, b) { return (b.gmv || 0) - (a.gmv || 0); });
    var okG = gsum(sellers.filter(function(s) { return s.passes; }));
    var w5 = gsum(failing.slice(0, 5)), w10 = gsum(failing.slice(5, 10));
    var waterfall = totG ? { now: okG / totG * 100, top5: w5 / totG * 100, next5: w10 / totG * 100, after: (okG + w5 + w10) / totG * 100,
      top5ids: failing.slice(0, 5), next5ids: failing.slice(5, 10) } : null;
    var y2017 = IDX.execMonths.filter(function(x) { return x.indexOf('2017') === 0; }).map(function(x) { return num(IDX.exec[x].healthy_sales_share_pct); });
    var bt = tab('backtest');
    var topT = bt.filter(function(b) { return /Top/.test(b.tier_2017); })[0], botT = bt.filter(function(b) { return /Bottom/.test(b.tier_2017); })[0];

    /* ---------- partner manager ---------- */
    var medG3 = {};
    IDX.categories.forEach(function(c) { medG3[c] = median(sellers.filter(function(s) { return s.category === c; }).map(function(s) { return s.gmv3; })); });
    var bigFix = sellers.filter(function(s) { return !s.passes && (s.gmv3 || 0) >= (medG3[s.category] || 0); });
    var drops = sellers.filter(function(s) { return s.suddenDrop; });
    var slipping = sellers.filter(function(s) { return s.slipping; });
    var wrong = {}; failing.forEach(function(s) { s.breaches.forEach(function(b) { wrong[b] = (wrong[b] || 0) + 1; }); });
    var wrongList = Object.keys(BREACH_LABEL).map(function(k) { return { k: k, label: BREACH_LABEL[k], n: wrong[k] || 0 }; }).sort(function(a, b) { return b.n - a.n; });
    var callList = sellers.filter(function(s) { return !s.passes || s.suddenDrop || s.slipping; })
      .sort(function(a, b) { return (b.expected || 0) - (a.expected || 0) || (b.gmv3 || 0) - (a.gmv3 || 0); });
    var courier = Object.keys(IDX.market).sort().map(function(k) { var r = IDX.market[k]; return { m: k, seller: num(r.late_dispatch_rate) * 100, courier: num(r.late_delivery_rate) * 100 }; });
    if (!courier.length) courier = IDX.v3Exec.map(function(r) { return { m: r.month, seller: num(r.mkt_late_dispatch_rate) * 100, courier: num(r.mkt_late_delivery_rate) * 100 }; });
    var mk = IDX.market[m];

    /* ---------- procurement ---------- */
    var byG = sellers.slice().sort(function(a, b) { return (b.gmv || 0) - (a.gmv || 0); });
    var topN = Math.max(1, Math.ceil(byG.length * 0.1));
    var withOps = sellers.filter(function(s) { return s.ops && s.ops.freightShare != null && s.ops.lateDisp != null; });
    var avgCost = mean(withOps.map(function(s) { return s.ops.freightShare; })), avgOnTime = mean(withOps.map(function(s) { return 100 - s.ops.lateDisp; }));
    withOps.forEach(function(s) {
      var cheap = s.ops.freightShare <= avgCost, fast = (100 - s.ops.lateDisp) >= avgOnTime;
      s.quad = cheap && fast ? 'keep' : !cheap && fast ? 'negotiate' : cheap && !fast ? 'coach' : 'replace';
    });
    var costly = withOps.filter(function(s) { return s.ops.freightShare > 40 || s.ops.lateDisp > STD.lateDisp || s.ops.dispDays > 3.7; });
    var gW = sum(withOps, function(s) { return s.gmv; });
    var avgFreightW = gW ? sum(withOps, function(s) { return s.gmv * s.ops.freightShare; }) / gW : null;
    var all = rowsFor(m, null).map(function(r) { return seller(r, m); });
    var catMix = IDX.categories.map(function(c) {
      var xs = all.filter(function(s) { return s.category === c; }), t = gsum(xs);
      var healthy = gsum(xs.filter(function(s) { return s.passes && s.phs3 >= 50; })), coach = gsum(xs.filter(function(s) { return s.passes && !(s.phs3 >= 50); }));
      return { name: c, n: xs.length, total: t, healthy: t ? healthy / t * 100 : 0, coach: t ? coach / t * 100 : 0, failing: t ? (t - healthy - coach) / t * 100 : 0 };
    }).filter(function(c) { return c.n; }).sort(function(a, b) { return b.failing - a.failing; });
    var allOk = gsum(all.filter(function(s) { return s.passes; })), allT = gsum(all);
    var weak = sellers.filter(function(s) { return s.phs3 != null && s.phs3 < 50; }).sort(function(a, b) { return (b.gmv3 || 0) - (a.gmv3 || 0); });
    var pairs = weak.map(function(s) {
      var pool = all.filter(function(x) { return x.category === s.category && x.fullId !== s.fullId && x.passes; }).sort(function(a, b) { return (b.phs3 || 0) - (a.phs3 || 0); });
      var ready = pool.filter(function(x) { return x.phs3 >= 75; });
      return { weak: s, backups: (ready.length ? ready : pool).slice(0, 2), ready: ready.length > 0 };
    });
    var tb = tab('topBottom');
    var grp = function(g) {
      var xs = tb.filter(function(r) { return r.group === g; });
      return xs.length ? { pass: mean(xs.map(function(r) { return num(r.pass_rate) * 100; })), days: mean(xs.map(function(r) { return num(r.disp_med); })), stars: mean(xs.map(function(r) { return num(r.avg_rev); })) } : null;
    };

    return {
      month: m, category: cat || null, hasOps: hasOps, hasForecast: hasForecast, opsMonth: IDX.v3Month, forecastMonth: IDX.watchMonth,
      cur: cur, sellers: sellers, weightsDefault: isDefaultW(),
      exec: {
        avgPhs: mean(sellers.map(function(s) { return s.phs3; })),
        topTier: sellers.filter(function(s) { return s.phs3 >= 75; }).length,
        healthyN: sellers.filter(function(s) { return s.phs3 >= 50; }).length,
        healthy: cur.healthy, atRisk: cur.atRisk, verified: cur.confirmed, uncertain: cur.uncertain,
        tiles: tiles, typicalSales: median(sellers.map(function(s) { return s.gmv3; })),
        monthly: monthlySales(cat), normal2017: mean(y2017), waterfall: waterfall,
        trust: topT && botT ? { top: num(topT.pass_rate_2018_pct), bottom: num(botT.pass_rate_2018_pct) } : null
      },
      segments: segments(), drivers: drivers(),
      pm: {
        marketCourier: mk ? num(mk.late_delivery_rate) * 100 : null,
        bigFix: bigFix, riskNext: hasForecast ? sum(sellers, function(s) { return s.expected; }) : null,
        drops: drops, slipping: slipping, wrong: wrongList, callList: callList, courier: courier
      },
      proc: {
        weakSales: tiles.replace.gmv3, weakN: tiles.replace.n, costly: costly, opsN: withOps.length,
        top10Share: totG ? gsum(byG.slice(0, topN)) / totG * 100 : null, topN: topN,
        avgFreight: avgFreightW, quad: withOps, avgCost: avgCost, avgOnTime: avgOnTime,
        catMix: catMix, marketHealthy: allT ? allOk / allT * 100 : null,
        pairs: pairs, top10: grp('Top 10'), bottom10: grp('Bottom 10')
      }
    };
  }

  /** Seller segments P1-P3 (engine_persona_summary). */
  function segments() {
    return tab('personaSummary').map(function(p) {
      return { name: p.persona_tier || p.persona, playbook: String(p.playbook || '').replace(/^Focus:\s*/, ''), sellers: num(p.sellers), avgPhs: num(p.avg_phs),
        pass: num(p.pass_rate_pct), share: num(p.gmv_share_pct), dims: DIMS.map(function(d) { return num(p[d]); }) };
    });
  }
  var DRIVER_NAME = { dim_speed: 'Dispatch speed score', breach_rate_6m: 'Breaches in last 6 months', negative_review_rate: 'Negative review rate', phs: 'Current health score',
    n_breaches: 'Number of rules broken now', neg_3m: 'Negative reviews (3-month)', breach_rate_3m: 'Breaches in last 3 months', dim_cx: 'Customer experience score',
    tenure: 'Months on the marketplace', disp_3m: 'Dispatch days (3-month)', dim_fulfillment: 'Fulfilment score', dim_price: 'Price score', dim_consistency: 'Consistency score' };
  /** Top risk drivers of a next-month breach (engine_risk_drivers). */
  function drivers() {
    return tab('drivers').map(function(r) { return { key: r.feature, name: DRIVER_NAME[r.feature] || r.feature, coef: num(r.std_coefficient) }; });
  }
  /** Proof & Methods + Insights pages: everything straight from the engine_* tabs. */
  function proof() {
    var hyp = tab('hypothesesAll').map(function(h) {
      var b = num(h.beta), se = num(h.se_clustered), rate = /rate|share/.test(h.key_variable || ''), k = rate ? 0.1 : 1;
      return { name: h.hypothesis, outcome: h.outcome, variable: h.key_variable, beta: b, lo: b - 1.96 * se, hi: b + 1.96 * se, scale: k,
        unit: rate ? 'per +10 pp' : (h.key_variable === 'km_1000' ? 'per +1,000 km' : 'per +1 day'), t: num(h.t_stat), p: num(h.p_value),
        n: num(h.n), sellers: num(h.sellers), result: h.result, plain: h.effect_plain };
    });
    var byGroup = tab('hypotheses').map(function(g) {
      var b = num(g.beta_late_dispatch_total), t = num(g.t_stat), se = t ? Math.abs(b / t) : null;
      return { name: g.peer_group, beta: b, lo: se != null ? b - 1.96 * se : null, hi: se != null ? b + 1.96 * se : null, p: num(g.p_value), n: num(g.n), sig: bool(g.significant) };
    });
    return { checks: tab('summary'), backtest: tab('backtest'), tests: tab('backtestTests'), baseline: tab('baseline'), ew: tab('earlyWarning'),
      drivers: drivers(), hyp: hyp, byGroup: byGroup, stability: tab('stability'), sensitivity: tab('sensitivity'), silhouette: tab('silhouette'),
      anomaly: tab('anomaly')[0] || null, calibration: tab('calibration') };
  }
  function insightsList() { return tab('insights'); }

  /** "Behind the numbers": the engine's own validation, straight from the sheet. */
  function validation() {
    var ew = tab('earlyWarning'), sil = tab('silhouette').filter(function(r) { return bool(r.selected); })[0];
    var best = ew.filter(function(r) { return !/Naive/.test(r.Model); }).sort(function(a, b) { return num(b.ROC_AUC) - num(a.ROC_AUC); })[0];
    var naive = ew.filter(function(r) { return /Naive/.test(r.Model); })[0];
    return { checks: tab('summary'), backtest: tab('backtest'), tests: tab('backtestTests'), anomaly: tab('anomaly')[0] || null,
      best: best || null, naive: naive || null, silhouette: sil ? { k: num(sil.k), v: num(sil.silhouette_5dim) } : null };
  }

  window.PSPA_DATA = {
    persona: persona, validation: validation, standards: STD, proof: proof, insightsList: insightsList, segments: segments,
    weights: function() { return WTS.slice(); }, defaultWeights: function() { return DEFAULT_W.slice(); },
    setWeights: function(w) { WTS = w.slice(); }, dimNames: DIM_NAMES,
    hasOps: function() { return !!(RAW && RAW.v3); }, opsMonth: function() { return IDX.v3Month; },
    sellersFor: sellersFor, sellerView: sellerView, sellerIndex: sellerIndex, catAvg: catAvg,
    load: load, snapshot: snapshot, labelMonth: labelMonth,
    months: function() { return IDX.months; }, categories: function() { return IDX.categories; },
    latest: function() { return IDX.latest; }, generatedAt: function() { return RAW && RAW.generatedAt; },
    sellerDetail: function(fullId, m) {
      var r = (IDX.bySeller[fullId] || []).filter(function(x) { return month(x.month) === m; })[0];
      return r ? seller(r, m) : null;
    }
  };
})();
