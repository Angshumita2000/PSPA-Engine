/*
  PSPA Engine -- motion system ported from OpenDesign v0.27.4
  (github.com/nexu-io/open-design, tag open-design-v0.27.4, Apache-2.0):
    apps/web/src/motion.ts  -> spring presets + modal/popover/toast/list variants
    apps/web/src/styles/home/*.css -> ease-out-quint cubic-bezier(0.23,1,0.32,1),
                                      typewriter caret, line "mark draw" on hover.

  OpenDesign uses framer-motion springs in React. This static site has no
  framework, so each spring is simulated once here and written out as a CSS
  `linear()` easing curve (with its settle duration). Browsers without
  `linear()` fall back to the ease-out-quint curve OpenDesign uses for CSS.
*/
(function() {
  var root = document.documentElement;
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)';

  /** Simulate a damped spring 0 -> 1 and return { easing: 'linear(...)', ms }. */
  function spring(stiffness, damping, mass) {
    var x = 0, v = 0, dt = 1 / 240, t = 0, samples = [0], still = 0;
    while (t < 2) {
      var a = (-stiffness * (x - 1) - damping * v) / mass;
      v += a * dt; x += v * dt; t += dt;
      if (Math.round(t * 240) % 4 === 0) samples.push(x);   // 60 samples / s
      if (Math.abs(x - 1) < 0.001 && Math.abs(v) < 0.01) { if (++still > 12) break; } else still = 0;
    }
    samples[samples.length - 1] = 1;
    var pts = samples;  // ~60 points per second of motion; linear() interpolates between them
    return { easing: 'linear(' + pts.map(function(p) { return +p.toFixed(4); }).join(', ') + ')', ms: Math.round(t * 1000) };
  }

  var supportsLinear = window.CSS && CSS.supports && CSS.supports('transition-timing-function', 'linear(0, 1)');
  // Presets straight from motion.ts
  var presets = {
    spring:  spring(500, 30, 0.8),   // const spring
    modal:   spring(400, 28, 0.8),   // modalContent: { ...spring, stiffness: 400, damping: 28 }
    pop:     spring(500, 25, 0.6)    // popoverIn
  };
  Object.keys(presets).forEach(function(k) {
    var p = presets[k];
    root.style.setProperty('--od-' + k, supportsLinear ? p.easing : EASE_OUT);
    root.style.setProperty('--od-' + k + '-ms', (supportsLinear ? p.ms : 320) + 'ms');
  });
  root.style.setProperty('--od-ease', EASE_OUT);

  /* ----------------------------------------------------------- typewriter -- */
  /**
   * OpenDesign's home-hero typewriter placeholder: an overlay that types and
   * deletes example prompts with a 1px accent caret. It stops when the field
   * is focused or filled, and is static under prefers-reduced-motion.
   */
  function typewriter(input, phrases) {
    if (!input || !phrases || !phrases.length) return function() {};
    var wrap = input.parentNode;
    var ov = document.createElement('span');
    ov.className = 'tw'; ov.setAttribute('aria-hidden', 'true');
    ov.innerHTML = '<span class="tw-text"></span><span class="tw-caret"></span>';
    wrap.classList.add('tw-host');
    wrap.insertBefore(ov, input.nextSibling);
    var textEl = ov.firstChild, label = input.getAttribute('placeholder') || '';
    input.setAttribute('aria-label', input.getAttribute('aria-label') || label);
    input.setAttribute('placeholder', '');
    var i = 0, pos = 0, dir = 1, timer = 0, stopped = false, cycles = 0;
    function show(on) { ov.style.opacity = on ? '1' : '0'; }
    function tick() {
      if (stopped) return;
      var s = phrases[i];
      pos += dir;
      textEl.textContent = s.slice(0, pos);
      var wait = dir > 0 ? 38 + Math.random() * 40 : 18;
      if (dir > 0 && pos >= s.length) { dir = -1; wait = 1600; }
      else if (dir < 0 && pos <= 0) {
        dir = 1; i = (i + 1) % phrases.length; wait = 380;
        if (i === 0 && ++cycles >= 3) { textEl.textContent = phrases[0]; ov.classList.add('rest'); return; }  // rest after 3 loops
      }
      timer = setTimeout(tick, wait);
    }
    function sync() { show(!input.value && document.activeElement !== input); }
    input.addEventListener('focus', sync); input.addEventListener('blur', sync); input.addEventListener('input', sync);
    if (reduced) { textEl.textContent = phrases[0]; ov.classList.add('rest'); }
    else timer = setTimeout(tick, 500);
    sync();
    return function stop() { stopped = true; clearTimeout(timer); };
  }

  window.OD_MOTION = { presets: presets, typewriter: typewriter, reduced: reduced, EASE_OUT: EASE_OUT };
})();
