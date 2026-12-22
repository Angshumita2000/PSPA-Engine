/*
  PSPA landing page: a scroll-driven 3D gallery of 10,000 years of trade,
  shown before sign-in.

  Structure (after the Codegrid / Awwwards "3D scroll gallery" pattern):
    intro     full-screen title
    spotlight pinned for SPOT_VH viewports. Era plates fly from the centre
              outward along X / Y / Z (GSAP + ScrollTrigger, smooth scroll by
              Lenis). At ~70% the cover image (today) grows in. The intro title
              fades out word by word (60-75%), the outro title fades in word by
              word (80-95%) using SplitText.
    outro     call to action: Sign in / Consult us.
  Falls back to a plain, readable timeline when motion is reduced or the
  animation libraries are missing.
*/
window.PSPA_LANDING = (function() {
  var CFG = window.PSPA_CONFIG;
  var st = { root: null, lenis: null, triggers: [], splits: [], onResize: null, tick: null };

  function e(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function(c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function canAnimate() {
    return !!(window.gsap && window.ScrollTrigger && window.SplitText) &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches && !/[?&]static=1/.test(location.search);
  }

  function html(L) {
    var eras = L.ERAS.filter(function(x) { return !x.cover; }), cover = L.ERAS.filter(function(x) { return x.cover; })[0];
    return '<div class="ld" id="landing">' +
      '<header class="ld-bar"><a class="ld-mark" href="#/welcome">PSPA<small>Partner health</small></a>' +
        '<nav><a class="ld-link" href="#/consult">Consult us</a><a class="btn btn-primary ld-cta" href="#/signin">Sign in →</a></nav></header>' +
      '<section class="ld-intro"><div class="label">' + e(L.KICKER) + '</div><h1>' + e(L.INTRO_TITLE) + '</h1>' +
        '<p class="ld-lede">' + e(L.INTRO_LEDE) + '</p><div class="ld-scroll label" aria-hidden="true">Scroll ↓</div></section>' +
      '<section class="ld-spot" aria-label="Ten thousand years of marketplaces">' +
        '<div class="ld-stage">' +
          '<div class="ld-images">' + eras.map(function(x, i) {
            return '<figure class="ld-img" data-i="' + i + '"><img src="' + e(x.src) + '" alt="' + e(x.title) + '" loading="eager" decoding="async"><figcaption><b>' + e(x.era) + '</b>' + e(x.title) + '</figcaption></figure>';
          }).join('') + '</div>' +
          (cover ? '<figure class="ld-cover"><img src="' + e(cover.src) + '" alt="' + e(cover.title) + '" decoding="async"><span class="ld-cover-shade"></span></figure>' : '') +
          '<div class="ld-h ld-h-in"><h2>' + e(L.SPOT_TITLE) + '</h2></div>' +
          '<div class="ld-h ld-h-out"><h2>' + e(L.OUTRO_TITLE) + '</h2></div>' +
          '<div class="ld-era" aria-live="off"><span class="ld-era-y num" id="ldYear">' + e(eras[0] ? eras[0].era : '') + '</span><span class="ld-era-t" id="ldTitle">' + e(eras[0] ? eras[0].title : '') + '</span></div>' +
          '<div class="ld-rail" aria-hidden="true"><i id="ldRail"></i></div>' +
        '</div>' +
        // Reader-friendly timeline (used when animation is off; also read by screen readers).
        '<ol class="ld-list">' + L.ERAS.map(function(x) { return '<li><img src="' + e(x.src) + '" alt="" loading="lazy"><div><b>' + e(x.era) + '</b><span>' + e(x.title) + '</span></div></li>'; }).join('') + '</ol>' +
      '</section>' +
      '<section class="ld-outro"><div class="label">PSPA · Partner Synergy &amp; Performance Analytics</div><h2>' + e(L.CTA_TITLE) + '</h2>' +
        '<p class="ld-lede">' + e(L.CTA_LEDE) + '</p>' +
        '<ul class="ld-about">' + (L.ABOUT || []).map(function(f, i) { return '<li><span class="label">0' + (i + 1) + '</span><h3>' + e(f.h) + '</h3><p>' + e(f.p) + '</p>' + (f.link ? '<a class="go-link" href="' + e(f.link) + '">' + e(f.linkText || 'Open') + ' →</a>' : '') + '</li>'; }).join('') + '</ul>' +
        '<div class="row"><a class="btn btn-primary" href="#/signin">Sign in to the dashboard →</a><a class="btn" href="#/consult">New here? Consult us</a></div>' +
        '<p class="fine">Illustrations: AI-generated archival-style plates made for this project. Data: Olist public marketplace dataset, 2017–2018.</p></section>' +
    '</div>';
  }

  function mount(app) {
    destroy();
    var L = CFG.LANDING;
    app.innerHTML = html(L);
    st.root = document.getElementById('landing');
    document.documentElement.classList.add('is-landing');
    window.scrollTo(0, 0);
    // Decode every plate up front so none flies in blank.
    Array.prototype.forEach.call(st.root.querySelectorAll('.ld-img img, .ld-cover img'), function(im) { if (im.decode) im.decode().catch(function() {}); });
    if (!canAnimate()) { st.root.classList.add('ld-static'); return; }
    gsap.registerPlugin(ScrollTrigger, SplitText);
    if (window.Lenis) {
      st.lenis = new Lenis({ autoRaf: false });
      st.lenis.on('scroll', ScrollTrigger.update);
      st.tick = function(t) { if (st.lenis) st.lenis.raf(t * 1000); };
      gsap.ticker.add(st.tick); gsap.ticker.lagSmoothing(0);
    }
    build(L);
    var w = window.innerWidth;
    st.onResize = function() { if (Math.abs(window.innerWidth - w) < 40) return; w = window.innerWidth; kill(); build(L); };
    window.addEventListener('resize', st.onResize);
  }

  function build(L) {
    var root = st.root; if (!root) return;
    var imgs = Array.prototype.slice.call(root.querySelectorAll('.ld-img'));
    var cover = root.querySelector('.ld-cover'), hin = root.querySelector('.ld-h-in h2'), hout = root.querySelector('.ld-h-out h2');
    var yearEl = root.querySelector('#ldYear'), titleEl = root.querySelector('#ldTitle'), rail = root.querySelector('#ldRail');
    var eras = L.ERAS.filter(function(x) { return !x.cover; });
    var mobile = window.innerWidth < 900;
    var sIn = new SplitText(hin, { type: 'words', wordsClass: 'ld-w' }), sOut = new SplitText(hout, { type: 'words', wordsClass: 'ld-w' });
    st.splits.push(sIn, sOut);
    gsap.set(sOut.words, { opacity: 0 });
    gsap.set(cover, { z: -1000, scale: 0, xPercent: -50, yPercent: -50 });

    // Fixed directions (golden-angle spread) so every visit looks the same.
    var n = imgs.length, dirs = imgs.map(function(_, i) {
      var a = i * 2.39996 + 0.6;
      return { x: Math.cos(a), y: Math.sin(a) * (mobile ? 1.2 : 0.75) };
    });
    var scatter = mobile ? 1.15 : 0.55;          // × viewport
    var span = 0.7, win = Math.min(0.3, span * 7 / n), gap = (span - win) / Math.max(1, n - 1);
    imgs.forEach(function(img) { gsap.set(img, { xPercent: -50, yPercent: -50, z: -1600, scale: 0, opacity: 0 }); });

    var lastEra = -1;
    var tr = ScrollTrigger.create({
      trigger: root.querySelector('.ld-spot'), start: 'top top', end: '+=' + (window.innerHeight * (mobile ? 10 : L.SPOT_VH)) + 'px',
      pin: true, pinSpacing: true, scrub: 1,
      onUpdate: function(self) {
        var p = self.progress, vw = window.innerWidth, vh = window.innerHeight;
        imgs.forEach(function(img, i) {
          var t = (p - i * gap) / win;           // 0..1 life of this plate
          var c = Math.max(0, Math.min(1, t));
          var ease = c * c * (3 - 2 * c);
          gsap.set(img, {
            x: dirs[i].x * vw * scatter * ease, y: dirs[i].y * vh * scatter * 1.3 * ease,
            z: -1600 + 3200 * c, scale: c <= 0 ? 0 : 0.35 + ease * 1.1,
            opacity: c <= 0 || c >= 1 ? 0 : Math.min(1, c * 6, (1 - c) * 6)
          });
        });
        var idx = p >= span ? eras.length - 1 : Math.min(eras.length - 1, Math.max(0, Math.floor(Math.max(0, p - win * 0.45) / gap)));
        if (idx !== lastEra && eras[idx]) { lastEra = idx; yearEl.textContent = eras[idx].era; titleEl.textContent = eras[idx].title; }
        rail.style.transform = 'scaleX(' + Math.min(1, p / span) + ')';
        root.classList.toggle('ld-late', p > 0.62);

        // Cover image (today) from 70%.
        var cp = Math.max(0, Math.min(1, (p - 0.7) / 0.18)), ce = 1 - Math.pow(1 - cp, 3);
        gsap.set(cover, { z: -1000 + 1000 * ce, scale: ce, opacity: cp > 0 ? 1 : 0 });

        // Titles, word by word.
        fadeWords(sIn.words, p, 0.6, 0.75, true);
        fadeWords(sOut.words, p, 0.8, 0.95, false);
      }
    });
    st.triggers.push(tr);
    ScrollTrigger.refresh();
  }
  function fadeWords(words, p, a, b, out) {
    var n = words.length, per = (b - a) / n;
    words.forEach(function(w, i) {
      var t = Math.max(0, Math.min(1, (p - (a + i * per)) / per));
      w.style.opacity = out ? 1 - t : t;
    });
  }

  function kill() {
    st.triggers.forEach(function(t) { t.kill(true); }); st.triggers = [];
    st.splits.forEach(function(s) { s.revert(); }); st.splits = [];
  }
  function destroy() {
    if (!st.root && !st.lenis) return;
    kill();
    if (st.tick && window.gsap) gsap.ticker.remove(st.tick);
    if (st.lenis) { st.lenis.destroy(); st.lenis = null; }
    if (st.onResize) window.removeEventListener('resize', st.onResize);
    st.root = null; st.tick = null; st.onResize = null;
    document.documentElement.classList.remove('is-landing');
    window.scrollTo(0, 0);
  }
  return { mount: mount, destroy: destroy, active: function() { return !!st.root; } };
})();
