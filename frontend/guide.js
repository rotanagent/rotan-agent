/* =========================================================
   Rotan — character guides + ambient colour light
   - RotanGuide.start(steps, opts): a skippable "click here" tour
     hosted by one of the characters (spotlight + speech card).
   - Ambient: soft light in the characters' colours behind the page,
     so the black never feels empty.
   ========================================================= */
(() => {
  'use strict';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
  };
  const NAMES = { ronan: 'Rotan', sage: 'Sage', vera: 'Vera', sterling: 'Sterling', lyra: 'Lyra', clara: 'Clara', atlas: 'Atlas', nova: 'Nova', scout: 'Scout' };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------------- Ambient light ---------------- */
  const amb = document.createElement('div');
  amb.className = 'ambient';
  amb.setAttribute('aria-hidden', 'true');
  amb.innerHTML = '<i></i><i></i><i></i><i></i>';
  document.body.prepend(amb);
  const setAmb = (id) => { if (id) amb.dataset.agent = id; };
  if (document.body.classList.contains('agents-page')) {
    setAmb(document.body.dataset.agent || 'ronan');
    new MutationObserver(() => setAmb(document.body.dataset.agent)).observe(document.body, { attributes: true, attributeFilter: ['data-agent'] });
  } else {
    // landing: the light takes the colour of the character on screen
    const zones = [...document.querySelectorAll('.hero, #team, .mock-wrap[data-agent], .faq-host[data-agent], #how, .cta')];
    const pick = { hero: 'ronan', team: 'sage', how: 'atlas', start: 'lyra' };
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (!e.isIntersecting) return;
      const t = e.target;
      setAmb(t.dataset.agent || pick[t.id] || (t.classList.contains('hero') ? 'ronan' : 'sage'));
    }), { rootMargin: '-45% 0px -45% 0px' });
    zones.forEach((z) => io.observe(z));
    setAmb('ronan');
  }

  /* ---------------- Guided tour ---------------- */
  let active = null;

  function visible(t) {
    if (!t) return false;
    const r = t.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(t).visibility !== 'hidden' && !t.closest('[hidden]');
  }

  function start(rawSteps, { host = 'ronan', key, force = false, onEnd } = {}) {
    if (!force && key && store.get(key)) return false;
    if (!force && store.get('rotan.tour.off')) return false;
    if (active) active.end(false);
    const steps = rawSteps.filter((s) => !s.target || visible(document.querySelector(s.target)));
    if (!steps.length) return false;

    const root = document.createElement('div');
    root.className = 'tour';
    root.dataset.agent = host;
    root.innerHTML = `
      <div class="tour-hole"></div>
      <div class="tour-tap" aria-hidden="true"></div>
      <div class="tour-card" role="dialog" aria-live="polite" aria-label="${esc(NAMES[host])}'s guide">
        <div class="tour-who"><img src="/agents/${host}.jpg" alt=""><span><b>${esc(NAMES[host])}</b><small>Guide</small></span>
          <button type="button" class="tour-x" data-act="skip" aria-label="Skip the guide">Skip</button></div>
        <p class="tour-text"></p>
        <div class="tour-foot"><span class="tour-dots"></span>
          <span class="tour-btns"><button type="button" class="tour-back" data-act="back">Back</button><button type="button" class="tour-next" data-act="next">Next</button></span></div>
        <label class="tour-never"><input type="checkbox"> Don’t show guides again</label>
      </div>`;
    document.body.append(root);
    const hole = root.querySelector('.tour-hole'), tap = root.querySelector('.tour-tap'), card = root.querySelector('.tour-card');
    const text = root.querySelector('.tour-text'), dots = root.querySelector('.tour-dots');
    const next = root.querySelector('.tour-next'), back = root.querySelector('.tour-back');
    let i = 0, target = null, clickOff = null;

    const place = () => {
      const s = steps[i];
      if (!target) {
        hole.style.cssText = 'left:50%;top:50%;width:0;height:0;';
        tap.hidden = true;
        card.classList.add('center');
        card.style.left = card.style.top = '';
        return;
      }
      card.classList.remove('center');
      const r = target.getBoundingClientRect(), pad = s.pad ?? 8;
      hole.style.cssText = `left:${r.left - pad}px;top:${r.top - pad}px;width:${r.width + pad * 2}px;height:${r.height + pad * 2}px;border-radius:${s.round ?? 16}px;`;
      tap.hidden = !s.click;
      tap.style.left = `${r.left + r.width / 2}px`;
      tap.style.top = `${r.top + r.height / 2}px`;
      if (innerWidth < 640) { card.style.left = card.style.top = ''; card.classList.add('dock'); return; }
      card.classList.remove('dock');
      // try below, above, right, left — the first spot where the card fits without covering the target
      const cw = card.offsetWidth, ch = card.offsetHeight, gap = 18, m = 12;
      const clampX = (x) => Math.max(m, Math.min(innerWidth - cw - m, x));
      const clampY = (y) => Math.max(m + 64, Math.min(innerHeight - ch - m, y));
      const cx = r.left + r.width / 2 - cw / 2, cy = r.top + r.height / 2 - ch / 2;
      const spots = [
        [r.bottom + pad + gap + ch <= innerHeight - m, clampX(cx), r.bottom + pad + gap],
        [r.top - pad - gap - ch >= m + 64, clampX(cx), r.top - pad - gap - ch],
        [r.right + pad + gap + cw <= innerWidth - m, r.right + pad + gap, clampY(cy)],
        [r.left - pad - gap - cw >= m, r.left - pad - gap - cw, clampY(cy)],
      ];
      const [, left, top] = spots.find((s) => s[0]) || [true, clampX(cx), innerHeight - ch - m];
      card.style.left = `${left}px`;
      card.style.top = `${top}px`;
    };

    const show = (n) => {
      i = n;
      const s = steps[i];
      clickOff?.();
      clickOff = null;
      target = s.target ? document.querySelector(s.target) : null;
      text.innerHTML = s.text;
      dots.innerHTML = steps.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('');
      back.hidden = i === 0;
      next.textContent = i === steps.length - 1 ? (s.doneLabel || 'Got it') : 'Next';
      card.classList.remove('pop'); void card.offsetWidth; card.classList.add('pop');
      if (target) {
        const r = target.getBoundingClientRect();
        if (r.top < 80 || r.bottom > innerHeight - 20) {
          scrollTo({ top: Math.max(0, scrollY + r.top - Math.max(90, (innerHeight - r.height) / 2 - 60)), behavior: reduce ? "auto" : "smooth" });
        }
        if (s.click) { // clicking the highlighted thing also moves the guide on
          const h = () => setTimeout(() => go(1), 150);
          target.addEventListener('click', h, { once: true });
          clickOff = () => target.removeEventListener('click', h);
        }
      }
      place();
      setTimeout(place, 350); setTimeout(place, 800);
    };

    const go = (d) => {
      if (!active) return;
      if (i + d >= steps.length) return end(true);
      if (i + d >= 0) show(i + d);
    };
    const end = (finished) => {
      clickOff?.();
      if (key) store.set(key, '1');
      if (root.querySelector('.tour-never input').checked) store.set('rotan.tour.off', '1');
      removeEventListener('scroll', place, true);
      removeEventListener('resize', place);
      removeEventListener('keydown', onKey);
      root.classList.add('out');
      setTimeout(() => root.remove(), 250);
      active = null;
      onEnd?.(finished);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') end(false);
      else if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
    };
    root.addEventListener('click', (e) => {
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'skip') end(false);
      else if (act === 'next') go(1);
      else if (act === 'back') go(-1);
    });
    addEventListener('scroll', place, true);
    addEventListener('resize', place);
    addEventListener('keydown', onKey);
    active = { end };
    if (key) store.set(key, "1"); // shown once, even if they leave the page mid-tour
    show(0);
    next.focus({ preventScroll: true });
    return true;
  }

  // First-visit tours wait until a real person moves, taps or types, so the page itself is seen first
  // (and link previews, screenshots and site checkers never get a popup covering the content).
  function whenEngaged(fn, delay = 900) {
    const evs = ["pointermove", "pointerdown", "keydown", "wheel", "touchstart"];
    const go = () => { evs.forEach((e) => removeEventListener(e, go, true)); setTimeout(fn, delay); };
    evs.forEach((e) => addEventListener(e, go, { capture: true, passive: true }));
  }

  window.RotanGuide = { start, whenEngaged, isActive: () => !!active, stop: () => active?.end(false) };

  /* ---------------- Landing: Rotan shows first-time visitors around ---------------- */
  if (document.querySelector('.hero') && !document.body.classList.contains('agents-page')) {
    whenEngaged(() => {
      if (scrollY > 200) return; // they are already exploring
      start([
        { text: 'Yo, welcome! I’m <b>Rotan</b>, captain of this team. Let me show you around — it takes 20 seconds. You can skip anytime.' },
        { target: '.hero-cta a', click: true, round: 999, text: '<b>Click here</b> to meet the team and give one of us a task. No sign-up needed.', doneLabel: 'Next' },
        { target: '.team-grid', pad: 12, text: 'Each of us has <b>one job</b>. Click any card to go straight to that agent.' },
        { target: '.nav-links a[href="/investor.html"]', click: true, round: 999, text: 'Want live prices for stocks and crypto? <b>Click Markets</b> up here.' },
        { text: 'That’s it! Scroll down to see us at work, or hit <b>Meet the team</b> whenever you’re ready.' },
      ], { host: 'ronan', key: 'rotan.tour.home' });
    }, 1400);
  }
})();
