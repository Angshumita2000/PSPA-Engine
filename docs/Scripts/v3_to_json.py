#!/usr/bin/env python3
"""Export the per-seller operating rates from the v3 CausalGuard workbook.

The persona views need numbers that the main sheet does not have: late
dispatch %, carrier late delivery %, negative review %, cancellations,
dispatch days, freight index and average review score per seller, plus the
marketplace monthly late-dispatch / late-delivery rates.

Usage (from the repo root):
    python3 scripts/v3_to_json.py PSPA_v3_CausalGuard_Analysis.xlsx

Writes data/pspa_v3.json. Standard library only.
"""

import json
import os
import sys
from datetime import datetime, timezone

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import xlsx_to_json as X  # noqa: E402  (same folder)
import re  # noqa: E402
import html  # noqa: E402
import zipfile  # noqa: E402

WATCH_COLS = [
    'seller_id', 'peer_group', 'city', 'state', 'region', 'confidence',
    'orders_resolved_aug', 'gmv_aug_brl', 'gmv_3m_brl', 'raw_odr_pct',
    'seller_controlled_odr_pct', 'late_dispatch_pct', 'carrier_late_delivery_pct',
    'neg_review_pct', 'avg_review_score', 'canceled_n', 'dispatch_median_days',
    'freight_idx_ols', 'cat_price_idx', 'pass_rate_6m_pct', 'carrier_only_false_flag',
    'breaches_fair', 'top_3_ml_shap_drivers',
]
EXEC_COLS = ['month', 'split', 'mkt_odr', 'mkt_seller_controlled_odr',
             'mkt_late_dispatch_rate', 'mkt_late_delivery_rate', 'attr_cancel_rate']


def read_tabs(path):
  z = zipfile.ZipFile(path)
  strings = X._shared_strings(z)
  wb = z.read('xl/workbook.xml').decode('utf-8')
  rels = z.read('xl/_rels/workbook.xml.rels').decode('utf-8')
  rel_map = {}
  for m in re.finditer(r'<Relationship ([^>]*)/>', rels):
    a = m.group(1)
    rid = re.search(r'Id="([^"]+)"', a).group(1)
    tgt = re.search(r'Target="([^"]+)"', a).group(1)
    rel_map[rid] = 'xl/' + tgt.lstrip('/').replace('xl/', '', 1)
  tabs = {}
  for m in re.finditer(r'<sheet ([^>]*)/>', wb):
    a = m.group(1)
    name = html.unescape(re.search(r'name="([^"]+)"', a).group(1))
    rid = re.search(r'r:id="([^"]+)"', a).group(1)
    tabs[name] = X._read_sheet(z, rel_map[rid], strings)
  return tabs


def pick(rows, cols):
  return [{c: r.get(c) for c in cols} for r in rows]


def main():
  if len(sys.argv) < 2:
    sys.exit(__doc__)
  src = sys.argv[1]
  dest = sys.argv[2] if len(sys.argv) > 2 else os.path.join(
      os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'pspa_v3.json')
  tabs = read_tabs(src)
  watch_name = next(k for k in tabs if k.startswith('live_watchlist'))
  out = {
      'generatedAt': datetime.now(timezone.utc).isoformat(timespec='seconds'),
      'source': os.path.basename(src),
      'watchMonth': watch_name.replace('live_watchlist_', '').replace('_', '-'),
      'watch': pick(tabs[watch_name], WATCH_COLS),
      'execMonth': pick(tabs['executive_kpis_month'], EXEC_COLS),
  }
  with open(dest, 'w', encoding='utf-8') as f:
    json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
  print('Wrote %s (%d sellers, %d months, %.0f KB)' % (
      dest, len(out['watch']), len(out['execMonth']), os.path.getsize(dest) / 1024))


if __name__ == '__main__':
  main()
