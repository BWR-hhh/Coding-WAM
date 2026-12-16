// Coding-WAM project page: the two viewers (program, twin video, rollout) and the BibTeX copy button.
(function () {
  'use strict';
  var REDUCED = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // The programs are the plan and check functions the coding agent wrote for these trials (abridged: imports,
  // comments and the body of edit_scene are left out). `run` marks the plan lines, `chk` the success checks.
  var EX = {
    bowl: { instruction: 'put the blue can in the bowl',
      meta: 'can starts on the table · program and twin video written in 65 s · 10.8 s of robot motion',
      alt: ['Twin video: the simulated arm puts the blue can in the bowl', 'Front camera: the real arm puts the blue can in the bowl'],
      code: [['', 'CAN, TARGET = "blue can", "bowl"'], ['', ''],
        ['d', 'def edit_scene(scene): ...'], ['', ''],
        ['d', 'def plan(p, scene):'], ['run', '    p.pick("arm", CAN, place_on=TARGET)'], ['run', '    p.place("arm", CAN, on=TARGET)'], ['run', '    ready(p)'], ['', ''],
        ['d', 'def check(c, scene):'], ['chk', '    c.inside(CAN, TARGET)'], ['chk', '    c.at_rest()'], ['chk', '    c.released()']] },
    plate: { instruction: 'put the blue can on the plate',
      meta: 'can starts in the bowl · program and twin video written in 80 s · 11.6 s of robot motion',
      alt: ['Twin video: the simulated arm takes the blue can out of the bowl and puts it on the plate', 'Front camera: the real arm takes the blue can out of the bowl and puts it on the plate'],
      code: [['', 'CAN, TARGET = "blue can", "plate"'], ['', ''],
        ['d', 'def edit_scene(scene): ...'], ['', ''],
        ['d', 'def plan(p, scene):'], ['run', '    p.pick("arm", CAN, place_on=TARGET)'], ['run', '    p.place("arm", CAN, on=TARGET)'], ['run', '    ready(p)'], ['', ''],
        ['d', 'def check(c, scene):'], ['chk', '    c.on(CAN, TARGET)'], ['chk', '    c.at(CAN, tuple(scene[TARGET]["center"][:2]), tol=0.04)'], ['chk', '    c.upright(CAN)'], ['chk', '    c.at_rest()'], ['chk', '    c.released()']] },
    basket: { instruction: 'put the blue can in the basket',
      meta: 'can starts on the plate, plate and basket are exchanged · program and twin video written in 74 s · 14.0 s of robot motion',
      alt: ['Twin video: the simulated arm takes the blue can from the plate and puts it in the basket', 'Front camera: the real arm takes the blue can from the plate and puts it in the basket'],
      code: [['', 'CAN, TARGET = "blue can", "basket"'], ['', ''],
        ['d', 'def edit_scene(scene): ...'], ['', ''],
        ['d', 'def plan(p, scene):'], ['run', '    p.pick("arm", CAN, place_into=TARGET)'], ['run', '    p.place("arm", CAN, into=TARGET)'], ['run', '    ready(p)'], ['', ''],
        ['d', 'def check(c, scene):'], ['chk', '    c.inside(CAN, TARGET)'], ['chk', '    c.at_rest()'], ['chk', '    c.released()']] },
    stapler: { instruction: 'Use the left arm to grab the bright blue smooth stapler and place it on Cyan mat',
      alt: ['Twin video: the simulated arm moves a blue box onto the mat', 'Rollout in RoboTwin: the arm moves the stapler onto the mat'] },
    bread: { instruction: 'Pick the light brown porous bread and put it into the breadbasket with textured sides.',
      alt: ['Twin video: the simulated arm puts a yellow cube into the basket', 'Rollout in RoboTwin: the arm puts the bread into the basket'] }
  };
  // H.264 everywhere it plays; VP9 WebM for browsers built without it
  var probe = document.createElement('video');
  var EXT = probe.canPlayType && probe.canPlayType('video/mp4; codecs="avc1.42E01E"') ? '.mp4' : '.webm';
  var PREFIX = { bowl: 'real_bowl', plate: 'real_plate', basket: 'real_basket', stapler: 'sim_stapler', bread: 'sim_bread' };

  // where the pick, the place and the return to the ready pose end in the three real twin videos (share of the video)
  var STEP_END = [0.5, 0.78, 0.88];

  function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  // a very small Python highlighter: comments, strings, def, called names
  function paint(kind, text) {
    if (kind === 'c') return '<span class="c">' + esc(text) + '</span>';
    var out = esc(text).replace(/("[^"]*")/g, '<span class="s">$1</span>');
    out = out.replace(/^(\s*)def (\w+)/, '$1<span class="k">def</span> <span class="f">$2</span>');
    return out;
  }
  function renderCode(pre, lines) {
    pre.innerHTML = lines.map(function (l) {
      var cls = 'ln' + (l[0] === 'run' ? ' is-run' : '') + (l[0] === 'chk' ? ' is-chk' : '');
      var tick = l[0] === 'chk' ? '<span class="ok" aria-hidden="true">✓</span>' : '';
      return '<span class="' + cls + '">' + tick + (paint(l[0], l[1]) || ' ') + '</span>';
    }).join('');
  }

  function Viewer(root) {
    var q = function (s) { return root.querySelector('[data-slot="' + s + '"]'); };
    var twin = q('twin'), roll = q('rollout'), bar = q('bar'), time = q('time'), play = q('play'), code = q('code');
    var tabs = Array.prototype.slice.call(root.querySelectorAll('[role="tab"]'));
    var panel = root.querySelector('[role="tabpanel"]'), fill = bar.querySelector('i');
    var wanted = false, raf = 0;

    function dur() { return roll.duration || twin.duration || 0; }
    function paintState() {
      var d = dur(), t = roll.currentTime || 0, p = d ? Math.min(1, t / d) : 0;
      fill.style.setProperty('--p', (p * 100).toFixed(2));
      bar.setAttribute('aria-valuenow', Math.round(p * 100));
      if (d) time.textContent = t.toFixed(1) + ' / ' + d.toFixed(1) + ' s';
      if (code) {                                    // the plan line the twin video is in lights up; the checks pass at the end
        var runs = code.querySelectorAll('.is-run'), chks = code.querySelectorAll('.is-chk'), i;
        var q = twin.duration ? Math.min(1, twin.currentTime / twin.duration) : p, k = 0;
        while (k < STEP_END.length && q >= STEP_END[k]) k++;
        for (i = 0; i < runs.length; i++) runs[i].classList.toggle('run', q > 0.01 && i === k);
        for (i = 0; i < chks.length; i++) chks[i].classList.toggle('pass', k >= runs.length);
      }
    }
    function tick() {
      if (Math.abs(twin.currentTime - roll.currentTime) > 0.18 && twin.readyState > 1) twin.currentTime = roll.currentTime;
      paintState();
      raf = wanted ? requestAnimationFrame(tick) : 0;
    }
    function start() {
      wanted = true; root.classList.add('playing'); play.setAttribute('aria-label', 'Pause both videos');
      [roll, twin].forEach(function (v) { var pr = v.play(); if (pr && pr.catch) pr.catch(function () {}); });
      if (!raf) raf = requestAnimationFrame(tick);
    }
    function stop() {
      wanted = false; root.classList.remove('playing'); play.setAttribute('aria-label', 'Play both videos');
      roll.pause(); twin.pause(); paintState();
    }
    function seek(p) {
      var d = dur(); if (!d) return;
      var t = Math.max(0, Math.min(0.999, p)) * d; roll.currentTime = t; twin.currentTime = Math.min(t, (twin.duration || d) - 0.01); paintState();
    }
    function show(name, focus) {
      var ex = EX[name], was = wanted; stop();
      tabs.forEach(function (t) { var on = t.dataset.ex === name; t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; if (on) { panel.setAttribute('aria-labelledby', t.id); if (focus) t.focus(); } });
      q('instruction').textContent = ex.instruction;
      if (q('meta') && ex.meta) q('meta').textContent = ex.meta;
      if (code && ex.code) renderCode(code, ex.code);
      [[twin, '_twin', 0], [roll, '_rollout', 1]].forEach(function (v) {
        v[0].poster = 'media/' + PREFIX[name] + v[1] + '.jpg'; v[0].src = 'media/' + PREFIX[name] + v[1] + EXT;
        v[0].setAttribute('aria-label', ex.alt[v[2]]); v[0].load();
      });
      fill.style.setProperty('--p', 0);
      if (was) roll.addEventListener('loadeddata', function once() { roll.removeEventListener('loadeddata', once); start(); });
    }

    play.addEventListener('click', function () { wanted ? stop() : start(); });
    bar.addEventListener('pointerdown', function (e) {
      var move = function (ev) { var r = bar.getBoundingClientRect(); seek((ev.clientX - r.left) / r.width); };
      move(e); bar.setPointerCapture(e.pointerId);
      bar.addEventListener('pointermove', move);
      bar.addEventListener('pointerup', function up() { bar.removeEventListener('pointermove', move); bar.removeEventListener('pointerup', up); });
    });
    bar.addEventListener('keydown', function (e) {
      var d = dur(); if (!d) return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); seek((roll.currentTime + (e.key === 'ArrowRight' ? 0.5 : -0.5)) / d); }
    });
    tabs.forEach(function (t, i) {
      t.addEventListener('click', function () { show(t.dataset.ex, false); });
      t.addEventListener('keydown', function (e) {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        e.preventDefault(); show(tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length].dataset.ex, true);
      });
    });
    roll.addEventListener('loadedmetadata', paintState);
    roll.addEventListener('seeked', paintState);

    // first state: the selected tab, complete without playing
    var first = tabs.filter(function (t) { return t.getAttribute('aria-selected') === 'true'; })[0] || tabs[0];
    if (code && EX[first.dataset.ex].code) renderCode(code, EX[first.dataset.ex].code);
    if (EXT !== '.mp4') [twin, roll].forEach(function (v) { v.src = v.getAttribute('src').replace(/\.mp4$/, EXT); v.load(); });
    paintState();

    // play while the viewer is on screen, unless the visitor asked for less motion or pressed pause
    var userPaused = false;
    play.addEventListener('click', function () { userPaused = !wanted; });
    if (!REDUCED && 'IntersectionObserver' in window) {
      new IntersectionObserver(function (es) {
        es.forEach(function (en) { if (en.isIntersecting && !userPaused) start(); else if (!en.isIntersecting && wanted) { stop(); } });
      }, { threshold: 0.35 }).observe(root);
    }
  }

  Array.prototype.forEach.call(document.querySelectorAll('[data-viewer]'), function (el) { new Viewer(el); });

  // more real-robot trials: each clip plays while it is on screen; a click pauses it
  Array.prototype.forEach.call(document.querySelectorAll('[data-gallery] video'), function (v) {
    if (EXT !== '.mp4') v.src = v.getAttribute('src').replace(/\.mp4$/, EXT);
    if (REDUCED || !('IntersectionObserver' in window)) { v.controls = true; return; }
    var held = false;
    v.addEventListener('click', function () { held = !v.paused; if (v.paused) v.play().catch(function () {}); else v.pause(); });
    new IntersectionObserver(function (es) {
      es.forEach(function (en) {
        if (en.isIntersecting && !held) { var pr = v.play(); if (pr && pr.catch) pr.catch(function () {}); } else if (!en.isIntersecting) v.pause();
      });
    }, { threshold: 0.4 }).observe(v);
  });

  // copy button of the BibTeX entry
  Array.prototype.forEach.call(document.querySelectorAll('[data-copy]'), function (btn) {
    btn.addEventListener('click', function () {
      var text = document.querySelector(btn.dataset.copy).textContent, label = btn.textContent;
      var done = function (ok) { btn.textContent = ok ? 'Copied' : 'Select the text to copy'; setTimeout(function () { btn.textContent = label; }, 1800); };
      try { navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(false); }); } catch (e) { done(false); }
    });
  });
})();
