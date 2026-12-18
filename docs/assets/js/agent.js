/*
  Stella — the PSPA helper star. A small floating agent (bottom-right) with a
  chat panel. Answers come from the private backend, which retrieves facts
  from the dashboard data (RAG) and asks Gemini to explain them and tell the
  user where to click. The browser never sees the API key.
*/
window.PSPA_AGENT = (function() {
  var CFG = window.PSPA_CONFIG, API = window.PSPA_API;
  var st = { el: null, open: false, busy: false, history: [], getCtx: null };
  var NAME = CFG.AI_NAME || 'Stella';
  var SUGGEST = {
    exec: ['How healthy is our seller base this month?', 'Which sellers should we fix first?', 'Why can I trust the score?'],
    partner: ['Who should I call this week?', 'How is seller 1025f0e2 doing?', 'Is late shipping the seller’s fault or the courier’s?'],
    procurement: ['Which vendors should we replace?', 'Which category needs backup vendors?', 'What does the shipping cost index mean?']
  };

  function e(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function(c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function star(size) {
    return '<svg class="st-star" viewBox="0 0 64 64" width="' + size + '" height="' + size + '" aria-hidden="true">' +
      '<path class="st-body" d="M32 3c2.6 11.6 7.4 16.4 19 19-11.6 2.6-16.4 7.4-19 19-2.6-11.6-7.4-16.4-19-19C24.6 19.4 29.4 14.6 32 3z" transform="translate(0 8)"/>' +
      '<circle class="st-eye" cx="27.5" cy="30" r="2.1"/><circle class="st-eye" cx="36.5" cy="30" r="2.1"/>' +
      '<path class="st-smile" d="M28.5 35.2c2 1.9 5 1.9 7 0" fill="none" stroke-width="1.8" stroke-linecap="round"/>' +
      '<circle class="st-spark" cx="52" cy="10" r="2.2"/><circle class="st-spark s2" cx="10" cy="50" r="1.6"/></svg>';
  }
  /** Tiny, safe markdown: **bold**, [label](#/page) links to dashboard pages only, line breaks. */
  function md(t) {
    var h = e(t);
    h = h.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
    h = h.replace(/\[([^\]]+)\]\((?:https?:\/\/[^)\s#]*)?(#\/(?:overview|sellers|categories|users|account|feedback|consult))\)/g, '<a href="$2" class="st-link">$1</a>');
    h = h.replace(/(^|[\s(])https?:\/\/[^\s#)]*(#\/(overview|sellers|categories|users|account|feedback|consult))\b/g, function(_, pre, hash, page) {
      return pre + '<a href="' + hash + '" class="st-link">' + page.charAt(0).toUpperCase() + page.slice(1) + '</a>';
    });
    h = h.replace(/(^|\n)(Where to find it:)/g, '$1<span class="st-where">$2</span>');
    return h.replace(/\n/g, '<br>');
  }
  function smallTalk(q) {
    var s = q.toLowerCase().trim();
    if (/^(hi|hello|hey|hiya|namaste|good (morning|afternoon|evening))\b/.test(s)) return 'Hello! I’m ' + NAME + '. Ask me about your sellers, a category or a month, or how to find something in the dashboard.';
    if (/how are you|how’s it going|how is it going/.test(s)) return 'I’m shining, thanks for asking! How can I help with your sellers today?';
    if (/^(thanks|thank you|thx|ty)\b/.test(s)) return 'You’re welcome! Anything else I can look up?';
    if (/^(bye|goodbye|see you)\b/.test(s)) return 'Bye for now! I’ll be right here in the corner.';
    return null;
  }

  function mount() {
    var user = window.PSPA_API && (CFG.DEMO_MODE || API.info());
    if (st.el || !document.querySelector('.shell')) return;
    if (!user && !CFG.DEMO_MODE) return;
    var el = document.createElement('div');
    el.className = 'st'; el.id = 'stella';
    el.innerHTML =
      '<button class="st-fab" id="stFab" type="button" aria-expanded="false" aria-controls="stPanel" title="Ask ' + e(NAME) + '">' + star(40) + '<span class="st-hello" id="stHello">Need a hand?</span></button>' +
      '<section class="st-panel" id="stPanel" role="dialog" aria-label="' + e(NAME) + ', your PSPA helper" hidden>' +
        '<header class="st-head">' + star(28) + '<div><b>' + e(NAME) + '</b><span>Answers from your dashboard data</span></div><button class="st-x" id="stClose" type="button" aria-label="Close">×</button></header>' +
        '<div class="st-log" id="stLog" aria-live="polite"></div>' +
        '<div class="st-chips" id="stChips"></div>' +
        '<form class="st-form" id="stForm"><label class="sr-only" for="stIn">Message ' + e(NAME) + '</label><input id="stIn" class="st-in" autocomplete="off" maxlength="600" placeholder="Ask about a seller, month or category…"><button class="st-send" type="submit" aria-label="Send">↑</button></form>' +
        '<p class="st-fine">' + e(NAME) + ' only uses PSPA data. If something isn’t in the data, she’ll say so.</p>' +
      '</section>';
    document.body.appendChild(el);
    st.el = el;
    el.querySelector('#stFab').addEventListener('click', function() { toggle(); });
    el.querySelector('#stClose').addEventListener('click', function() { toggle(false); });
    el.querySelector('#stForm').addEventListener('submit', function(ev) { ev.preventDefault(); var i = el.querySelector('#stIn'); send(i.value); i.value = ''; });
    el.addEventListener('keydown', function(ev) { if (ev.key === 'Escape') toggle(false); });
    el.querySelector('#stLog').addEventListener('click', function(ev) { var a = ev.target.closest('.st-link'); if (a && window.innerWidth < 700) toggle(false); });
    setTimeout(function() { var h = el.querySelector('#stHello'); if (h) h.classList.add('gone'); }, 6000);
    if (!st.history.length) greet();
  }
  function unmount() { if (st.el) st.el.remove(); st.el = null; st.open = false; st.history = []; }
  function role() { var c = st.getCtx ? st.getCtx() : {}; return c.role || 'exec'; }
  function greet() {
    var c = st.getCtx ? st.getCtx() : {}, first = String(c.name || c.user || '').split(/[ @.]/)[0];
    add('assistant', 'Hi' + (first ? ' ' + first.charAt(0).toUpperCase() + first.slice(1) : '') + '! I’m ' + NAME + ' ✦ I can look up sellers, categories and months, and show you where things are in the dashboard.', null, true);
    chips(SUGGEST[role()] || SUGGEST.exec);
  }
  function chips(list) {
    var box = st.el && st.el.querySelector('#stChips'); if (!box) return;
    box.innerHTML = list.map(function(q) { return '<button type="button" class="st-chip">' + e(q) + '</button>'; }).join('');
    Array.prototype.forEach.call(box.querySelectorAll('.st-chip'), function(b) { b.addEventListener('click', function() { send(b.textContent); }); });
  }
  function toggle(force) {
    if (!st.el) return;
    st.open = force == null ? !st.open : force;
    var p = st.el.querySelector('#stPanel'), f = st.el.querySelector('#stFab');
    p.hidden = !st.open; f.setAttribute('aria-expanded', st.open); st.el.classList.toggle('on', st.open);
    if (st.open) setTimeout(function() { st.el.querySelector('#stIn').focus(); }, 60);
  }
  function add(who, text, sources, skipHistory) {
    var log = st.el.querySelector('#stLog'), d = document.createElement('div');
    d.className = 'st-msg ' + who;
    d.innerHTML = (who === 'assistant' ? '<span class="st-ava">' + star(20) + '</span>' : '') + '<div class="st-bubble">' + md(text) +
      (sources && sources.length ? '<div class="st-src">Based on: ' + sources.map(e).join(' · ') + '</div>' : '') + '</div>';
    log.appendChild(d); log.scrollTop = log.scrollHeight;
    if (!skipHistory) st.history.push({ role: who, text: text });
    return d;
  }
  async function send(q) {
    q = String(q || '').trim(); if (!q || st.busy) return;
    if (!st.open) toggle(true);
    add('user', q);
    st.el.querySelector('#stChips').innerHTML = '';
    var local = smallTalk(q);
    if (local && (!API.configured() || q.length < 25)) { add('assistant', local); return; }
    if (!API.configured() || CFG.DEMO_MODE) { add('assistant', 'I’m not connected to my data yet, so data is not available for that. The site owner needs to connect the backend (backend/SETUP.md).'); return; }
    st.busy = true;
    var typing = add('assistant', '', null, true); typing.classList.add('typing'); typing.querySelector('.st-bubble').innerHTML = '<i></i><i></i><i></i>';
    var c = st.getCtx ? st.getCtx() : {};
    var res = await API.api('chat', {
      message: q, history: st.history.slice(-7, -1),
      context: { view: c.view, month: c.month, category: c.category, seller: c.seller, persona: c.persona },
      currency: { code: c.currency, inrPerBrl: CFG.INR_PER_BRL, inrPerUsd: CFG.INR_PER_USD }
    });
    typing.remove(); st.busy = false;
    if (res.ok) add('assistant', res.reply, res.sources);
    else add('assistant', res.error === 'rate_limited' ? 'I need a short breather. Please try again in a few minutes.' :
      res.error === 'session_expired' ? 'Your session ended. Please sign in again.' : 'Sorry, I couldn’t reach my data just now. Please try again.');
  }
  return { mount: mount, unmount: unmount, open: function() { mount(); toggle(true); }, ask: send, init: function(getCtx) { st.getCtx = getCtx; } };
})();
