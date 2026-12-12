// Rotan — interaksi landing page
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

document.getElementById('year').textContent = new Date().getFullYear();

// 1) Pause aurora saat section di luar layar (hemat CPU/baterai di HP)
const auroraObserver = new IntersectionObserver(
  (entries) => entries.forEach((e) => e.target.classList.toggle('is-paused', !e.isIntersecting)),
  { rootMargin: '100px' },
);
document.querySelectorAll('[data-aurora]').forEach((s) => auroraObserver.observe(s));

// 2) Reveal on scroll
const revealObserver = new IntersectionObserver(
  (entries) => entries.forEach((e) => {
    if (e.isIntersecting) {
      e.target.classList.add('in');
      setTimeout(() => e.target.classList.add('settled'), 1300);
      revealObserver.unobserve(e.target);
    }
  }),
  { threshold: 0.15 },
);
document.querySelectorAll('.reveal').forEach((el) => revealObserver.observe(el));

// 3) Counter angka di hero
document.querySelectorAll('[data-count]').forEach((el) => {
  const target = Number(el.dataset.count);
  if (reduceMotion) return (el.textContent = target);
  let n = 0;
  const tick = () => {
    el.textContent = ++n;
    if (n < target) setTimeout(tick, 900 / target);
  };
  setTimeout(tick, 400);
});

// 4) Efek mengetik jawaban AI (chat demo) — berulang saat terlihat
const typed = document.querySelector('.typed');
if (typed) {
  const full = typed.dataset.text;
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    while (true) {
      typed.textContent = '';
      for (let i = 0; i <= full.length; i++) {
        typed.textContent = full.slice(0, i);
        await wait(reduceMotion ? 0 : 18 + Math.random() * 30);
      }
      await wait(3500);
    }
  };
  onVisible(typed, run);
}

// 5) Kotak pencarian: ketik-hapus beberapa kata
const loop = document.querySelector('.typed-loop');
if (loop) {
  const words = loop.dataset.words.split('|');
  onVisible(loop, async () => {
    for (let w = 0; ; w = (w + 1) % words.length) {
      const word = words[w];
      for (let i = 1; i <= word.length; i++) { loop.textContent = word.slice(0, i); await wait(60); }
      await wait(1800);
      for (let i = word.length; i >= 0; i--) { loop.textContent = word.slice(0, i); await wait(25); }
      await wait(300);
    }
  });
}

// 6) Glow mengikuti kursor + tilt 3D halus pada kartu kaca
if (!reduceMotion && window.matchMedia('(hover: hover)').matches) {
  document.querySelectorAll('[data-tilt]').forEach((card) => {
    card.addEventListener('pointermove', (e) => {
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width;
      const y = (e.clientY - r.top) / r.height;
      card.style.setProperty('--mx', `${x * 100}%`);
      card.style.setProperty('--my', `${y * 100}%`);
      card.style.transform = `perspective(900px) rotateY(${(x - 0.5) * 6}deg) rotateX(${(0.5 - y) * 6}deg)`;
    });
    card.addEventListener('pointerleave', () => (card.style.transform = ''));
  });
}

// 7) Menu hamburger (mobile)
const burger = document.querySelector('.burger');
const menu = document.getElementById('mobileMenu');
if (burger && menu) {
  const setOpen = (open) => {
    burger.setAttribute('aria-expanded', String(open));
    burger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    menu.classList.toggle('open', open);
  };
  burger.addEventListener('click', () => setOpen(burger.getAttribute('aria-expanded') !== 'true'));
  menu.addEventListener('click', (e) => e.target.closest('a') && setOpen(false));
  document.addEventListener('keydown', (e) => e.key === 'Escape' && setOpen(false));
}

// 8) FAQ: hanya satu terbuka sekaligus
document.querySelectorAll('.faq details').forEach((d, _, all) => {
  d.addEventListener('toggle', () => d.open && all.forEach((o) => o !== d && (o.open = false)));
});

// helpers
function wait(ms) { return new Promise((r) => setTimeout(r, ms)); }
function onVisible(el, fn) {
  const io = new IntersectionObserver((entries) => {
    if (entries.some((e) => e.isIntersecting)) { io.disconnect(); fn(); }
  }, { threshold: 0.3 });
  io.observe(el);
}

// Sky parallax: the aurora and stars drift as you scroll, so the light flows through the whole page
{
  let ticking = false;
  const setSky = () => {
    ticking = false;
    const max = Math.max(1, document.documentElement.scrollHeight - innerHeight);
    document.documentElement.style.setProperty('--sp', (scrollY / max).toFixed(3));
  };
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(setSky); } }, { passive: true });
  setSky();
}

