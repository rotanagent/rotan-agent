/* =========================================================
   Rotan Agents — pick an agent, give a task, watch the steps stream in.
   ========================================================= */
'use strict';
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const AGENTS = {
  ronan: {
    name: 'Rotan', role: 'Captain', label: 'Result',
    task: 'Reads any task and hands it to the right teammate.',
    greet: "I'm Rotan, captain of the team. Not sure who to ask? Tell me the task — I'll send the right agent.",
    placeholder: 'Describe any task — research, a rumor to check, a stock, text to fix, or something to explain…',
    example: 'Is it true that the Great Wall of China is visible from space?',
    options: [],
    done: 'Mission complete. My teammate’s answer is below.',
  },
  sage: {
    name: 'Sage', role: 'Researcher', label: 'Report',
    task: 'Researches the web (quick, full or deep) and summarizes links, with sources.',
    greet: "Hi, I'm Sage! Ask me anything — or paste a link — and I'll dig through the web for you.",
    placeholder: 'What should I research? (or paste a link and I’ll summarize it)',
    example: 'Which electric cars are the cheapest in 2026?',
    options: [['report', 'Full report'], ['brief', 'Quick answer'], ['deep', 'Deep research']],
    done: "Done! Here's what I found — sources are at the bottom.",
  },
  vera: {
    name: 'Vera', role: 'Fact Checker', label: 'Verdict',
    task: 'Checks whether viral messages, claims and news links are true.',
    greet: "I'm Vera. Got a viral message or a claim that sounds too good to be true? Paste it — I'll check it.",
    placeholder: 'Paste a message, post or claim — or a link to a news article — and I’ll check it…',
    example: 'Forwarded many times: Drinking hot lemon water every morning cures cancer, doctors confirm!!',
    options: [],
    done: 'Checked! My verdict is right below.',
  },
  sterling: {
    name: 'Sterling', role: 'Market Analyst', label: 'Analysis',
    task: 'Reads stock and crypto charts plus the latest news — or compares two.',
    greet: 'Yo, Sterling here. Name a stock or a coin and I’ll read the chart and the news for you.',
    placeholder: 'e.g. AAPL, Bitcoin, “How is Nvidia doing?” or compare two: “BTC vs ETH”',
    example: 'How is Tesla stock doing?',
    options: [],
    done: 'Here’s my read. Remember — not financial advice!',
  },
  lyra: {
    name: 'Lyra', role: 'Writer', label: 'Writing',
    task: 'Polishes text, drafts replies, writes captions and translates.',
    greet: 'Lyra here! Paste any text and tell me what to do with it.',
    placeholder: 'Paste any message or text…',
    example: 'hey sorry i couldnt make it yesterday, something came up. can u send me the notes?',
    options: [['polish', 'Polish'], ['formal', 'Formal'], ['shorter', 'Shorter'], ['reply', 'Write replies'], ['caption', 'Captions'], ['to-english', '→ English'], ['to-indonesian', '→ Indonesian']],
    done: 'All done — copy it and you’re good to go.',
  },
  atlas: {
    name: 'Atlas', role: 'Travel Planner', label: 'Trip plan',
    task: 'Plans trips with real places on a map, the weather forecast and a budget in local money.',
    greet: "Atlas here! Tell me where you want to go, for how long and your budget — I'll map out the whole trip.",
    placeholder: 'e.g. “Bali 3 days, budget 3 juta, love beaches and food” or “2 days in Tokyo, anime & ramen”',
    example: 'Bali 3 days, budget 3 million rupiah, I love beaches and local food',
    options: [['balanced', 'Balanced'], ['relaxed', 'Relaxed'], ['packed', 'Packed']],
    done: 'Your trip is ready — check the map and tap a pin to open it in Google Maps.',
  },
  clara: {
    name: 'Clara', role: 'Tutor', label: 'Explanation',
    task: 'Explains confusing topics in plain words — and quizzes you on them.',
    greet: "Hi! I'm Clara. Tell me what confuses you and I'll explain it simply.",
    placeholder: 'e.g. “What is inflation?” or paste a confusing paragraph…',
    example: 'What is compound interest?',
    options: [['simple', 'Super simple'], ['normal', 'Normal'], ['deep', 'In depth'], ['quiz', 'Quiz me']],
    done: 'There you go! Try the quick check at the end.',
  },
};

