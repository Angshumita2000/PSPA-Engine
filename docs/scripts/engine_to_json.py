#!/usr/bin/env python3
"""Build data/pspa.json from the engine_* tabs of the PSPA engine spreadsheet.

These are the same tabs the Apps Script dashboard reads (engine_scorecard,
engine_exec_monthly, engine_watchlist, engine_insights, engine_hypotheses, ...)
plus marketplace_month. Download the sheet as .xlsx (File > Download >
Microsoft Excel), then from the repo root run:

    python3 docs/scripts/engine_to_json.py ~/Downloads/<sheet>.xlsx

Standard library only. Writes docs/data/pspa.json (only the tabs the site
uses, numbers rounded to 4 decimals to keep the file small).
"""

import json
import os
import sys
from datetime import datetime, timezone

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import xlsx_to_json as X  # noqa: E402

KEEP_PREFIX = ('engine_',)
KEEP_EXTRA = ('marketplace_month',)
DROP = ('engine_data_audit',)   # large, not shown on the site


def _round(v):
  if isinstance(v, float):
    r = round(v, 4)
    return int(r) if r.is_integer() and abs(r) < 1e12 else r
  return v


def main():
  if len(sys.argv) < 2:
    sys.exit(__doc__)
  src = sys.argv[1]
  here = os.path.dirname(os.path.abspath(__file__))
  dest = sys.argv[2] if len(sys.argv) > 2 else os.path.join(here, '..', 'data', 'pspa.json')
  import zipfile, re, html
  z = zipfile.ZipFile(src)
  strings = X._shared_strings(z)
  wb = z.read('xl/workbook.xml').decode('utf-8')
  rels = z.read('xl/_rels/workbook.xml.rels').decode('utf-8')
  rel_map = {}
  for m in re.finditer(r'<Relationship ([^>]*)/>', rels):
    a = m.group(1)
    rel_map[re.search(r'Id="([^"]+)"', a).group(1)] = 'xl/' + re.search(r'Target="([^"]+)"', a).group(1).lstrip('/').replace('xl/', '', 1)
  tabs = {}
  for m in re.finditer(r'<sheet ([^>]*)/>', wb):
    a = m.group(1)
    name = html.unescape(re.search(r'name="([^"]+)"', a).group(1))
    if not (name.startswith(KEEP_PREFIX) or name in KEEP_EXTRA) or name in DROP:
      continue
    rows = X._read_sheet(z, rel_map[re.search(r'r:id="([^"]+)"', a).group(1)], strings)
    tabs[name] = [{k: _round(v) for k, v in r.items()} for r in rows]
    print('  %-32s %5d rows' % (name, len(rows)))
  missing = [t for t in ('engine_scorecard', 'engine_exec_monthly', 'engine_watchlist') if t not in tabs]
  if missing:
    sys.exit('Missing tabs: %s. Is this the PSPA engine spreadsheet?' % ', '.join(missing))
  out = {'generatedAt': datetime.now(timezone.utc).isoformat(timespec='seconds'), 'source': os.path.basename(src), 'tabs': tabs}
  with open(dest, 'w', encoding='utf-8') as f:
    json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
  print('Wrote %s (%d tabs, %.0f KB)' % (dest, len(tabs), os.path.getsize(dest) / 1024))


if __name__ == '__main__':
  main()