// Draw the agents' portraits
window.RotanAvatars?.mount();

// Main character tilts gently toward the mouse
{
  const hero = document.querySelector('.hero');
  const tilt = document.querySelector('.hm-tilt');
  if (hero && tilt && !reduceMotion && matchMedia('(hover: hover)').matches) {
    let raf = 0;
    hero.addEventListener('pointermove', (e) => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const r = hero.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5;
        const y = (e.clientY - r.top) / r.height - 0.5;
        tilt.style.setProperty('--ry', `${(x * 10).toFixed(2)}deg`);
        tilt.style.setProperty('--rx', `${(-y * 8).toFixed(2)}deg`);
        tilt.style.setProperty('--tx', `${(x * 18).toFixed(1)}px`);
        tilt.style.setProperty('--ty', `${(y * 12).toFixed(1)}px`);
      });
    });
    hero.addEventListener('pointerleave', () => ['--rx', '--ry', '--tx', '--ty'].forEach((p) => tilt.style.removeProperty(p)));
  }
}

// Living hero: Rotan introduces his team, one teammate at a time
{
  const main = document.querySelector('.hero-main');
  const line = document.getElementById('hmLine');
  const card = document.getElementById('hmSummon');
  if (main && line && card) {
    const BEATS = [
      { text: "Yo. I'm Rotan — captain of this team." },
      { text: 'Need research? Sage reads the web for you.', id: 'sage', name: 'Sage', role: 'Researcher' },
      { text: 'Got a viral message? Vera checks if it’s real.', id: 'vera', name: 'Vera', role: 'Fact Checker' },
      { text: 'Stocks or crypto? Sterling reads the chart.', id: 'sterling', name: 'Sterling', role: 'Market Analyst' },
      { text: 'Messy text? Lyra makes it shine.', id: 'lyra', name: 'Lyra', role: 'Writer' },
      { text: 'Confused by something? Clara explains it simply.', id: 'clara', name: 'Clara', role: 'Tutor' },
      { text: 'Planning a trip? Atlas maps it out, day by day.', id: 'atlas', name: 'Atlas', role: 'Travel Planner' },
      { text: 'Out of anime to watch? Nova finds your next favorite.', id: 'nova', name: 'Nova', role: 'Anime Guide' },
      { text: 'Eyeing a new coin? Scout checks it for traps first.', id: 'scout', name: 'Scout', role: 'Token Scout' },
      { text: 'Not sure who to pick? Give the task to me — I’ll assign it.' },
    ];
    // Preload teammates' portraits so they pop in instantly
    BEATS.filter((b) => b.id).forEach((b) => { const i = new Image(); i.src = `/agents/${b.id}.jpg`; });

    let i = 0, timer = 0, visible = true;
    const show = () => {
      const b = BEATS[i];
      line.textContent = b.text;
      const bubble = line.parentElement;
      bubble.classList.remove('pop'); void bubble.offsetWidth; bubble.classList.add('pop');
      main.classList.remove('power'); void main.offsetWidth; main.classList.add('power');
      if (b.id) {
        card.hidden = false;
        card.href = `/agents.html#${b.id}`;
        card.dataset.agent = b.id;
        main.dataset.agent = b.id;
        card.querySelector('img').src = `/agents/${b.id}.jpg`;
        card.querySelector('b').textContent = b.name;
        card.querySelector('small').textContent = b.role;
        card.classList.remove('in', 'out'); void card.offsetWidth; card.classList.add('in');
      } else {
        main.dataset.agent = 'ronan';
      }
      if (!b.id && !card.hidden) {
        card.classList.remove('in'); card.classList.add('out');
        setTimeout(() => { if (!BEATS[i].id) card.hidden = true; }, 300);
      }
    };
    const tick = () => { i = (i + 1) % BEATS.length; show(); };
    const start = () => { if (!timer && visible && !document.hidden && !reduceMotion) timer = setInterval(tick, 4200); };
    const stop = () => { clearInterval(timer); timer = 0; };
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; visible ? start() : stop(); }).observe(main);
    document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
    start();
  }
}

/* ==========================================================
   MOTION: smooth scroll, staggered reveals, word-by-word
   headings, parallax characters and a scroll progress bar
   ========================================================== */
