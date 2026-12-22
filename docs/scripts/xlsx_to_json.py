#!/usr/bin/env python3
"""Convert the PSPA Google Sheet (downloaded as .xlsx) into data/pspa.json.

Usage (from the repo root):
    python3 scripts/xlsx_to_json.py ~/Downloads/pspa_analysis_data_fixed_output.xlsx

Standard library only -- no pip install needed. Every tab becomes a list of
row objects keyed by the header row. Numbers become numbers, TRUE/FALSE become
booleans and empty cells become null.
"""

import html
import json
import os
import re
import sys
import zipfile
from datetime import datetime, timezone

NS_REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'


def _shared_strings(z):
  if 'xl/sharedStrings.xml' not in z.namelist():
    return []
  xml = z.read('xl/sharedStrings.xml').decode('utf-8')
  out = []
  for si in re.findall(r'<si>(.*?)</si>', xml, re.S):
    out.append(html.unescape(''.join(re.findall(r'<t[^>]*>([^<]*)</t>', si))))
  return out


def _col_index(ref):
  letters = re.match(r'[A-Z]+', ref).group(0)
  n = 0
  for ch in letters:
    n = n * 26 + (ord(ch) - 64)
  return n - 1


def _convert(v):
  if v is None or v == '':
    return None
  if v in ('TRUE', 'FALSE'):
    return v == 'TRUE'
  try:
    f = float(v)
    return int(f) if f.is_integer() and 'E' not in v.upper() and '.' not in v else f
  except ValueError:
    return v


def _read_sheet(z, path, strings):
  xml = z.read(path).decode('utf-8')
  rows = []
  for row_xml in re.findall(r'<row[^>]*>(.*?)</row>', xml, re.S):
    row = {}
    for m in re.finditer(r'<c ([^>]*?)(?:/>|>(.*?)</c>)', row_xml, re.S):
      attrs, body = m.group(1), m.group(2) or ''
      ref = re.search(r'r="([A-Z]+\d+)"', attrs)
      if not ref:
        continue
      vm = re.search(r'<v>([^<]*)</v>', body)
      if 't="s"' in attrs and vm:
        val = strings[int(vm.group(1))]
      elif 't="inlineStr"' in attrs:
        val = html.unescape(''.join(re.findall(r'<t[^>]*>([^<]*)</t>', body)))
      elif 't="b"' in attrs and vm:
        val = 'TRUE' if vm.group(1) == '1' else 'FALSE'
      else:
        val = html.unescape(vm.group(1)) if vm else ''
      row[_col_index(ref.group(1))] = val
    rows.append(row)
  if not rows:
    return []
  width = max(rows[0].keys()) + 1 if rows[0] else 0
  headers = [rows[0].get(i, '') for i in range(width)]
  records = []
  for r in rows[1:]:
    if not any(str(v).strip() for v in r.values()):
      continue
    records.append({h: _convert(r.get(i, '')) for i, h in enumerate(headers) if h})
  return records


def main():
  if len(sys.argv) < 2:
    sys.exit(__doc__)
  src = sys.argv[1]
  dest = sys.argv[2] if len(sys.argv) > 2 else os.path.join(
      os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'pspa.json')

  z = zipfile.ZipFile(src)
  strings = _shared_strings(z)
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
    records = _read_sheet(z, rel_map[rid], strings)
    if records:
      tabs[name] = records
      print('  %-32s %5d rows' % (name, len(records)))

  out = {
      'generatedAt': datetime.now(timezone.utc).isoformat(timespec='seconds'),
      'source': os.path.basename(src),
      'tabs': tabs,
  }
  os.makedirs(os.path.dirname(os.path.abspath(dest)), exist_ok=True)
  with open(dest, 'w', encoding='utf-8') as f:
    json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
  print('Wrote %s (%d tabs, %.0f KB)' % (dest, len(tabs), os.path.getsize(dest) / 1024))


if __name__ == '__main__':
  main()
