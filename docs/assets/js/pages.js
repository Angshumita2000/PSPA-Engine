/*
  PSPA pages: Insights (engine_insights) and Proof & methods (engine_summary,
  engine_backtest*, engine_hypotheses*, engine_baseline_comparison,
  engine_early_warning, engine_risk_drivers, engine_stability,
  engine_weight_sensitivity, engine_silhouette, engine_anomaly_summary).
  Same numbers and sections as the Apps Script dashboard's Proof page.
*/
window.PSPA_PAGES = function(UI) {
  var D = UI.D, S = UI.S, e = UI.e, $ = UI.$, $$ = UI.$$, NA = UI.NA || 'Data not available';
  function n(v) { var x = typeof v === 'number' ? v : parseFloat(v); return isNaN(x) ? null : x; }
  function f(v, d) { v = n(v); return v == null ? NA : v.toFixed(d == null ? 1 : d); }
  function fp(p) { p = n(p); return p == null ? NA : p < 0.001 ? '< 0.001' : p.toFixed(3); }
  function pill(ok, text) { return '<span class="' + (ok ? 'pill-ok' : 'pill-warn') + '">' + e(text) + '</span>'; }
  function head(label, title, sub, links) {
    return '<div class="page-title reveal"><div><div class="label">' + e(label) + '</div><h1>' + title + '</h1><p>' + sub + '</p>' +
      (links ? '<p class="fine">' + links + '</p>' : '') + '</div></div>';
  }
  function sec(i, label, title, sub, body) {
    return '<section class="section reveal" style="--i:' + i + '"><div class="section-h"><div><div class="label">' + e(label) + '</div><h2>' + title + '</h2>' + (sub ? '<p>' + sub + '</p>' : '') + '</div></div>' + body + '</section>';
  }
  function finish(v, page) {
    v.insertAdjacentHTML('beforeend', UI.stellaSummary(page));
    $$('[data-stella-sum]', v).forEach(function(b) { b.addEventListener('click', function() {
      var q = page === 'proof' ? 'Summarise why the health score can be trusted, including where it is weaker than the defect rate alone.' : 'Summarise the most important findings and what we should do about them.';
      if (window.PSPA_AGENT) { window.PSPA_AGENT.open(); window.PSPA_AGENT.ask(q); }
    }); });
    UI.bindTips(v);
  }

  /* ============================================================ INSIGHTS == */
  function linkFor(t) {
    t = String(t).toLowerCase();
    if (/hypothes|dispatch|review|freight|deliver|steadier|stab|anomal|score predicts|backtest/.test(t)) return ['#/proof', 'See the evidence in Proof & methods'];
    if (/persona|segment/.test(t)) return ['#/overview', 'See seller segments on the Overview'];
    if (/warning|watchlist|risk|call/.test(t)) return ['#/overview', 'Open the watchlist on the Overview'];
    return ['#/overview', 'Open the Overview'];
  }
  function insights(v) {
    var list = D.insightsList();
    v.innerHTML = head('Insights · from the engine', 'What the data tells us',
      list.length + ' findings from the PSPA engine, each with its evidence and the action we recommend.',
      '<a class="go-link" href="#/proof">How these were tested →</a> · <a class="go-link" href="#/overview">Back to your dashboard →</a>') +
      (list.length ? '<ol class="ins-list reveal" style="--i:1">' + list.map(function(r) {
        var lk = linkFor(r.finding + ' ' + r.evidence);
        return '<li><div><h3>' + e(r.finding || 'Need more info') + '</h3><p><b>Evidence:</b> ' + e(r.evidence || 'Need more info') + '</p>' +
          '<p><b>Action:</b> ' + e(r.action || 'Need more info') + '</p><div class="go"><a class="go-link" href="' + lk[0] + '">' + e(lk[1]) + ' →</a></div></div></li>';
      }).join('') + '</ol>' : '<p class="na-block">Data not available: the engine_insights tab is empty.</p>');
    finish(v, 'insights');
  }

  /* ============================================================== PROOF == */
  function forest(rows, opts) {
    var vals = []; rows.forEach(function(r) { [r.v, r.lo, r.hi].forEach(function(x) { if (x != null) vals.push(x); }); });
    if (!vals.length) return '<p class="na-block">Data not available.</p>';
    var lo = Math.min.apply(null, vals.concat([0])), hi = Math.max.apply(null, vals.concat([0])), pad = (hi - lo) * 0.08 || 0.1;
    lo -= pad; hi += pad;
    var X = function(x) { return ((x - lo) / (hi - lo) * 100).toFixed(2) + '%'; };
    return '<div class="fp">' + rows.map(function(r) {
      return '<div class="fp-row' + (r.sig ? '' : ' ns') + '"><div class="lab"><b>' + e(r.label) + '</b><span>' + e(r.sub || '') + '</span></div>' +
        '<div class="fp-axis" data-tip="' + e(r.label + ': ' + r.v.toFixed(opts.d) + ' ' + opts.unit + ' (95% range ' + (r.lo == null ? NA : r.lo.toFixed(opts.d)) + ' to ' + (r.hi == null ? NA : r.hi.toFixed(opts.d)) + ')') + '">' +
          '<span class="zero" style="left:' + X(0) + '"></span>' +
          (r.lo != null ? '<span class="ci" style="left:' + X(Math.min(r.lo, r.hi)) + ';width:calc(' + X(Math.max(r.lo, r.hi)) + ' - ' + X(Math.min(r.lo, r.hi)) + ')"></span>' : '') +
          '<span class="pt" style="left:' + X(r.v) + '"></span></div>' +
        '<div class="num">' + (r.v > 0 ? '+' : '') + r.v.toFixed(opts.d) + ' ' + '<span class="dim">[' + (r.lo == null ? '…' : r.lo.toFixed(opts.d)) + ', ' + (r.hi == null ? '…' : r.hi.toFixed(opts.d)) + ']</span><br>' + (r.tag || '') + '</div></div>';
    }).join('') + '<div class="fp-scale"><span>' + lo.toFixed(opts.d) + '</span><span>0 = no effect · dot = estimate · line = 95% range · grey = not significant</span><span>' + hi.toFixed(opts.d) + '</span></div></div>';
  }

  function proof(v) {
    var P = D.proof();
    var passN = P.checks.filter(function(c) { return c.status === 'PASS'; }).length;

    // 1. checks
    var checks = '<div class="table-wrap"><table class="table"><thead><tr><th>Check</th><th>Result</th><th>Status</th></tr></thead><tbody>' +
      P.checks.map(function(c) { return '<tr><td>' + e(c.check) + '</td><td class="num">' + e(c.result) + '</td><td>' + pill(c.status === 'PASS', c.status === 'PASS' ? 'Pass' : 'Below target') + '</td></tr>'; }).join('') +
      '</tbody></table></div>';

    // 2. backtest
    var bt = P.backtest, tierCol = ['var(--viz-neg)', 'var(--viz-warn)', 'var(--viz-pos)'];
    var metrics = [['2018 defect rate', 'odr_2018_pct', true], ['2018 late dispatch', 'late_dispatch_2018_pct', true], ['2018 negative reviews', 'neg_review_2018_pct', true], ['2018 pass rate', 'pass_rate_2018_pct', false]];
    var backtest = bt.length ? '<div class="legend" style="margin-bottom:10px">' + bt.map(function(b, i) { return '<span><i class="sq" style="background:' + tierCol[i] + '"></i>' + e(b.tier_2017) + ' 2017 tier (' + f(b.sellers, 0) + ' sellers, PHS ' + f(b.phs_2017 != null ? b.phs_2017 : b.mean_phs_2017) + ')</span>'; }).join('') + '</div>' +
      metrics.map(function(mt) {
        var mx = Math.max.apply(null, bt.map(function(b) { return n(b[mt[1]]) || 0; }).concat([1]));
        return '<div class="pairbar"><div><b>' + mt[0] + '</b><br><span class="dim">' + (mt[2] ? 'lower is better' : 'higher is better') + '</span></div><div class="bars">' +
          bt.map(function(b, i) { return '<i style="width:' + ((n(b[mt[1]]) || 0) / mx * 100) + '%;background:' + tierCol[i] + '" data-tip="' + e(b.tier_2017 + ': ' + f(b[mt[1]]) + '%') + '"></i>'; }).join('') +
          '</div><div class="num">' + bt.map(function(b) { return f(b[mt[1]]) + '%'; }).join(' · ') + '</div></div>';
      }).join('') : '<p class="na-block">Data not available.</p>';
    var tests = P.tests.length ? '<div class="table-wrap" style="margin-top:14px"><table class="table"><thead><tr><th>Test (top vs bottom tier)</th><th class="r">Top</th><th class="r">Bottom</th><th>95% range of the difference</th><th class="r">p</th></tr></thead><tbody>' +
      P.tests.map(function(t) {
        var ci = t.diff_ci95_low == null || t.diff_ci95_low === '' ? 'Not applicable' : '[' + f(t.diff_ci95_low, 3) + ', ' + f(t.diff_ci95_high, 3) + ']';
        return '<tr><td>' + e(t.test) + '</td><td class="r num">' + f(t.top_mean, 3) + '</td><td class="r num">' + f(t.bottom_mean, 3) + '</td><td class="num">' + ci + '</td><td class="r num">' + fp(t.p_value) + '</td></tr>';
      }).join('') + '</tbody></table></div>' : '';

    // 3. hypotheses, split by outcome so effects share one scale
    var rev = P.hyp.filter(function(h) { return h.outcome === 'avg_review_score'; });
    var del = P.hyp.filter(function(h) { return h.outcome !== 'avg_review_score'; });
    var hypRow = function(h, k) {
      return { label: String(h.name).split(':')[0], sub: String(h.name).split(':').slice(1).join(':').trim() + ' · n = ' + f(h.n, 0) + ' seller-months', v: h.beta * k, lo: h.lo * k, hi: h.hi * k,
        sig: h.p != null && h.p < 0.05, tag: (h.p != null && h.p < 0.05 ? pill(true, 'Supported') : pill(false, 'Not significant')) + ' <span class="dim">p ' + fp(h.p) + '</span>' };
    };
    var hyp = (rev.length ? '<h3 class="subh">Effect on average review score <span class="dim">(stars per +10 percentage points)</span></h3>' + forest(rev.map(function(h) { return hypRow(h, 0.1); }), { d: 3, unit: 'stars per +10 pp' }) : '') +
      (del.length ? '<h3 class="subh">Effect on late deliveries <span class="dim">(percentage points per unit)</span></h3>' + forest(del.map(function(h) { return hypRow(h, 100); }), { d: 2, unit: 'pp' }) : '') +
      (P.hyp.length ? '' : '<p class="na-block">Data not available.</p>');

    // 4. by category
    var sigN = P.byGroup.filter(function(g) { return g.sig; }).length, ns = P.byGroup.filter(function(g) { return !g.sig; }).map(function(g) { return g.name; });
    var byCat = P.byGroup.length ? '<p class="callout">Late dispatch lowers reviews in <b>' + sigN + ' of ' + P.byGroup.length + '</b> categories' + (ns.length ? '; <b>' + e(ns.join(', ')) + '</b> ' + (ns.length > 1 ? 'are' : 'is') + ' not significant' : '') + '. Effect per +10 pp of late dispatch, with 95% ranges.</p>' +
      forest(P.byGroup.slice().sort(function(a, b) { return a.beta - b.beta; }).map(function(g) {
        return { label: g.name, sub: 'n = ' + f(g.n, 0) + ' seller-months', v: g.beta * 0.1, lo: g.lo != null ? g.lo * 0.1 : null, hi: g.hi != null ? g.hi * 0.1 : null, sig: g.sig,
          tag: (g.sig ? pill(true, 'Significant') : pill(false, 'Not significant')) + ' <span class="dim">p ' + fp(g.p) + '</span>' };
      }), { d: 3, unit: 'stars per +10 pp' }) : '<p class="na-block">Data not available.</p>';

    // 5. honest baseline
    var bl = P.baseline, OUT = { odr_2018: '2018 defect rate', late_dispatch_2018: '2018 late dispatch', neg_review_2018: '2018 negative reviews', pass_rate_2018: '2018 pass rate', phs_2018: '2018 health score' };
    var phsWins = bl.filter(function(b) { return /PHS/.test(b.better_predictor); }).map(function(b) { return OUT[b['2018_outcome']] || b['2018_outcome']; });
    var baseline = bl.length ? '<div class="legend" style="margin-bottom:8px"><span><i class="sq" style="background:var(--viz-1)"></i>2017 health score (PHS)</span><span><i class="sq" style="background:var(--viz-2)"></i>2017 defect rate alone</span></div>' +
      bl.map(function(b) {
        var a = n(b.rho_PHS_2017), o = n(b.rho_ODR_only_2017), win = /PHS/.test(b.better_predictor);
        return '<div class="pairbar"><div><b>' + e(OUT[b['2018_outcome']] || b['2018_outcome']) + '</b></div><div class="bars">' +
          '<i style="width:' + (a * 100) + '%;background:var(--viz-1)" data-tip="Health score: ' + f(a, 3) + '"></i><i style="width:' + (o * 100) + '%;background:var(--viz-2)" data-tip="Defect rate alone: ' + f(o, 3) + '"></i></div>' +
          '<div class="num">' + f(a, 2) + ' vs ' + f(o, 2) + '<br>' + pill(win, win ? 'Health score better' : 'Defect rate better') + '</div></div>';
      }).join('') +
      '<p class="callout"><b>Honest check:</b> the defect rate on its own predicts some 2018 results slightly better (for example pass rate ' + f((bl.filter(function(b) { return b['2018_outcome'] === 'pass_rate_2018'; })[0] || {}).rho_ODR_only_2017, 2) + ' vs ' + f((bl.filter(function(b) { return b['2018_outcome'] === 'pass_rate_2018'; })[0] || {}).rho_PHS_2017, 2) + '). ' +
        'The health score wins on ' + e(phsWins.join(' and ') || 'Need more info') + ', and it explains <i>why</i> a seller is weak (five areas), not just that it is. Numbers are rank correlations (Spearman ρ) between 2017 values and 2018 outcomes.</p>' : '<p class="na-block">Data not available.</p>';

    // 6. early warning + drivers
    var ew = P.ew.length ? '<div class="table-wrap"><table class="table"><thead><tr><th>Model</th><th class="r">AUC</th><th class="r">PR-AUC</th><th class="r">Lift in top 20%</th></tr></thead><tbody>' +
      P.ew.map(function(m) { return '<tr><td>' + e(m.Model || m.model) + '</td><td class="r num">' + f(m.ROC_AUC != null ? m.ROC_AUC : m.roc_auc, 3) + '</td><td class="r num">' + f(m.PR_AUC != null ? m.PR_AUC : m.pr_auc, 3) + '</td><td class="r num">' + f(m.Lift_Top20pct != null ? m.Lift_Top20pct : m.lift_top20pct, 2) + '×</td></tr>'; }).join('') +
      '</tbody></table></div>' : '<p class="na-block">Data not available.</p>';
    var mx = Math.max.apply(null, P.drivers.map(function(d) { return Math.abs(d.coef || 0); }).concat([0.01]));
    var drv = P.drivers.length ? '<h3 class="subh">Top risk drivers</h3>' + P.drivers.slice(0, 8).map(function(d) {
      return '<div class="hbar"><span class="hbar-l">' + e(d.name) + '</span><div class="hbar-t"><i style="width:' + (Math.abs(d.coef) / mx * 100) + '%;background:' + (d.coef > 0 ? 'var(--bad)' : 'var(--chart-1)') + '"></i></div><span class="num">' + (d.coef > 0 ? '+' : '') + f(d.coef, 2) + '</span></div>';
    }).join('') + '<p class="fine">Standardised coefficients from the early-warning model. Positive = raises next-month breach risk.</p>' : '';

    // 7. stability, sensitivity, segments, anomaly
    var stab = P.stability.length ? '<div class="table-wrap"><table class="table"><thead><tr><th>Score</th><th class="r">Month-to-month ρ</th><th class="r">Avg change</th><th class="r">Action flips</th></tr></thead><tbody>' +
      P.stability.map(function(r) { return '<tr><td>' + e(r.score) + '</td><td class="r num">' + f(r.lag1_spearman, 3) + '</td><td class="r num">' + f(r.mean_abs_change_pts) + ' pts</td><td class="r num">' + f(r.action_flip_rate_pct) + '%</td></tr>'; }).join('') + '</tbody></table></div>' : '';
    var sens = P.sensitivity.length ? '<div class="table-wrap" style="margin-top:14px"><table class="table"><thead><tr><th>Weight scenario</th><th class="r">Rank match vs engine</th><th class="r">Actions changed</th></tr></thead><tbody>' +
      P.sensitivity.map(function(r) { return '<tr><td>' + e(r.scenario) + '</td><td class="r num">' + f(r.spearman_vs_base, 3) + '</td><td class="r num">' + f(r.actions_changed_pct) + '%</td></tr>'; }).join('') + '</tbody></table></div>' : '';
    var sel = P.silhouette.filter(function(s) { return s.selected === true || String(s.selected).toUpperCase() === 'TRUE'; })[0];
    var an = P.anomaly;
    var other = '<div class="facts">' +
      '<div><div class="label">Seller segments</div><div class="v">' + (sel ? 'k = ' + f(sel.k, 0) : NA) + '</div><div class="fine">Silhouette ' + (sel ? f(sel.silhouette_5dim != null ? sel.silhouette_5dim : sel.silhouette, 3) : NA) + ' (target ≥ 0.40): profiles overlap, so segments are descriptive.</div></div>' +
      '<div><div class="label">Anomaly alerts</div><div class="v">' + (an ? f(n(an.test_alert_rate_real) * 100) + '%' : NA) + '</div><div class="fine">' + (an ? 'of 2018 seller-months flagged (budget ' + f(n(an.alert_budget) * 100, 0) + '%); catches ' + f(n(an.test_recall_planted) * 100, 0) + '% of planted drops, ' + f(n(an.test_recall_severe) * 100, 0) + '% of severe ones.' : NA) + '</div></div></div>';

    v.innerHTML = head('Proof & methods', 'Can we trust the health score?',
      'Every number on this page comes straight from the engine’s validation tabs: <b>' + passN + ' of ' + P.checks.length + '</b> checks pass, and we show where it falls short.',
      '<a class="go-link" href="#/insights">What we learned: Insights →</a> · <a class="go-link" href="#/overview">Back to your dashboard →</a>') +
      sec(1, 'Scorecard', 'Seven checks', 'The engine’s own pass / below-target tests.', checks) +
      sec(2, 'Backtest', 'Did 2017’s best sellers stay healthy in 2018?', 'Sellers ranked on their 2017 score, then measured on what actually happened in 2018.', backtest + tests) +
      sec(3, 'Hypotheses H1–H3', 'What drives reviews and late deliveries?', 'Effect sizes from regressions with seller-clustered errors, with 95% confidence ranges.', hyp) +
      sec(4, 'By category', 'Does late dispatch hurt reviews everywhere?', '', byCat) +
      sec(5, 'Honest baseline', 'Is the health score better than the defect rate alone?', 'Mentors asked for this: a simple one-number rule, compared fairly.', baseline) +
      sec(6, 'Early warning', 'How well do we predict next month’s breaches?', 'Models scored on 2018, compared with a naive rule.', ew + drv) +
      sec(7, 'Robustness', 'Is the score steady and the weighting safe?', 'The 3-month score is used for decisions because it is steadier; changing the weights barely changes who is flagged.', stab + sens + other);
    finish(v, 'proof');
  }

  return { insights: insights, proof: proof };
};