(() => {
  if (reduceMotion) return;
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  // 1) Headings rise in word by word (keeps <em> and other inline tags)
  $$('main h2, .hero h1').forEach((h) => {
    let i = 0;
    const walk = (node) => {
      [...node.childNodes].forEach((c) => {
        if (c.nodeType === 3) {
          const frag = document.createDocumentFragment();
          c.textContent.split(/(\s+)/).forEach((part) => {
            if (!part) return;
            if (/^\s+$/.test(part)) return frag.append(part);
            const w = document.createElement('span');
            w.className = 'w'; w.style.setProperty('--i', i++);
            w.innerHTML = '<span></span>'; w.firstChild.textContent = part;
            frag.append(w);
          });
          c.replaceWith(frag);
        } else if (c.nodeType === 1) walk(c);
      });
    };
    walk(h);
    h.classList.add('words');
    if (!h.closest('.reveal')) { h.classList.add('reveal'); revealObserver.observe(h); }
  });

  // 2) Children of a revealed block arrive one after another
  $$('.feature-text.reveal, .cta-inner.reveal').forEach((b) => {
    [...b.children].forEach((c, i) => { c.classList.add('rv-child'); c.style.setProperty('--i', i); });
    $$('li', b).forEach((li, i) => { li.classList.add('rv-child'); li.style.setProperty('--i', i + 3); });
  });

  // 3) Groups: each item gets its own reveal + a stagger delay and a direction
  const group = (sel, kind) => $$(sel).forEach((el, i, all) => {
    el.classList.add('reveal', `rv-${kind}`);
    el.style.setProperty('--d', `${(i % 3) * 0.09 + (all.length > 3 ? Math.floor(i / 3) * 0.04 : 0)}s`);
    revealObserver.observe(el);
  });
  group('.team-grid .member', 'up');
  group('.steps li', 'zoom');
  group('.faq-list details', 'right');
  group('.team-stats > div', 'up');
  group('.footer-cols > div, .footer-brand, .footer-bottom', 'up');
  $$('.mock-wrap').forEach((w) => w.classList.add(w.closest('.feature.flip') ? 'rv-left' : 'rv-right'));
  $$('.marquee').forEach((m) => { m.classList.add('reveal', 'rv-blur'); revealObserver.observe(m); });

  // 4) Parallax: characters and big type drift at their own speed while you scroll
  const par = [
    ...$$('.mock-char').map((el) => ({ el, s: -0.12 })),
    ...$$('.faq-host img').map((el) => ({ el, s: -0.06 })),
    ...$$('.cta-lineup img').map((el, i) => ({ el, s: [0.10, -0.06, 0.08, -0.14, 0.08, -0.06, 0.10][i] || 0.05 })),
    ...$$('.cta-word').map((el) => ({ el, s: 0.25, x: true })),
    ...$$('.member-art').map((el) => ({ el, s: -0.04 })),
  ];

  // 5) Scroll progress bar
  const bar = document.createElement('div');
  bar.className = 'scroll-bar'; document.body.append(bar);

  let ticking = false;
  const frame = () => {
    ticking = false;
    const vh = innerHeight, max = Math.max(1, document.documentElement.scrollHeight - vh);
    bar.style.transform = `scaleX(${(scrollY / max).toFixed(4)})`;
    for (const p of par) {
      const r = p.el.getBoundingClientRect();
      if (r.bottom < -200 || r.top > vh + 200) continue;
      const off = (r.top + r.height / 2 - vh / 2) * p.s;
      p.el.style.translate = p.x ? `${off.toFixed(1)}px 0` : `0 ${off.toFixed(1)}px`;
    }
  };
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }, { passive: true });
  addEventListener('resize', frame);
  frame();

  // 6) Smooth, weighted mouse-wheel scrolling on desktop (touch and trackpads keep native feel)
  if (!matchMedia('(pointer: fine)').matches) return;
  let target = scrollY, current = scrollY, running = false;
  const html = document.documentElement;
  const loop = () => {
    current += (target - current) * 0.12;
    if (Math.abs(target - current) < 0.5) { current = target; running = false; }
    scrollTo(0, current);
    if (running) requestAnimationFrame(loop); else html.style.scrollBehavior = '';
  };
  addEventListener('wheel', (e) => {
    if (e.ctrlKey || e.defaultPrevented || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    // trackpads send small fractional deltas — let them scroll natively
    if (e.deltaMode === 0 && Math.abs(e.deltaY) < 40 && !Number.isInteger(e.deltaY)) return;
    for (let n = e.target; n && n !== document.body; n = n.parentElement) {
      if (n.scrollHeight > n.clientHeight + 2 && /(auto|scroll)/.test(getComputedStyle(n).overflowY)) return;
    }
    e.preventDefault();
    if (!running) { current = scrollY; target = scrollY; }
    const step = e.deltaMode === 1 ? e.deltaY * 40 : e.deltaY;
    target = Math.max(0, Math.min(html.scrollHeight - innerHeight, target + step));
    if (!running) { running = true; html.style.scrollBehavior = 'auto'; requestAnimationFrame(loop); }
  }, { passive: false });
  addEventListener('scroll', () => { if (!running) { target = current = scrollY; } }, { passive: true });
})();