const el = {
  roster: $('#roster'), portrait: $('#portraitArt'), name: $('#agentName'), role: $('#agentRole'),
  bubble: $('#bubble'), bubbleText: $('#bubbleText'), taskFor: $('#taskFor'), task: $('#task'), count: $('#count'),
  opts: $('#opts'), form: $('#taskForm'), run: $('#runBtn'), runLabel: $('#runLabel'), stop: $('#stopBtn'),
  clear: $('#clearBtn'), example: $('#exampleBtn'), workOut: $('#workOut'), log: $('#stepsLog'), out: $('#out'),
  sources: $('#sources'), copy: $('#copyBtn'), resultLabel: $('#resultLabel'), banner: $('#banner'), taskLine: $('#agentTask'), map: $('#tripMap'), charts: $('#charts'), recent: $('#recent'), download: $('#downloadBtn'), share: $('#shareBtn'), earlier: $('#earlier'), asked: $('#asked'), follow: $('#followForm'), followInput: $('#followInput'),
};

const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage blocked */ } },
};
const chosen = store.get('rotan.agentOptions', {});
let current = 'ronan';
// Old links (#riko, #nami …) still open the right agent
const ALIAS = { riko: 'sage', nami: 'vera', kai: 'sterling', sora: 'lyra', mei: 'clara', rotan: 'ronan' };
const hashId = () => { const h = location.hash.slice(1); return ALIAS[h] || h; };
let controller = null;
let resultText = '';

