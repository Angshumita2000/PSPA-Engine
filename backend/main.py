"""PSPA backend: one small HTTP service for Cloud Run (standard library only,
plus google-cloud-firestore in production).

The public website POSTs JSON {action, session, ...} to this service:
  auth          sign in (email, or verified Google ID token)
  request       "New user / Request access" form
  me            who am I
  chat          Stella, the AI helper (RAG + Gemini)
  feedback      consult notes + feedback
  data          dashboard data (only if DATA_VIA_BACKEND is used)
  admin.list    users + requests            (Executive / VP only)
  admin.update  approve, block, change role (Executive / VP only)

Settings come from environment variables, set by the GitHub Action from
GitHub Secrets / Variables (see SETUP.md). Nothing secret is in the website.
"""

import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import threading
import time
import urllib.parse
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import rag
from store import make_store, now

ENV = os.environ
ROLES = ('exec', 'partner', 'procurement')
SESSION_HOURS = 12
MAX_BODY = 20_000


def norm(s):
  return str(s or '').strip().lower()


def valid_email(s):
  return bool(re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+', s or ''))


def csv(name):
  return [x.strip() for x in ENV.get(name, '').split(',') if x.strip()]


SECRET = ENV.get('SESSION_SECRET') or secrets.token_hex(32)
if not ENV.get('SESSION_SECRET'):
  print('WARNING: SESSION_SECRET not set; sessions reset when the service restarts', flush=True)
ADMINS = [norm(x) for x in csv('ADMIN_EMAILS')]
ORIGINS = [o.lower().rstrip('/') for o in csv('ALLOWED_ORIGINS')]   # e.g. https://angshumita2000.github.io
AUTO_APPROVE = ENV.get('AUTO_APPROVE', 'true').lower() == 'true'
NEEDS_APPROVAL = csv('REQUIRE_APPROVAL_FOR')           # e.g. "exec" -> exec requests wait for an admin
ALLOWED_DOMAINS = [norm(x) for x in csv('ALLOWED_EMAIL_DOMAINS')]
GOOGLE_CLIENT_ID = ENV.get('GOOGLE_CLIENT_ID', '')
STORE = make_store()


# --------------------------------------------------------------- session ---
def _b64(b):
  return base64.urlsafe_b64encode(b).decode().rstrip('=')


def _unb64(s):
  return base64.urlsafe_b64decode(s + '=' * (-len(s) % 4))


def is_admin(email):
  """Only the emails in the ADMIN_EMAILS GitHub secret can manage users. Executives are not admins."""
  return norm(email) in ADMINS


def sign(u):
  payload = _b64(json.dumps({'e': u['email'], 'r': u['role'], 'n': u.get('name', ''), 'a': is_admin(u['email']),
                             'x': int((time.time() + SESSION_HOURS * 3600) * 1000)}).encode())
  return payload + '.' + _b64(hmac.new(SECRET.encode(), payload.encode(), hashlib.sha256).digest())


_ok_cache = {}


def verify(tok):
  try:
    payload, sig = str(tok).split('.')
    good = _b64(hmac.new(SECRET.encode(), payload.encode(), hashlib.sha256).digest())
    if not hmac.compare_digest(sig, good):
      return None
    p = json.loads(_unb64(payload))
  except Exception:  # noqa: BLE001
    return None
  if p.get('x', 0) < time.time() * 1000:
    return None
  p['a'] = is_admin(p['e'])                 # always from the server-side list, never trusted from the token
  hit = _ok_cache.get(p['e'])
  if hit and hit[1] > time.time():
    p['r'] = hit[0]
    return p
  u = lookup(p['e'])                       # re-check so removed users lose access within minutes
  if not u or u['status'] != 'Approved':
    return None
  p['r'] = u['role']
  _ok_cache[p['e']] = (u['role'], time.time() + 300)
  return p


_rl, _rl_lock = {}, threading.Lock()


def rate_ok(key, limit, window=600):
  t = time.time()
  with _rl_lock:
    hits = [x for x in _rl.get(key, []) if x > t - window]
    if len(hits) >= limit:
      _rl[key] = hits
      return False
    hits.append(t)
    _rl[key] = hits
    return True


# ----------------------------------------------------------------- users ---
def lookup(email):
  if email in ADMINS:
    return {'email': email, 'role': 'exec', 'name': 'Admin', 'status': 'Approved'}
  u = STORE.get_user(email)
  if not u:
    return None
  u.setdefault('role', 'partner')
  u.setdefault('status', 'Pending')
  return u


def domain_ok(email):
  return not ALLOWED_DOMAINS or email.split('@')[-1] in ALLOWED_DOMAINS


def act_auth(body, ip):
  if not rate_ok('auth:' + ip, 20):
    return {'ok': False, 'reason': 'rate_limited'}
  if body.get('idToken'):
    url = 'https://oauth2.googleapis.com/tokeninfo?id_token=' + urllib.parse.quote(body['idToken'])
    try:
      with urllib.request.urlopen(url, timeout=10) as r:
        t = json.loads(r.read().decode())
    except Exception:  # noqa: BLE001
      return {'ok': False, 'reason': 'bad_token'}
    if not GOOGLE_CLIENT_ID or t.get('aud') != GOOGLE_CLIENT_ID or str(t.get('email_verified')) != 'true':
      return {'ok': False, 'reason': 'bad_token'}
    email = norm(t.get('email'))
  else:
    if GOOGLE_CLIENT_ID:
      return {'ok': False, 'reason': 'google_required'}
    email = norm(body.get('email'))
    if not valid_email(email):
      return {'ok': False, 'reason': 'bad_email'}
  u = lookup(email)
  if not u:
    return {'ok': False, 'reason': 'not_listed'}
  if u['status'] == 'Pending':
    return {'ok': False, 'reason': 'pending'}
  if u['status'] != 'Approved':
    return {'ok': False, 'reason': 'blocked'}
  return {'ok': True, 'session': sign(u), 'user': {'email': email, 'role': u['role'], 'name': u.get('name', ''), 'admin': is_admin(email)}}


def act_request(body, ip):
  if not rate_ok('req:' + ip, 6, 3600):
    return {'ok': False, 'error': 'rate_limited'}
  email, name = norm(body.get('email')), str(body.get('name') or '').strip()[:120]
  if not valid_email(email) or not name:
    return {'ok': False, 'reason': 'missing_fields'}
  if not domain_ok(email):
    return {'ok': False, 'reason': 'domain_not_allowed'}
  cur = lookup(email)
  if cur and cur['status'] in ('Approved', 'Pending', 'Blocked'):
    return {'ok': True, 'status': cur['status'] if cur['status'] != 'Blocked' else 'Pending'}
  role = body.get('role') if body.get('role') in ROLES else 'partner'
  status = 'Approved' if AUTO_APPROVE and role not in NEEDS_APPROVAL else 'Pending'
  STORE.put_user(email, {
    'email': email, 'name': name, 'company': str(body.get('company') or '')[:160], 'role': role,
    'interest': str(body.get('interest') or '')[:200], 'message': str(body.get('message') or '')[:1500],
    'status': status, 'created': now(), 'source': 'request-form',
    'decided_by': 'auto' if status == 'Approved' else '', 'decided_on': now() if status == 'Approved' else None}, merge=False)
  out = {'ok': True, 'status': status}
  if status == 'Approved':
    u = lookup(email)
    out.update({'session': sign(u), 'user': {'email': email, 'role': u['role'], 'name': u.get('name', ''), 'admin': is_admin(email)}})
  return out


def _iso(v):
  return v.isoformat() if hasattr(v, 'isoformat') else v


def act_admin_list(who):
  if not is_admin(who['e']):
    return {'ok': False, 'error': 'forbidden'}
  users = STORE.list_users()
  for a in ADMINS:
    if not any(norm(u.get('email')) == a for u in users):
      users.append({'email': a, 'name': 'Admin (from ADMIN_EMAILS)', 'role': 'exec', 'status': 'Approved', 'admin': True})
  allow = [{'email': u.get('email'), 'name': u.get('name', ''), 'role': u.get('role'), 'status': u.get('status'), 'admin': is_admin(u.get('email')),
            'added_on': _iso(u.get('decided_on') or u.get('created'))} for u in users if u.get('status') in ('Approved', 'Blocked')]
  reqs = [{'timestamp': _iso(u.get('created')), 'name': u.get('name', ''), 'email': u.get('email'), 'company': u.get('company', ''),
           'requested_role': u.get('role'), 'interest': u.get('interest', ''), 'message': u.get('message', ''), 'status': u.get('status')}
          for u in users if u.get('status') in ('Pending', 'Rejected')]
  allow.sort(key=lambda r: str(r['email']))
  reqs.sort(key=lambda r: str(r['timestamp']), reverse=True)
  return {'ok': True, 'allow': allow, 'requests': reqs}


def act_admin_update(who, body):
  if not is_admin(who['e']):
    return {'ok': False, 'error': 'forbidden'}
  email = norm(body.get('email'))
  if not valid_email(email):
    return {'ok': False, 'error': 'bad_email'}
  status = body.get('status') if body.get('status') in ('Approved', 'Blocked', 'Rejected', 'Pending') else None
  role = body.get('role') if body.get('role') in ROLES else None
  if email == who['e'] and status and status != 'Approved':
    return {'ok': False, 'error': 'cannot_block_self'}
  if email in ADMINS and (status in ('Blocked', 'Rejected') or (role and role != 'exec')):
    return {'ok': False, 'error': 'is_owner'}
  data = {'email': email, 'decided_by': who['e'], 'decided_on': now()}
  if status:
    data['status'] = status
  if role:
    data['role'] = role
  if not STORE.get_user(email):
    data.setdefault('status', 'Approved')
    data.setdefault('role', 'partner')
    data['created'] = now()
    data['source'] = 'added-by-admin'
  STORE.put_user(email, data, merge=True)
  _ok_cache.pop(email, None)
  return {'ok': True}


def act_feedback(who, body):
  STORE.add_feedback({'created': now(), 'email': who['e'], 'kind': str(body.get('kind') or '')[:20], 'rating': str(body.get('rating') or '')[:2],
                      'topic': str(body.get('topic') or '')[:200], 'message': str(body.get('message') or '')[:1500]})
  return {'ok': True}


def act_chat(who, body):
  res = rag.answer(who, body)
  try:
    STORE.add_log({'created': now(), 'email': who['e'], 'role': who['r'], 'question': str(body.get('message') or '')[:600],
                   'answered_from_data': bool(res.get('found')), 'sources': ' '.join(res.get('found', []))})
  except Exception as e:  # noqa: BLE001
    print('log error', repr(e)[:200], flush=True)
  res.pop('found', None)
  return res


def route(body, ip):
  action = str(body.get('action') or '')
  if action == 'auth':
    return act_auth(body, ip)
  if action == 'request':
    return act_request(body, ip)
  who = verify(body.get('session'))
  if not who:
    return {'ok': False, 'error': 'session_expired'}
  if not rate_ok(f"{action}:{who['e']}", 30 if action == 'chat' else 120):
    return {'ok': False, 'error': 'rate_limited'}
  if action == 'me':
    return {'ok': True, 'user': {'email': who['e'], 'role': who['r'], 'name': who.get('n', ''), 'admin': who.get('a', False)}}
  if action == 'chat':
    return act_chat(who, body)
  if action == 'feedback':
    return act_feedback(who, body)
  if action == 'data':
    return {'ok': True, 'data': rag.load_data()}
  if action == 'admin.list':
    return act_admin_list(who)
  if action == 'admin.update':
    return act_admin_update(who, body)
  return {'ok': False, 'error': 'unknown_action'}


# ------------------------------------------------------------------ http ---
class Handler(BaseHTTPRequestHandler):
  server_version = 'pspa'

  def _cors(self):
    origin = self.headers.get('Origin', '').lower()
    if not ORIGINS or origin in ORIGINS:
      self.send_header('Access-Control-Allow-Origin', origin or '*')
      self.send_header('Vary', 'Origin')
      self.send_header('Access-Control-Allow-Methods', 'POST, OPTIONS')
      self.send_header('Access-Control-Allow-Headers', 'Content-Type')
      self.send_header('Access-Control-Max-Age', '3600')
    return not ORIGINS or origin in ORIGINS or not origin

  def _send(self, code, obj):
    data = json.dumps(obj, default=str).encode()
    self.send_response(code)
    self._cors()
    self.send_header('Content-Type', 'application/json')
    self.send_header('Cache-Control', 'no-store')
    self.send_header('X-Content-Type-Options', 'nosniff')
    self.send_header('Content-Length', str(len(data)))
    self.end_headers()
    self.wfile.write(data)

  def do_OPTIONS(self):  # noqa: N802
    self.send_response(204)
    self._cors()
    self.end_headers()

  def do_GET(self):  # noqa: N802
    self._send(200, {'ok': True, 'service': 'pspa-backend'})

  def do_POST(self):  # noqa: N802
    origin = self.headers.get('Origin', '').lower()
    if ORIGINS and origin and origin not in ORIGINS:
      return self._send(403, {'ok': False, 'error': 'origin_not_allowed'})
    n = int(self.headers.get('Content-Length') or 0)
    if n > MAX_BODY:
      return self._send(413, {'ok': False, 'error': 'too_large'})
    try:
      body = json.loads(self.rfile.read(n).decode('utf-8') or '{}')
      if not isinstance(body, dict):
        raise ValueError
    except Exception:  # noqa: BLE001
      return self._send(400, {'ok': False, 'error': 'bad_request'})
    ip = (self.headers.get('X-Forwarded-For') or self.client_address[0]).split(',')[0].strip()
    try:
      self._send(200, route(body, ip))
    except Exception as e:  # noqa: BLE001
      print('server error', body.get('action'), repr(e)[:500], flush=True)
      self._send(200, {'ok': False, 'error': 'server_error'})

  def log_message(self, fmt, *args):  # quieter logs, never log bodies
    print('%s %s' % (self.command, self.path), flush=True)


if __name__ == '__main__':
  port = int(ENV.get('PORT', '8080'))
  print(f'PSPA backend on :{port} (store={type(STORE).__name__}, auto_approve={AUTO_APPROVE})', flush=True)
  ThreadingHTTPServer(('0.0.0.0', port), Handler).serve_forever()
