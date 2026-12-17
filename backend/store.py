"""Storage for users, feedback and the agent log.

Production: Google Cloud Firestore (STORE=firestore, the default on Cloud Run).
Local tests: an in-memory store (STORE=memory).

Collections (Firestore):
  pspa_users      one document per email: email, name, company, role, status,
                  interest, message, created, decided_by, decided_on, source
  pspa_feedback   consult notes + feedback ratings
  pspa_agent_log  questions asked to the AI helper (no answers)
"""

import datetime as dt
import os
import threading


def now():
  return dt.datetime.now(dt.timezone.utc)


class MemoryStore:
  def __init__(self):
    self.users, self.feedback, self.log = {}, [], []
    self.lock = threading.Lock()

  def get_user(self, email):
    with self.lock:
      u = self.users.get(email)
      return dict(u) if u else None

  def put_user(self, email, data, merge=True):
    with self.lock:
      cur = self.users.get(email, {}) if merge else {}
      cur.update(data)
      self.users[email] = cur

  def list_users(self):
    with self.lock:
      return [dict(u) for u in self.users.values()]

  def add_feedback(self, row):
    with self.lock:
      self.feedback.append(row)

  def add_log(self, row):
    with self.lock:
      self.log.append(row)


class FirestoreStore:
  def __init__(self):
    from google.cloud import firestore  # imported only on Cloud Run
    self.db = firestore.Client(project=os.environ.get('GCP_PROJECT_ID') or None,
                               database=os.environ.get('FIRESTORE_DB', '(default)'))
    self.users = self.db.collection('pspa_users')
    self.fb = self.db.collection('pspa_feedback')
    self.lg = self.db.collection('pspa_agent_log')

  @staticmethod
  def _id(email):
    return email.replace('/', '_')

  def get_user(self, email):
    d = self.users.document(self._id(email)).get()
    return d.to_dict() if d.exists else None

  def put_user(self, email, data, merge=True):
    self.users.document(self._id(email)).set(data, merge=merge)

  def list_users(self):
    return [d.to_dict() for d in self.users.limit(2000).stream()]

  def add_feedback(self, row):
    self.fb.add(row)

  def add_log(self, row):
    self.lg.add(row)


def make_store():
  kind = os.environ.get('STORE', 'firestore').lower()
  return MemoryStore() if kind == 'memory' else FirestoreStore()