/* ==========================================================
   REAL DATA on the landing page
   - Sterling's card: live AAPL price, candles and indicators
   - Footer: real team status from the server
   ========================================================== */
(async () => {
  const card = document.getElementById('imChart');
  if (!card) return;
  try {
    const res = await fetch('/api/market/chart/AAPL?range=3mo');
    if (!res.ok) throw new Error(res.status);
    const d = await res.json();
    const { meta, candles = [], analysis = {} } = d;
    const last = candles.slice(-12);
    if (!last.length || !meta?.price) throw new Error('no data');
    const hi = Math.max(...last.map((c) => c.high)), lo = Math.min(...last.map((c) => c.low));
    const pct = (v) => (((v - lo) / (hi - lo || 1)) * 90 + 5).toFixed(1);
    card.innerHTML = last.map((c) => `<i style="--o:${pct(c.open)};--c:${pct(c.close)};--h:${pct(c.high)};--l:${pct(c.low)}"${c.close < c.open ? ' class="dn"' : ''}></i>`).join('');
    const fmt = (n) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    // daily change: vs the previous trading day's close (meta.previousClose is the close before the whole range)
    const prev = candles.length > 1 ? candles[candles.length - 2].close : meta.previousClose;
    const ch = ((meta.price - prev) / prev) * 100;
    document.getElementById('imPx').textContent = `$${fmt(meta.price)}`;
    const chEl = document.getElementById('imCh');
    chEl.textContent = `${ch >= 0 ? '+' : ''}${ch.toFixed(2)}%`;
    chEl.classList.toggle('dn', ch < 0);
    const badge = document.getElementById('imBadge');
    badge.textContent = analysis.rating || '—';
    badge.dataset.rating = /sell/i.test(analysis.rating) ? 'sell' : /buy/i.test(analysis.rating) ? 'buy' : 'neutral';
    const ind = analysis.indicators || {};
    if (ind.rsi14 != null) document.getElementById('imRsi').textContent = Math.round(ind.rsi14);
    const macd = document.getElementById('imMacd');
    if (ind.macdHist != null) { macd.textContent = ind.macdHist >= 0 ? '▲' : '▼'; macd.className = ind.macdHist >= 0 ? 'up' : 'dn'; }
    const s = analysis.levels?.supports?.[0]?.level, r = analysis.levels?.resistances?.[0]?.level;
    if (s) document.getElementById('imS').textContent = s.toFixed(1);
    if (r) document.getElementById('imR').textContent = r.toFixed(1);
    document.getElementById('imLive').hidden = false;
  } catch {
    // keep the card neutral rather than showing made-up numbers
    document.getElementById('imBadge').textContent = 'Open live data →';
  }
})();

(async () => {
  const el = document.getElementById('teamStatus');
  if (!el) return;
  const label = el.querySelector('span');
  try {
    const h = await (await fetch('/api/health')).json();
    // "online" only when the server's last real AI test (max 10 min old) got an answer
    const ok = h.status === 'ok' && h.agentsCheck?.ok === true;
    el.dataset.state = ok ? 'on' : 'off';
    // count distinct AI companies that still have a usable key (groq and groq-fast share one Groq account)
    const providers = new Set((h.providers || []).filter((p) => p.keys?.active > 0).map((p) => String(p.name).split('-')[0])).size;
    const mins = h.agentsCheck?.checkedAt ? Math.max(0, Math.round((Date.now() - Date.parse(h.agentsCheck.checkedAt)) / 60000)) : null;
    label.textContent = ok
      ? `All 9 agents online · ${providers} AI provider${providers === 1 ? '' : 's'} ready · checked ${mins ? `${mins} min ago` : 'just now'}`
      : 'Agents are resting — try again soon';
  } catch {
    el.dataset.state = 'off';
    label.textContent = 'Can’t reach the team right now';
  }
})();
