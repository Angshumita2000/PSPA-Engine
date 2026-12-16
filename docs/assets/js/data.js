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
  var ISSUE = { late_dispatch: 'Late dispatch', odr: 'High defect rate', neg_review: 'Negative reviews', cancel: 'Cancellations',
                LateDisp: 'late dispatch', ODR: 'defect rate', NegRev: 'negative reviews', Cancel: 'cancellations' };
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
    index();
    return RAW;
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
    // Category averages of the 5 dimensions (whole year), for seller comparison.
    IDX.catDims = {};
    IDX.categories.forEach(function(c) {
      var rs = sc.filter(function(r) { return r.peer_group === c; });
      IDX.catDims[c] = DIMS.map(function(d) { var v = rs.map(function(r) { return num(r[d]); }).filter(function(x) { return x != null; }); return v.length ? sum(v, Number) / v.length : null; });
    });
  }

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
    return {
      id: String(r.seller_id).slice(0, 8), fullId: String(r.seller_id), category: r.peer_group,
      status: st.key, statusLabel: st.label, phs3: num(r.phs_3m), phs: num(r.phs), trend: r.trend_label || r.trend,
      action: action(r.recommended_action), issues: issues, mainIssue: main,
      gmv: num(r.gmv), gmv3: num(r.gmv_3m),
      risk: w ? (num(w.pred_overall_risk_prob) || 0) * 100 : null,
      expected: w ? num(w.expected_gmv_at_risk_brl) : null,
      dims: dims, catDims: cat, weakest: weakest, dimNames: DIM_NAMES,
      persona: p.persona_tier || null, playbook: p.playbook || null,
      history: (IDX.bySeller[r.seller_id] || []).filter(function(h) { return month(h.month) <= m; }).map(function(h) { return { m: month(h.month), v: num(h.phs_3m) }; })
    };
  }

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
        body: top === 'Late dispatch' ? 'Dispatch is in the seller’s control, and slow dispatch lowers review scores in 7 of 8 categories. Coach handling time first.' :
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
    var v = rowsFor(m, cat).map(function(r) { return num(r.phs_3m); }).filter(function(x) { return x != null; });
    return v.length ? sum(v, Number) / v.length : null;
  }

  /** Everything the vendor scorecard needs for one seller in one month. */
  function sellerView(fullId, m) {
    var rows = IDX.bySeller[fullId] || [];
    var r = rows.filter(function(x) { return month(x.month) === m; })[0];
    if (!r) return { missing: true, months: rows.map(function(x) { return month(x.month); }) };
    var s = seller(r, m);
    var peers = rowsFor(m, r.peer_group).map(function(x) { return { id: x.seller_id, v: num(x.phs_3m) }; })
      .filter(function(x) { return x.v != null; }).sort(function(a, b) { return b.v - a.v; });
    var rank = peers.map(function(x) { return x.id; }).indexOf(fullId) + 1;
    var prevRow = rows.filter(function(x) { return month(x.month) < m; }).pop();
    var hist = rows.filter(function(x) { return month(x.month) <= m; }).map(function(x) {
      var mm = month(x.month); return { m: mm, healthy: num(x.phs_3m), pass: catAvg(mm, r.peer_group) };
    });
    var peerList = sellersFor(m, r.peer_group).filter(function(x) { return x.fullId !== fullId && x.status !== 'green'; })
      .sort(function(a, b) { return (b.gmv3 || 0) - (a.gmv3 || 0); }).slice(0, 5);
    return { s: s, prev: prevRow ? num(prevRow.phs_3m) : null, prevMonth: prevRow ? month(prevRow.month) : null,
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

  window.PSPA_DATA = {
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