/* ---------------- Safe mini markdown ---------------- */
function inline(t, sources, offset) {
  return esc(t)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*\w])\*(?![\s*])([^*\n]+?)\*(?!\w)/g, '$1<em>$2</em>')
    .replace(/\[(\d{1,2})\]/g, (m, n) => {
      const s = sources[Number(n) - 1 + offset];
      return s ? `<a class="cite" href="${esc(s.url)}"${/^https?:/.test(s.url) ? ' target="_blank" rel="noopener noreferrer"' : ''}>[${n}]</a>` : m;
    });
}
function md(src, sources = [], offset = 0) {
  src = String(src).replace(/【(\d{1,2})(?:†[^】]*)?】/g, '[$1]'); // some models cite as 【1】
  let html = '', list = null, rows = null;
  const close = () => { if (list) { html += `</${list}>`; list = null; } };
  const flush = () => {
    if (!rows) return;
    const [head, ...body] = rows;
    html += `<div class="tbl"><table><thead><tr>${head.map((c) => `<th>${inline(c, sources, offset)}</th>`).join('')}</tr></thead><tbody>${body.map((r) => `<tr>${r.map((c) => `<td>${inline(c, sources, offset)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    rows = null;
  };
  for (const raw of String(src).replace(/\r/g, '').split('\n')) {
    const l = raw.trimEnd();
    let m;
    if (/^\s*\|.*\|\s*$/.test(l)) { close(); if (!(/^\s*\|?[\s:|-]+\|?\s*$/.test(l) && l.includes('-'))) (rows ??= []).push(l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim())); continue; }
    flush();
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(l)) { close(); html += '<hr>'; }
    else if ((m = l.match(/^#{1,6}\s+(.*)$/))) { close(); html += `<h3>${inline(m[1], sources, offset)}</h3>`; }
    else if ((m = l.match(/^\s*[-*•]\s+(.*)$/))) { if (list !== 'ul') { close(); html += '<ul>'; list = 'ul'; } html += `<li>${inline(m[1], sources, offset)}</li>`; }
    else if ((m = l.match(/^\s*\d+[.)]\s+(.*)$/))) { if (list !== 'ol') { close(); html += '<ol>'; list = 'ol'; } html += `<li>${inline(m[1], sources, offset)}</li>`; }
    else if (!l.trim()) close();
    else { close(); html += `<p>${inline(l, sources, offset)}</p>`; }
  }
  flush(); close();
  return html;
}

/* ---------------- Roster & stage ---------------- */
el.roster.innerHTML = Object.entries(AGENTS).map(([id, a]) =>
  `<button class="agent-card${id === 'ronan' ? ' captain' : ''}" role="tab" data-agent="${id}" aria-selected="false" title="${esc(a.task)}"><span class="mini" data-avatar="${id}" data-name="${a.name}"></span><b>${a.name}</b><small>${a.role}</small></button>`).join('');
window.RotanAvatars.mount(el.roster);

function say(text, busy = false) {
  el.bubbleText.innerHTML = busy ? `${esc(text)}<span class="dots"></span>` : esc(text);
  el.bubble.classList.remove('pop');
  void el.bubble.offsetWidth; // restart the pop animation
  el.bubble.classList.add('pop');
}

function selectAgent(id, { keepText = false } = {}) {
  if (!AGENTS[id]) id = 'ronan';
  if (controller) controller.abort();
  current = id;
  document.body.dataset.agent = id; // drives the character's signature colour
  const a = AGENTS[id];
  [...el.roster.children].forEach((b) => b.setAttribute('aria-selected', String(b.dataset.agent === id)));
  el.portrait.dataset.avatar = id;
  el.portrait.dataset.name = a.name;
  window.RotanAvatars.mount(el.portrait.parentElement);
  el.name.textContent = a.name;
  el.role.textContent = a.role;
  el.taskLine.textContent = a.task;
  el.taskFor.textContent = a.name;
  el.runLabel.textContent = `Send ${a.name}`;
  el.resultLabel.textContent = a.label;
  el.task.placeholder = a.placeholder;
  el.opts.innerHTML = a.options.map(([k, label]) => `<button type="button" role="radio" data-opt="${k}" aria-checked="false">${esc(label)}</button>`).join('');
  el.opts.hidden = !a.options.length;
  selectOpt(chosen[id] || a.options[0]?.[0]);
  if (!keepText) el.task.value = '';
  updateCount();
  el.workOut.hidden = true;
  el.follow.hidden = true;
  lastQuestion = '';
  renderHistory();
  say(a.greet);
  if (location.hash.slice(1) !== id) history.replaceState(null, '', `#${id}`);
  document.title = `${a.name} — Rotan Agents`;
  document.dispatchEvent(new CustomEvent("rotan:agent", { detail: { id } }));
}
function selectOpt(k) { [...el.opts.children].forEach((b) => b.setAttribute('aria-checked', String(b.dataset.opt === k))); }
const currentOpt = () => el.opts.querySelector('[aria-checked="true"]')?.dataset.opt;

function updateCount() {
  el.count.textContent = `${el.task.value.length.toLocaleString('en-US')} / 8,000`;
  el.run.disabled = !el.task.value.trim() || !!controller;
}

/* ---------------- Run ---------------- */
function addStep(text) {
  const prev = el.log.querySelector('li.run');
  if (prev) prev.className = 'done';
  const li = document.createElement('li');
  li.className = 'run';
  li.textContent = text;
  el.log.append(li);
}

// Conversation with the current agent: the last question/answer, so follow-ups have context
let lastQuestion = '';

async function run(followUp = '') {
  const text = (followUp || el.task.value).trim();
  if (!text || controller) return;
  const id = current, a = AGENTS[id];
  const previous = followUp && lastQuestion && resultText.trim() ? { question: lastQuestion, answer: resultText } : null;
  if (previous) {
    // keep the earlier answer, collapsed, above the new one
    const d = document.createElement('details');
    d.className = 'earlier-item';
    d.innerHTML = `<summary>${esc(clipText(lastQuestion, 90))}</summary><div class="out">${el.out.innerHTML}</div>`;
    el.earlier.append(d);
  } else {
    el.earlier.innerHTML = '';
  }
  lastQuestion = text;
  lastSources = [];
  el.charts.innerHTML = '';
  el.map.hidden = true;
  if (!followUp) saveHistory(id, text);
  el.asked.textContent = previous ? `Follow-up: ${text}` : '';
  el.asked.hidden = !previous;
  controller = new AbortController();
  busy(true);
  resultText = '';
  let sources = [], offset = 0, frame = 0;
  el.workOut.hidden = false;
  el.log.innerHTML = '';
  el.sources.hidden = true;
  el.copy.disabled = true;
  el.out.innerHTML = `<p class="waiting">${esc(a.name)} is on it…</p>`;
  say(`On it!`, true);
  const paint = (live) => { frame = 0; el.out.innerHTML = md(resultText, sources, offset) + (live ? '<span class="caret"></span>' : ''); };

  try {
    const res = await fetch(`/api/agents/${id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
      body: JSON.stringify({ text, option: currentOpt(), ...(previous && { previous }) }),
      signal: controller.signal,
    });
    if (!res.ok) {
      let msg = `Server responded with ${res.status}`;
      try { msg = (await res.json()).error || msg; } catch { /* not JSON */ }
      throw new Error(msg);
    }
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let cut;
      while ((cut = buf.indexOf('\n\n')) >= 0) {
        const block = buf.slice(0, cut);
        buf = buf.slice(cut + 2);
        let event = 'message', data = '';
        for (const line of block.split('\n')) {
          if (line.startsWith('event:')) event = line.slice(6).trim();
          else if (line.startsWith('data:')) data += line.slice(5).trim();
        }
        let d = {};
        try { d = JSON.parse(data || '{}'); } catch { continue; }
        if (event === 'step') { addStep(d.text); say(d.text, true); }
        else if (event === 'assigned' && AGENTS[d.id]) { el.resultLabel.textContent = `${AGENTS[d.id].label} · by ${AGENTS[d.id].name}`; }
        else if (event === 'sources') { lastSources = d.sources || []; sources = d.sources || []; offset = d.citeOffset || 0; renderSources(sources); }
        else if (event === 'charts') { drawCharts(d.symbols || []); }
        else if (event === 'places') { drawMap(d.places || []); }
        else if (event === 'token') { resultText += d.content; if (!frame) frame = requestAnimationFrame(() => paint(true)); }
        else if (event === 'error') throw new Error(d.message || 'Something went wrong.');
      }
    }
    if (frame) cancelAnimationFrame(frame);
    if (!resultText.trim()) throw new Error('No answer came back. Please try again.');
    paint(false);
    el.log.querySelectorAll('li.run').forEach((li) => { li.className = 'done'; });
    say(a.done);
    setTimeout(() => document.dispatchEvent(new CustomEvent("rotan:done", { detail: { id } })), 600);
  } catch (e) {
    if (frame) cancelAnimationFrame(frame);
    const msg = e.name === 'AbortError' ? 'Stopped.' : e.message === 'Failed to fetch' ? 'Can’t reach the server. Make sure Rotan is running.' : e.message;
    el.log.querySelectorAll('li.run').forEach((li) => { li.className = 'fail'; });
    el.out.innerHTML = (resultText ? md(resultText, sources, offset) : '') + `<p class="err">${esc(msg)}</p>`;
    say(e.name === 'AbortError' ? 'Okay, I stopped.' : 'Hmm, something went wrong. Want to try again?');
  } finally {
    controller = null;
    busy(false);
    el.copy.disabled = el.download.disabled = !resultText.trim();
    el.follow.hidden = !resultText.trim();
  }
}
const clipText = (t, n) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);

function renderSources(list) {
  el.sources.hidden = !list.length;
  el.sources.innerHTML = list.map((s, i) => `<a href="${esc(s.url)}"${/^https?:/.test(s.url) ? ' target="_blank" rel="noopener noreferrer"' : ''} title="${esc(s.title)}"><b>${i + 1}</b><span>${esc(s.title)}</span></a>`).join('');
}
function busy(on) {
  document.body.dataset.busy = String(on);
  el.run.hidden = on;
  el.stop.hidden = !on;
  updateCount();
}

/* ---------------- Events ---------------- */
el.roster.addEventListener('click', (e) => {
  const b = e.target.closest('[data-agent]');
  if (b && b.dataset.agent !== current) selectAgent(b.dataset.agent, { keepText: !!el.task.value.trim() });
});
el.opts.addEventListener('click', (e) => {
  const b = e.target.closest('[data-opt]');
  if (!b) return;
  selectOpt(b.dataset.opt);
  chosen[current] = b.dataset.opt;
  store.set('rotan.agentOptions', chosen);
});
el.task.addEventListener('input', updateCount);
el.follow.addEventListener('submit', (e) => {
  e.preventDefault();
  const q = el.followInput.value.trim();
  if (!q || controller) return;
  el.followInput.value = '';
  run(q);
});
el.task.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); run(); } });
el.form.addEventListener('submit', (e) => { e.preventDefault(); run(); });
el.stop.addEventListener('click', () => controller?.abort());
el.clear.addEventListener('click', () => { el.task.value = ''; updateCount(); el.workOut.hidden = true; el.task.focus(); });
el.example.addEventListener('click', () => { el.task.value = AGENTS[current].example; updateCount(); el.task.focus(); });
el.copy.addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(resultText.trim()); el.copy.textContent = 'Copied ✓'; setTimeout(() => { el.copy.textContent = 'Copy'; }, 1400); } catch { /* blocked */ }
});
window.addEventListener('hashchange', () => { const h = hashId(); if (h !== current && AGENTS[h]) selectAgent(h); });

/* ---------------- Start ---------------- */
(async () => {
  try {
    const h = await (await fetch('/api/health')).json();
    if (!h.features?.agents) {
      el.banner.innerHTML = 'The agents aren’t connected yet: add at least <code>GROQ_API_KEY</code> to <code>backend/.env</code> and restart the server. The <a href="/investor.html"><u>Markets</u></a> dashboard works without a key.';
      el.banner.hidden = false;
    }
  } catch {
    el.banner.textContent = 'Can’t reach the Rotan server. Start it (jalankan.bat) and reload this page.';
    el.banner.hidden = false;
  }
})();

selectAgent(hashId());
const pre = new URLSearchParams(location.search).get('task');
if (pre) { el.task.value = pre.slice(0, 8000); updateCount(); history.replaceState(null, '', `${location.pathname}#${current}`); }

// Sky parallax (stars drift while scrolling)
{
  let ticking = false;
  const setSky = () => { ticking = false; const max = Math.max(1, document.documentElement.scrollHeight - innerHeight); document.documentElement.style.setProperty('--sp', (scrollY / max).toFixed(3)); };
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(setSky); } }, { passive: true });
  setSky();
}


/* ---------------- Mini price charts (Sterling) ---------------- */
let lastSources = [];
async function drawCharts(symbols) {
  el.charts.innerHTML = symbols.map((sym) => `<div class="mini-chart" data-sym="${esc(sym)}"><div class="mc-head"><b>${esc(sym)}</b><span>6 months</span></div><div class="mc-body"></div></div>`).join('');
  await Promise.all(symbols.map(async (sym) => {
    const box = el.charts.querySelector(`[data-sym="${CSS.escape(sym)}"] .mc-body`);
    try {
      const r = await fetch(`/api/market/chart/${encodeURIComponent(sym)}?range=6mo&interval=1d`);
      const d = await r.json();
      const closes = (d.candles || []).map((c) => c.close).filter((v) => v != null);
      if (closes.length < 2) throw new Error('no data');
      const w = 320, h = 90, min = Math.min(...closes), max = Math.max(...closes), span = max - min || 1;
      const pts = closes.map((v, i) => `${(i / (closes.length - 1)) * w},${h - 6 - ((v - min) / span) * (h - 12)}`).join(' ');
      const change = ((closes.at(-1) - closes[0]) / closes[0]) * 100;
      box.innerHTML = `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-label="${esc(sym)} price, last 6 months"><defs><linearGradient id="g-${esc(sym).replace(/[^a-z0-9]/gi, '')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--c)" stop-opacity=".35"/><stop offset="1" stop-color="var(--c)" stop-opacity="0"/></linearGradient></defs><polygon points="0,${h} ${pts} ${w},${h}" fill="url(#g-${esc(sym).replace(/[^a-z0-9]/gi, '')})"/><polyline points="${pts}" fill="none" stroke="var(--c)" stroke-width="2" vector-effect="non-scaling-stroke"/></svg><span class="mc-change ${change >= 0 ? 'up' : 'down'}">${change >= 0 ? '+' : ''}${change.toFixed(1)}%</span>`;
    } catch { box.innerHTML = '<span class="mc-empty">Chart unavailable</span>'; }
  }));
}

/* ---------------- Recent tasks (this browser only) ---------------- */
function saveHistory(id, text) {
  const all = store.get('rotan.history', {});
  all[id] = [text, ...(all[id] || []).filter((t) => t !== text)].slice(0, 6);
  store.set('rotan.history', all);
  renderHistory();
}
function renderHistory() {
  const list = store.get('rotan.history', {})[current] || [];
  el.recent.hidden = !list.length;
  el.recent.innerHTML = list.length ? `<span>Recent</span>${list.map((t) => `<button type="button" title="${esc(t)}">${esc(t.length > 48 ? `${t.slice(0, 47)}…` : t)}</button>`).join('')}` : '';
}
el.recent.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  el.task.value = b.title;
  updateCount();
  el.task.focus();
});

/* ---------------- Download & share ---------------- */
el.download.addEventListener('click', () => {
  if (!resultText.trim()) return;
  const a = AGENTS[current];
  const md = `# ${a.name} — ${lastQuestion}\n\n${resultText.trim()}\n${lastSources.length ? `\n## Sources\n${lastSources.map((s, i) => `${i + 1}. [${s.title}](${new URL(s.url, location.origin).href})`).join('\n')}\n` : ''}\n— Rotan Agents\n`;
  const url = URL.createObjectURL(new Blob([md], { type: 'text/markdown' }));
  const link = Object.assign(document.createElement('a'), { href: url, download: `rotan-${current}-${Date.now()}.md` });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
});
el.share.addEventListener('click', async () => {
  const q = lastQuestion || el.task.value.trim();
  if (!q) return;
  const link = `${location.origin}/agents.html?task=${encodeURIComponent(q)}#${current}`;
  try { await navigator.clipboard.writeText(link); el.share.textContent = 'Link copied ✓'; } catch { el.share.textContent = 'Copy failed'; }
  setTimeout(() => { el.share.textContent = 'Share'; }, 1600);
});
renderHistory();


/* ---------------- Trip map (Atlas) — Leaflet + OpenStreetMap ---------------- */
let tripMap = null, tripLayer = null;
function drawMap(places) {
  if (!window.L || !places.length) return;
  el.map.hidden = false;
  if (!tripMap) {
    tripMap = L.map(el.map, { scrollWheelZoom: false, attributionControl: true });
    // Free OpenStreetMap tiles (no key); darkened with a CSS filter to match the black theme
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(tripMap);
  }
  if (tripLayer) tripLayer.remove();
  tripLayer = L.layerGroup().addTo(tripMap);
  const pts = [];
  for (const p of places) {
    if (p.lat == null || p.lon == null) continue;
    const icon = L.divIcon({ className: '', html: `<span class="pin${p.food ? ' food' : ''}">${p.n}</span>`, iconSize: [26, 26], iconAnchor: [13, 13] });
    const link = `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lon}`;
    L.marker([p.lat, p.lon], { icon, title: p.name }).addTo(tripLayer)
      .bindPopup(`<b>${p.n}. ${esc(p.name)}</b><br><a href="${link}" target="_blank" rel="noopener noreferrer">Open in Google Maps →</a>`);
    pts.push([p.lat, p.lon]);
  }
  setTimeout(() => { tripMap.invalidateSize(); if (pts.length) tripMap.fitBounds(pts, { padding: [30, 30], maxZoom: 14 }); }, 60);
}

/* ---------------- Character guides: each agent shows you how they work ----------------
   First time you open an agent, they walk you through it ("click here, type there").
   Skippable, shown once per agent; "? Show me how" replays it. */
const GUIDE = {
  ronan: {
    hi: 'Yo! I’m <b>Rotan</b>, the captain. Quick tour of how this works — skip anytime.',
    input: '<b>Type any task here</b> — research, a rumor to check, a stock, text to fix. I’ll pick the right teammate for you.',
    roster: 'Or <b>click one of us</b> here to pick a specialist yourself. Everyone has their own guide.',
  },
  sage: {
    hi: 'Hi, I’m <b>Sage</b>! I research the web for you. Let me show you how.',
    input: '<b>Type a question here</b> — or paste a link and I’ll summarize the page.',
    opts: '<b>Pick how deep I go:</b> Quick answer is short, Full report is detailed, Deep research reads more pages (a bit slower).',
  },
  vera: {
    hi: 'I’m <b>Vera</b>, the fact checker. Here’s how to use me.',
    input: '<b>Paste the viral message here</b> — straight from WhatsApp, a post, or a link to a news article.',
  },
  sterling: {
    hi: '<b>Sterling</b> here. Reading markets is easy with me — watch.',
    input: '<b>Type a stock or coin here</b>, like <i>AAPL</i> or <i>Bitcoin</i>. To compare two, write <i>BTC vs ETH</i>.',
  },
  lyra: {
    hi: 'Lyra here! I write for you. Quick tour?',
    input: '<b>Paste your text here</b> — a message, a caption, anything.',
    opts: '<b>Click what I should do</b> with it: polish, make it formal, shorter, write replies, captions or translate.',
  },
  clara: {
    hi: 'Hi! I’m <b>Clara</b>. I explain things simply — here’s how.',
    input: '<b>Type what confuses you here</b>, or paste a hard paragraph.',
    opts: '<b>Choose the level:</b> Super simple, Normal or In depth. Pick <b>Quiz me</b> to test yourself.',
  },
  atlas: {
    hi: 'Atlas here! I plan whole trips. Let me show you.',
    input: '<b>Tell me the trip here:</b> where, how many days, your budget and what you love.',
    opts: '<b>Pick your pace:</b> Relaxed, Balanced or Packed.',
  },
};

function agentTour(id, force = false) {
  if (!window.RotanGuide) return;
  const g = GUIDE[id], a = AGENTS[id];
  if (!g) return;
  const steps = [
    { target: '#portrait', text: g.hi, pad: 4, round: 24 },
    { target: '#task', text: g.input },
    { target: '#exampleBtn', click: true, round: 999, text: 'No idea what to write? <b>Click here</b> and I’ll fill in an example for you.' },
  ];
  if (g.opts && a.options.length) steps.push({ target: '#opts', text: g.opts, pad: 10 });
  steps.push({ target: '#runBtn', click: true, round: 999, text: `Then <b>click “Send ${a.name}”</b> and watch me work, step by step.` });
  if (g.roster) steps.push({ target: '#roster', text: g.roster, pad: 10 });
  steps.push({ target: '#tourBtn', round: 999, text: 'Need this again later? <b>Click “Show me how”</b>. Have fun!', doneLabel: 'Let’s go' });
  RotanGuide.start(steps, { host: id, key: `rotan.tour.${id}`, force });
}
function resultTour(id) {
  if (!window.RotanGuide) return;
  const a = AGENTS[id];
  const steps = [
    { target: '#stepsLog', text: 'This is <b>everything I did</b> — what I searched and read, step by step.', pad: 8 },
    { target: '#out', text: `Here’s your ${a.label.toLowerCase()}. Numbers like <b>[1]</b> are clickable — they open the source.`, pad: 8 },
  ];
  if (!el.map.hidden) steps.push({ target: '#tripMap', text: '<b>Tap a pin</b> on the map to see the place and open it in Google Maps.' });
  if (el.charts.children.length) steps.push({ target: '#charts', text: 'These are the <b>live charts</b> I read for you.' });
  steps.push({ target: '.result-actions', round: 999, text: '<b>Copy</b> the answer, <b>download</b> it, or <b>share</b> a link with a friend.' });
  if (!el.follow.hidden) steps.push({ target: '#followForm', text: 'Want more? <b>Ask a follow-up here</b> — I remember what we just talked about.', doneLabel: 'Nice' });
  RotanGuide.start(steps, { host: id, key: 'rotan.tour.result' });
}
document.addEventListener('rotan:agent', (e) => setTimeout(() => agentTour(e.detail.id), 500));
document.addEventListener('rotan:done', (e) => resultTour(e.detail.id));
document.addEventListener('DOMContentLoaded', () => setTimeout(() => agentTour(current), 700));
$('#tourBtn').addEventListener('click', () => agentTour(current, true));
