/*
  PSPA backend client. One function, api(action, payload), talks to the
  private Cloud Run backend. The session token comes from the backend after
  the allow-list check and is kept for this browser tab session only.
*/
window.PSPA_API = (function() {
  var CFG = window.PSPA_CONFIG;
  var KEY = 'pspa_session';
  function get() { try { return sessionStorage.getItem(KEY) || localStorage.getItem(KEY) || ''; } catch (x) { return ''; } }
  function set(tok) { try { if (tok) { sessionStorage.setItem(KEY, tok); localStorage.setItem(KEY, tok); } else { sessionStorage.removeItem(KEY); localStorage.removeItem(KEY); } } catch (x) {} }
  /** Session payload (for showing the UI only; the backend re-checks every call). */
  function info() {
    var t = get(); if (!t || t.indexOf('.') < 0) return null;
    try {
      var p = JSON.parse(atob(t.split('.')[0].replace(/-/g, '+').replace(/_/g, '/')));
      if (!p.x || p.x < Date.now()) { set(''); return null; }
      return { email: p.e, role: p.r, name: p.n, admin: !!p.a };
    } catch (x) { return null; }
  }
  function configured() { return !!CFG.BACKEND_URL; }
  async function api(action, payload) {
    if (!configured()) return { ok: false, error: 'not_configured' };
    var body = Object.assign({ action: action, session: get() }, payload || {});
    try {
      // text/plain keeps it a "simple" request (no CORS preflight needed).
      var r = await fetch(CFG.BACKEND_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), redirect: 'follow' });
      var j = await r.json();
      if (j && j.error === 'session_expired') { set(''); window.dispatchEvent(new Event('pspa:signedout')); }
      return j;
    } catch (x) { return { ok: false, error: 'network' }; }
  }
  return { api: api, session: get, setSession: set, info: info, configured: configured };
})();
