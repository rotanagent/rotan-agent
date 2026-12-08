// Rotan Markets — investor & trader dashboard
'use strict';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const API = '/api/market';

// ======================= UTIL =======================
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Accepts "10,000.50", "10000.5", and European/Indonesian "10.000,50" or "1.000.000" */
function parseNum(v) {
  let s = String(v ?? '').trim().replace(/\s|Rp|\$|€|£/gi, '');
  if (!s) return NaN;
  const lastComma = s.lastIndexOf(','), lastDot = s.lastIndexOf('.');
  if (lastComma >= 0 && lastDot >= 0) {
    // whichever separator comes last is the decimal point
    s = lastComma > lastDot ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  } else if (lastComma >= 0) {
    s = /^-?\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.');
  } else if (/^-?\d{1,3}(\.\d{3}){2,}$/.test(s)) {
    s = s.replace(/\./g, '');
  }
  return Number(s);
}

const nf = (d) => new Intl.NumberFormat('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
function decimalsFor(v, cur) {
  const a = Math.abs(v);
  if (cur === 'IDR') return a < 10 ? 2 : 0;
  if (a >= 1000) return 2;
  if (a >= 1) return 2;
  if (a >= 0.01) return 4;
  return 8;
}
function fmtPx(v, cur, type) {
  if (v == null || Number.isNaN(v)) return '–';
  const n = nf(decimalsFor(v, cur)).format(v);
  if (type === 'INDEX' || type === 'CURRENCY') return n;
  if (cur === 'IDR') return `Rp${n}`;
  if (cur === 'USD') return `$${n}`;
  return cur ? `${n} ${cur}` : n;
}
const fmtNum = (v, d = 0) => (v == null || Number.isNaN(v) ? '–' : nf(d).format(v));
const fmtPct = (v, d = 2) => (v == null || Number.isNaN(v) ? '–' : `${v > 0 ? '+' : ''}${nf(d).format(v)}%`);
const cls = (v) => (v > 0 ? 'up' : v < 0 ? 'down' : '');
const fmtBig = (v) => {
  if (v == null) return '–';
  const a = Math.abs(v);
  if (a >= 1e12) return `${nf(2).format(v / 1e12)}T`;
  if (a >= 1e9) return `${nf(2).format(v / 1e9)}B`;
  if (a >= 1e6) return `${nf(2).format(v / 1e6)}M`;
  if (a >= 1e3) return `${nf(1).format(v / 1e3)}K`;
  return nf(0).format(v);
};
const timeAgo = (iso) => {
  if (!iso) return '';
  const m = Math.round((Date.now() - new Date(iso)) / 60000);
  if (m < 60) return `${m} min ago`;
  if (m < 1440) return `${Math.round(m / 60)} h ago`;
  return `${Math.round(m / 1440)} d ago`;
};

const LABELS = {
  '^JKSE': 'Jakarta Composite', '^GSPC': 'S&P 500', '^IXIC': 'Nasdaq', '^DJI': 'Dow Jones', '^N225': 'Nikkei 225', '^HSI': 'Hang Seng',
  '^FTSE': 'FTSE 100', '^GDAXI': 'DAX', 'DX-Y.NYB': 'US Dollar Index', 'GC=F': 'Gold', 'SI=F': 'Silver', 'CL=F': 'WTI Crude', 'BZ=F': 'Brent Crude',
  'IDR=X': 'USD/IDR', 'EURUSD=X': 'EUR/USD', 'GBPUSD=X': 'GBP/USD', 'JPY=X': 'USD/JPY', 'AUDUSD=X': 'AUD/USD', 'SGDIDR=X': 'SGD/IDR',
};
const shortSym = (s) => LABELS[s] || s.replace(/\.JK$/, '').replace(/-USD$/, '');

async function api(path, opts) {
  const res = await fetch(API + path, opts);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Failed to load (HTTP ${res.status})`);
  return data;
}

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove('show'), 2600);
}

const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage blocked */ } },
};

function spark(values, w = 64, h = 22) {
  if (!values || values.length < 2) return '';
  const min = Math.min(...values), max = Math.max(...values), r = max - min || 1;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * w},${h - ((v - min) / r) * h}`).join(' ');
  const color = values.at(-1) >= values[0] ? 'var(--up)' : 'var(--down)';
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="${color}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
}

// ======================= TABS & ROUTING =======================
const TABS = ['markets', 'analysis', 'scanner', 'calculators', 'news'];
// Old (Indonesian) links keep working
const TAB_ALIAS = { pasar: 'markets', analisa: 'analysis', kalkulator: 'calculators', berita: 'news' };
let currentTab = null;

function setTab(tab) {
  if (!TABS.includes(tab)) tab = 'markets';
  document.body.dataset.tab = tab;
  $$('.tabs button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
  TABS.forEach((t) => ($(`#panel-${t}`).hidden = t !== tab));
  if (currentTab !== tab) window.scrollTo({ top: 0, behavior: 'instant' });
  currentTab = tab;
  if (tab === 'markets') loadOverview();
  if (tab === 'scanner') loadScanner();
  if (tab === 'news' && !$('#newsList').children.length) loadNews($('#newsInput').value);
  if (tab === 'calculators') { calcPos(); calcAvg(); calcCompound(); }
  if (tab === 'analysis') requestAnimationFrame(() => charts.main && resizeCharts());
}

function route() {
  let [tab, sym] = decodeURIComponent(location.hash.slice(1)).split('/');
  tab = TAB_ALIAS[tab] || tab;
  setTab(tab || 'markets');
  if (tab === 'analysis') {
    // Never show an empty chart: fall back to the last symbol viewed, or AAPL
    if (!sym) {
      sym = state.symbol || store.get('rotan.lastSymbol', 'AAPL');
      history.replaceState(null, '', `#analysis/${encodeURIComponent(sym)}`);
    }
    if (sym !== state.symbol || !state.data) loadSymbol(sym);
  }
}
const go = (hash) => (location.hash === `#${hash}` ? route() : (location.hash = hash));
const openSymbol = (sym) => go(`analysis/${encodeURIComponent(sym)}`);

$$('.tabs button').forEach((b) => b.addEventListener('click', () => go(b.dataset.tab === 'analysis' && state.symbol ? `analysis/${state.symbol}` : b.dataset.tab)));
window.addEventListener('hashchange', route);

// ======================= SEARCH (autocomplete) =======================
function attachSearch(input, box, onPick) {
  let timer, items = [], active = -1;
  const close = () => { box.classList.remove('open'); active = -1; };
  const render = () => {
    box.innerHTML = items.map((r, i) => `<button type="button" role="option" class="${i === active ? 'active' : ''}" data-s="${esc(r.symbol)}"><b>${esc(r.symbol)}</b><span>${esc(r.name)}</span><small>${esc(r.exchange || '')}</small></button>`).join('');
    box.classList.toggle('open', items.length > 0);
  };
  input.addEventListener('input', () => {
    clearTimeout(timer);
    const q = input.value.trim();
    if (q.length < 2) { items = []; return close(); }
    timer = setTimeout(async () => {
      try { items = (await api(`/search?q=${encodeURIComponent(q)}`)).results.slice(0, 7); active = -1; render(); } catch { /* ignore */ }
    }, 280);
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' && items.length) { active = (active + 1) % items.length; render(); e.preventDefault(); }
    else if (e.key === 'ArrowUp' && items.length) { active = (active - 1 + items.length) % items.length; render(); e.preventDefault(); }
    else if (e.key === 'Enter') {
      e.preventDefault();
      const pick = active >= 0 ? items[active].symbol : input.value.trim();
      if (pick) { onPick(pick); input.value = ''; items = []; close(); input.blur(); }
    } else if (e.key === 'Escape') close();
  });
  box.addEventListener('mousedown', (e) => {
    const b = e.target.closest('button');
    if (b) { e.preventDefault(); onPick(b.dataset.s); input.value = ''; items = []; close(); input.blur(); }
  });
  input.addEventListener('blur', () => setTimeout(close, 150));
}
attachSearch($('#globalSearch'), $('#globalSuggest'), openSymbol);

// ======================= MARKETS =======================
const GROUP_TITLES = { us: 'United States', global: 'Global indices', commodities: 'Commodities', forex: 'Forex', crypto: '₿ Crypto', indonesia: 'Indonesia (IDX)' };
const lastPx = new Map();
let overviewTimer;

function quoteCard(q) {
  if (q.error) return '';
  const prev = lastPx.get(q.symbol);
  const flash = prev != null && prev !== q.price ? (q.price > prev ? 'flash-up' : 'flash-down') : '';
  lastPx.set(q.symbol, q.price);
  return `<button class="qcard ${flash}" data-s="${esc(q.symbol)}">
    <div class="sym">${esc(shortSym(q.symbol))}</div>
    <div class="nm">${esc(LABELS[q.symbol] ? q.name : q.name)}</div>
    <div class="px">${fmtPx(q.price, q.currency, q.type)}</div>
    <div class="ch ${cls(q.changePct)}">${fmtPct(q.changePct)}</div>
    ${spark(q.spark)}
  </button>`;
}

async function loadOverview() {
  const box = $('#overviewGroups');
  if (!box.children.length) box.innerHTML = Object.keys(GROUP_TITLES).map(() => '<div class="skeleton" style="height:120px"></div>').join('');
  loadWatchlist();
  loadSentiment();
  try {
    const d = await api('/overview');
    box.innerHTML = Object.entries(d.groups).map(([k, qs]) => `<div class="group"><h2>${GROUP_TITLES[k] || k}</h2><div class="qgrid">${qs.map(quoteCard).join('')}</div></div>`).join('');
    $('#overviewTime').textContent = `Updated ${new Date(d.updated).toLocaleTimeString('en-US')}.`;
  } catch (e) {
    box.innerHTML = `<div class="card glass empty">${esc(e.message)}</div>`;
  }
  clearTimeout(overviewTimer);
  overviewTimer = setTimeout(() => currentTab === 'markets' && !document.hidden && loadOverview(), 60_000);
}
$('#refreshOverview').addEventListener('click', loadOverview);
$('#overviewGroups').addEventListener('click', (e) => { const c = e.target.closest('.qcard'); if (c) openSymbol(c.dataset.s); });

// Watchlist
const WL_KEY = 'simaksi.watchlist';
let watchlist = store.get(WL_KEY, ['AAPL', 'NVDA', 'MSFT', 'BTC-USD', 'ETH-USD', 'GC=F']);

async function loadWatchlist() {
  const box = $('#watchlist');
  if (!watchlist.length) { box.innerHTML = '<div class="empty small">Your watchlist is empty. Add a symbol above.</div>'; return; }
  if (!box.children.length) box.innerHTML = '<div class="skeleton" style="height:200px"></div>';
  try {
    const { quotes } = await api(`/quote?symbols=${encodeURIComponent(watchlist.join(','))}`);
    box.innerHTML = quotes.map((q) => (q.error ? '' : `<div class="qrow" data-s="${esc(q.symbol)}">
      <div><div class="sym">${esc(shortSym(q.symbol))}</div><div class="nm">${esc(q.name)}</div></div>
      <div class="px">${fmtPx(q.price, q.currency, q.type)}</div>
      <div class="ch ${cls(q.changePct)}">${fmtPct(q.changePct)}</div>
      <button class="x" data-del="${esc(q.symbol)}" aria-label="Remove ${esc(q.symbol)}">×</button>
    </div>`)).join('');
  } catch (e) { box.innerHTML = `<div class="empty small">${esc(e.message)}</div>`; }
}
$('#watchlist').addEventListener('click', (e) => {
  const del = e.target.closest('[data-del]');
  if (del) { watchlist = watchlist.filter((s) => s !== del.dataset.del); store.set(WL_KEY, watchlist); loadWatchlist(); return; }
  const row = e.target.closest('.qrow');
  if (row) openSymbol(row.dataset.s);
});
async function addToWatchlist(input) {
  try {
    const { quotes } = await api(`/quote?symbols=${encodeURIComponent(input)}`);
    const q = quotes[0];
    if (!q || q.error) throw new Error(`Symbol "${input}" not found`);
    if (watchlist.includes(q.symbol)) return toast(`${shortSym(q.symbol)} is already in your watchlist`);
    watchlist.unshift(q.symbol);
    store.set(WL_KEY, watchlist);
    toast(`${shortSym(q.symbol)} added to your watchlist`);
    loadWatchlist();
    updateWatchBtn();
  } catch (e) { toast(e.message); }
}
$('#watchForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const v = $('#watchInput').value.trim();
  if (v) { addToWatchlist(v); $('#watchInput').value = ''; }
});

// Crypto sentiment
async function loadSentiment() {
  try {
    const { fearGreed, trending } = await api('/sentiment');
    if (fearGreed?.length) {
      const now = fearGreed[0];
      const color = fngColor(now.value);
      const hist = [...fearGreed].reverse();
      $('#fng').innerHTML = `${gaugeSVG((now.value - 50) * 2, color)}
        <div>
          <div class="fng-val" style="color:${color}">${now.value}</div>
          <div style="font-weight:700;margin-top:4px">${esc(fngLabel(now.label))}</div>
          <div class="muted small">Yesterday ${fearGreed[1]?.value ?? '–'} · Last week ${fearGreed[7]?.value ?? '–'}</div>
          <div class="fng-hist" title="Last 30 days">${hist.map((x) => `<i style="height:${Math.max(x.value, 4)}%;background:${fngColor(x.value)}"></i>`).join('')}</div>
        </div>`;
    } else $('#fng').innerHTML = '<div class="empty small">Data unavailable</div>';
    $('#trending').innerHTML = trending.map((c) => `<button class="chip" data-s="${esc(c.symbol)}"><img src="${esc(c.thumb)}" alt="" loading="lazy" />${esc(c.symbol)}${c.change24h != null ? ` <span class="${cls(c.change24h)}">${fmtPct(c.change24h, 1)}</span>` : ''}</button>`).join('');
  } catch { $('#fng').innerHTML = '<div class="empty small">Sentiment could not be loaded</div>'; }
}
$('#trending').addEventListener('click', (e) => { const c = e.target.closest('[data-s]'); if (c) openSymbol(c.dataset.s); });
const fngColor = (v) => (v < 25 ? '#f43f5e' : v < 45 ? '#fb923c' : v < 56 ? '#a1a1aa' : v < 75 ? '#84cc16' : '#22c55e');
const fngLabel = (l) => l;

/** Gauge setengah lingkaran, score -100..100 */
function gaugeSVG(score, color) {
  const a = Math.PI * (1 - (Math.max(-100, Math.min(100, score)) + 100) / 200);
  const x = 100 + 70 * Math.cos(a), y = 100 - 70 * Math.sin(a);
  return `<svg viewBox="0 0 200 115" role="img" aria-label="Score ${Math.round(score)}">
    <defs><linearGradient id="gg" x1="0" x2="1"><stop offset="0" stop-color="#f43f5e"/><stop offset=".5" stop-color="#a1a1aa"/><stop offset="1" stop-color="#22c55e"/></linearGradient></defs>
    <path d="M20 100 A80 80 0 0 1 180 100" fill="none" stroke="url(#gg)" stroke-width="14" stroke-linecap="round" opacity=".85"/>
    <line x1="100" y1="100" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${color || '#fff'}" stroke-width="4" stroke-linecap="round"/>
    <circle cx="100" cy="100" r="7" fill="${color || '#fff'}"/>
  </svg>`;
}

// ======================= ANALYSIS =======================
const state = { symbol: null, range: '1y', interval: '1d', data: null, ind: store.get('simaksi.ind', { sma20: true, sma50: true, sma200: false, bb: false }) };
const charts = {};
const CHART_COLORS = { sma20: '#f4f4f5', sma50: '#38bdf8', sma200: '#f472b6', bb: 'rgba(196,181,253,.55)' };

function baseChartOpts(extra = {}) {
  return {
    autoSize: true,
    layout: { background: { type: 'solid', color: 'transparent' }, textColor: '#9aa1b5', fontFamily: 'JetBrains Mono, monospace', fontSize: 11 },
    grid: { vertLines: { color: 'rgba(255,255,255,.04)' }, horzLines: { color: 'rgba(255,255,255,.04)' } },
    rightPriceScale: { borderColor: 'rgba(255,255,255,.08)', minimumWidth: 72 },
    timeScale: { borderColor: 'rgba(255,255,255,.08)', timeVisible: true, secondsVisible: false },
    crosshair: { mode: 0 },
    ...extra,
  };
}

function initCharts() {
  if (charts.main || !window.LightweightCharts) return;
  const LC = window.LightweightCharts;
  charts.main = LC.createChart($('#chartMain'), baseChartOpts());
  charts.rsi = LC.createChart($('#chartRsi'), baseChartOpts({ timeScale: { visible: false } }));
  charts.macd = LC.createChart($('#chartMacd'), baseChartOpts());

  charts.candle = charts.main.addCandlestickSeries({ upColor: '#22c55e', downColor: '#f43f5e', borderVisible: false, wickUpColor: '#22c55e', wickDownColor: '#f43f5e' });
  charts.vol = charts.main.addHistogramSeries({ priceScaleId: 'vol', priceFormat: { type: 'volume' }, lastValueVisible: false, priceLineVisible: false });
  charts.main.priceScale('vol').applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
  const line = (color, w = 1.5) => charts.main.addLineSeries({ color, lineWidth: w, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
  charts.sma20 = line(CHART_COLORS.sma20);
  charts.sma50 = line(CHART_COLORS.sma50);
  charts.sma200 = line(CHART_COLORS.sma200, 2);
  charts.bbU = line(CHART_COLORS.bb, 1);
  charts.bbL = line(CHART_COLORS.bb, 1);

  charts.rsiLine = charts.rsi.addLineSeries({ color: '#c4b5fd', lineWidth: 1.5, priceLineVisible: false });
  charts.rsiLine.createPriceLine({ price: 70, color: 'rgba(244,63,94,.6)', lineStyle: 2, lineWidth: 1, axisLabelVisible: true });
  charts.rsiLine.createPriceLine({ price: 30, color: 'rgba(34,197,94,.6)', lineStyle: 2, lineWidth: 1, axisLabelVisible: true });
  charts.macdHist = charts.macd.addHistogramSeries({ priceLineVisible: false, lastValueVisible: false });
  charts.macdLine = charts.macd.addLineSeries({ color: '#38bdf8', lineWidth: 1.5, priceLineVisible: false });
  charts.macdSig = charts.macd.addLineSeries({ color: '#fb923c', lineWidth: 1.5, priceLineVisible: false });

  // Keep scroll/zoom in sync across panes
  const all = [charts.main, charts.rsi, charts.macd];
  let syncing = false;
  all.forEach((c) => c.timeScale().subscribeVisibleLogicalRangeChange((r) => {
    if (syncing || !r) return;
    syncing = true;
    all.forEach((o) => o !== c && o.timeScale().setVisibleLogicalRange(r));
    syncing = false;
  }));
}
function resizeCharts() { /* autoSize handles resizing; kept for compatibility */ }

/** Fill gaps so every pane's logical index lines up with the candles */
function aligned(times, points) {
  const m = new Map(points.map((p) => [p.time, p.value]));
  return times.map((t) => (m.has(t) ? { time: t, value: m.get(t) } : { time: t }));
}

async function loadSymbol(input) {
  state.symbol = input;
  initCharts();
  $('#chartEmpty').textContent = 'Loading data…';
  $('.chart-card').classList.remove('loaded');
  try {
    const d = await api(`/chart/${encodeURIComponent(input)}?range=${state.range}&interval=${state.interval}`);
    state.data = d;
    if (d.meta.symbol !== input) {
      state.symbol = d.meta.symbol;
      history.replaceState(null, '', `#analysis/${encodeURIComponent(d.meta.symbol)}`);
    }
    store.set('rotan.lastSymbol', d.meta.symbol);
    renderAnalysis(d);
    loadSymNews(d.meta);
  } catch (e) {
    $('#chartEmpty').textContent = e.message;
    toast(e.message);
  }
}

function renderAnalysis(d) {
  const { meta, analysis: a } = d;
  const off = meta.gmtoffset || 0;
  const seen = new Set();
  const candles = d.candles.map((c) => ({ ...c, time: c.time + off })).filter((c) => !seen.has(c.time) && seen.add(c.time));
  const times = candles.map((c) => c.time);
  const shift = (arr) => arr.map((p) => ({ ...p, time: p.time + off }));
  const s = Object.fromEntries(Object.entries(d.series).map(([k, v]) => [k, shift(v)]));

  // Header
  const last = candles.at(-1), prev = candles.at(-2);
  const price = meta.price ?? last.close;
  const ref = state.interval === '1d' || state.interval === '1wk' ? prev?.close : meta.previousClose;
  const chg = ref ? ((price - ref) / ref) * 100 : null;
  $('#symHead').innerHTML = `<h1>${esc(shortSym(meta.symbol))} <span class="px">${fmtPx(price, meta.currency, meta.type)}</span> <span class="ch ${cls(chg)}">${fmtPct(chg)}</span></h1>
    <p class="muted">${esc(meta.name)} · ${esc(meta.exchange || '')} · ${esc(meta.currency || '')}</p>`;
  document.title = `${shortSym(meta.symbol)} ${fmtPx(price, meta.currency, meta.type)} — Rotan Markets`;
  updateWatchBtn();
  $('#aiBtn').disabled = false;

  // Chart
  const prec = decimalsFor(price, meta.currency);
  charts.candle.applyOptions({ priceFormat: { type: 'price', precision: prec, minMove: 1 / 10 ** prec } });
  charts.candle.setData(candles.map(({ time, open, high, low, close }) => ({ time, open, high, low, close })));
  charts.vol.setData(candles.map((c) => ({ time: c.time, value: c.volume, color: c.close >= c.open ? 'rgba(34,197,94,.35)' : 'rgba(244,63,94,.35)' })));
  charts.sma20.setData(aligned(times, s.sma20));
  charts.sma50.setData(aligned(times, s.sma50));
  charts.sma200.setData(aligned(times, s.sma200));
  charts.bbU.setData(aligned(times, s.bbUpper));
  charts.bbL.setData(aligned(times, s.bbLower));
  charts.rsiLine.setData(aligned(times, s.rsi));
  charts.macdLine.setData(aligned(times, s.macd));
  charts.macdSig.setData(aligned(times, s.macdSignal));
  charts.macdHist.setData(aligned(times, s.macdHist.map((p) => ({ ...p, color: p.value >= 0 ? 'rgba(34,197,94,.6)' : 'rgba(244,63,94,.6)' }))).map((p) => p));
  applyIndicatorVisibility();
  const fit = () => [charts.main, charts.rsi, charts.macd].forEach((c) => c.timeScale().fitContent());
  fit();
  requestAnimationFrame(() => requestAnimationFrame(fit));
  $('.chart-card').classList.add('loaded');

  if (!a) { $('#scoreGauge').innerHTML = '<p class="muted">Not enough data for analysis yet.</p>'; return; }

  // Score
  const rc = a.score >= 15 ? 'var(--up)' : a.score <= -15 ? 'var(--down)' : 'var(--neutral)';
  $('#scoreGauge').innerHTML = `${gaugeSVG(a.score, rc)}<div class="rating" style="color:${rc}">${esc(a.rating)}</div><div class="muted small">Score ${a.score > 0 ? '+' : ''}${a.score} from ${a.signals.length} indicators</div>`;
  $('#signals').innerHTML = a.signals.map((x) => `<li class="${x.verdict}"><div><b>${esc(x.name)}${x.value != null && x.name.startsWith('RSI') ? ` · ${fmtNum(x.value, 1)}` : ''}</b><span>${esc(x.note)}</span></div></li>`).join('');

  // Level
  const cur = meta.currency, ty = meta.type;
  const lvRows = [
    ...a.levels.resistances.slice().reverse().map((l) => `<div class="lv res"><span>R · ${fmtPx(l.level, cur, ty)}</span><small>${fmtPct(((l.level - a.price) / a.price) * 100, 1)} · ${l.touches}× tested</small></div>`),
    `<div class="lv now"><span>Price · ${fmtPx(a.price, cur, ty)}</span><small>now</small></div>`,
    ...a.levels.supports.map((l) => `<div class="lv sup"><span>S · ${fmtPx(l.level, cur, ty)}</span><small>${fmtPct(((l.level - a.price) / a.price) * 100, 1)} · ${l.touches}× tested</small></div>`),
  ];
  if (a.atrStop) lvRows.push(`<div class="muted small" style="margin-top:6px">ATR stop loss (2×): <b class="mono">${fmtPx(a.atrStop.long, cur, ty)}</b> for a long position</div>`);
  $('#levels').innerHTML = lvRows.join('');

  // Performance & stats
  const P = a.performance;
  $('#perf').innerHTML = [['1 day', P.d1], ['1 week', P.w1], ['1 month', P.m1], ['3 months', P.m3], ['6 months', P.m6], ['1 year', P.y1]]
    .map(([k, v]) => `<div><small>${k}</small><b class="${cls(v)}">${fmtPct(v, 1)}</b></div>`).join('');
  const I = a.indicators;
  $('#stats').innerHTML = [
    ['52-week high', fmtPx(a.high52w, cur, ty)], ['52-week low', fmtPx(a.low52w, cur, ty)],
    ['From the high', fmtPct(((a.price - a.high52w) / a.high52w) * 100, 1)],
    ['RSI (14)', fmtNum(I.rsi14, 1)], ['SMA 50 / 200', `${fmtNum(I.sma50, prec)} / ${fmtNum(I.sma200, prec)}`],
    ['ATR (14)', fmtNum(I.atr14, prec)], ['Annual volatility', `${fmtNum(a.volatilityAnnualPct, 1)}%`],
    ['Last volume', fmtBig(meta.volume ?? last.volume)],
  ].map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('');

  $('#aiOut').className = 'md muted';
  $('#aiOut').textContent = 'AI will summarize the trend, key levels, news sentiment and bullish/bearish scenarios.';
}

function applyIndicatorVisibility() {
  if (!charts.main) return;
  charts.sma20.applyOptions({ visible: state.ind.sma20 });
  charts.sma50.applyOptions({ visible: state.ind.sma50 });
  charts.sma200.applyOptions({ visible: state.ind.sma200 });
  charts.bbU.applyOptions({ visible: state.ind.bb });
  charts.bbL.applyOptions({ visible: state.ind.bb });
  $$('#indToggles button').forEach((b) => b.classList.toggle('on', !!state.ind[b.dataset.ind]));
}

$('#rangeSeg').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  $$('#rangeSeg button').forEach((x) => x.classList.toggle('on', x === b));
  state.range = b.dataset.range;
  state.interval = b.dataset.interval;
  if (state.symbol) loadSymbol(state.symbol);
});
$('#indToggles').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  state.ind[b.dataset.ind] = !state.ind[b.dataset.ind];
  store.set('simaksi.ind', state.ind);
  applyIndicatorVisibility();
});

function updateWatchBtn() {
  const btn = $('#addWatchBtn');
  const sym = state.data?.meta.symbol;
  btn.hidden = !sym;
  const inWl = watchlist.includes(sym);
  btn.textContent = inWl ? '★ In watchlist' : '☆ Add to watchlist';
}
$('#addWatchBtn').addEventListener('click', () => {
  const sym = state.data?.meta.symbol;
  if (!sym) return;
  if (watchlist.includes(sym)) {
    watchlist = watchlist.filter((s) => s !== sym);
    store.set(WL_KEY, watchlist);
    toast(`${shortSym(sym)} removed from your watchlist`);
    updateWatchBtn();
  } else addToWatchlist(sym);
});

async function loadSymNews(meta) {
  const box = $('#symNews');
  box.innerHTML = '<div class="skeleton" style="height:120px"></div>';
  const base = shortSym(meta.symbol);
  const idx = meta.symbol.endsWith('.JK');
  const q = idx ? `saham ${base}` : meta.type === 'CRYPTOCURRENCY' ? `${meta.name.replace(/ USD$/, '')} crypto` : LABELS[meta.symbol] || `${meta.name} stock`;
  try {
    const { items } = await api(`/news?q=${encodeURIComponent(q)}${idx ? '&lang=id' : ''}`);
    box.innerHTML = items.length ? items.slice(0, 8).map(newsItem).join('') : '<div class="empty small">No news yet.</div>';
  } catch { box.innerHTML = '<div class="empty small">News could not be loaded.</div>'; }
}
const newsItem = (n) => `<a class="news-item" href="${esc(n.url)}" target="_blank" rel="noopener noreferrer"><b>${esc(n.title)}</b><small>${esc(n.source)} · ${timeAgo(n.published)}</small></a>`;

// AI
// Safe mini markdown (same renderer as the tools page: headings, lists, tables, rules)
function inline(t, sources) {
  return esc(t)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*\w])\*(?![\s*])([^*\n]+?)\*(?!\w)/g, '$1<em>$2</em>')
    .replace(/\[(\d{1,2})\]/g, (m, n) => {
      const s = sources[Number(n) - 1];
      return s ? `<a class="cite" href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">[${n}]</a>` : m;
    })
    .replace(/(^|\s)(https?:\/\/[^\s<]+[^\s<.,;:!?)])/g, '$1<a href="$2" target="_blank" rel="noopener noreferrer">$2</a>');
}
function md(src, sources = []) {
  let html = '';
  let list = null;
  const close = () => { if (list) { html += `</${list}>`; list = null; } };
  let rows = null; // table rows being collected
  const flushTable = () => {
    if (!rows) return;
    const [head, ...body] = rows;
    html += `<div class="tbl"><table><thead><tr>${head.map((c) => `<th>${inline(c, sources)}</th>`).join('')}</tr></thead><tbody>${body.map((r) => `<tr>${r.map((c) => `<td>${inline(c, sources)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    rows = null;
  };
  for (const raw of String(src).replace(/\r/g, '').split('\n')) {
    const l = raw.trimEnd();
    let m;
    if (/^\s*\|.*\|\s*$/.test(l)) {
      close();
      if (/^\s*\|?[\s:|-]+\|?\s*$/.test(l) && l.includes('-')) continue; // header separator |---|---|
      (rows ??= []).push(l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim()));
      continue;
    }
    flushTable();
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(l)) { close(); html += '<hr>'; }
    else if ((m = l.match(/^#{1,6}\s+(.*)$/))) { close(); html += `<h3>${inline(m[1], sources)}</h3>`; }
    else if ((m = l.match(/^\s*[-*•]\s+(.*)$/))) { if (list !== 'ul') { close(); html += '<ul>'; list = 'ul'; } html += `<li>${inline(m[1], sources)}</li>`; }
    else if ((m = l.match(/^\s*\d+[.)]\s+(.*)$/))) { if (list !== 'ol') { close(); html += '<ol>'; list = 'ol'; } html += `<li>${inline(m[1], sources)}</li>`; }
    else if (!l.trim()) close();
    else { close(); html += `<p>${inline(l, sources)}</p>`; }
  }
  flushTable();
  close();
  return html;
}
$('#aiBtn').addEventListener('click', async () => {
  const sym = state.data?.meta.symbol;
  if (!sym) return;
  const btn = $('#aiBtn'), out = $('#aiOut');
  btn.disabled = true;
  btn.textContent = 'Analyzing…';
  out.className = 'md muted';
  out.innerHTML = '<div class="skeleton" style="height:140px"></div>';
  try {
    const d = await api('/ai', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ symbol: sym }) });
    out.className = 'md';
    out.innerHTML = md(d.analysis) + `<p class="muted small">Written by ${esc(d.model)} · ${esc(d.disclaimer)}</p>`;
  } catch (e) {
    out.className = 'md muted';
    out.textContent = e.message;
  } finally {
    btn.disabled = false;
    btn.textContent = 'Analyze again';
  }
});

// ======================= SCANNER =======================
const scan = { list: 'us', filter: 'all', sort: 'score', asc: false, data: {} };

async function loadScanner() {
  const tbody = $('#scanTable tbody');
  if (!scan.data[scan.list]) {
    tbody.innerHTML = `<tr><td colspan="9"><div class="empty">Scanning ${scan.list === 'idx' ? 'Indonesian stocks' : scan.list === 'us' ? 'US stocks' : 'crypto'}… (~10–20 s for the first scan)</div></td></tr>`;
    try { scan.data[scan.list] = await api(`/scanner?list=${scan.list}`); } catch (e) {
      tbody.innerHTML = `<tr><td colspan="9"><div class="empty">${esc(e.message)}</div></td></tr>`;
      return;
    }
  }
  renderScanner();
}

function renderScanner() {
  const d = scan.data[scan.list];
  if (!d) return;
  $('#scanTime').textContent = `Data from ${new Date(d.updated).toLocaleTimeString('en-US')} · ${d.rows.length} assets.`;
  let rows = [...d.rows];
  const f = scan.filter;
  if (f === 'oversold') rows = rows.filter((r) => r.rsi < 30);
  if (f === 'overbought') rows = rows.filter((r) => r.rsi > 70);
  if (f === 'uptrend') rows = rows.filter((r) => r.aboveSma200 && r.score >= 15);
  if (f === 'downtrend') rows = rows.filter((r) => r.aboveSma200 === false && r.score <= -15);
  if (f === 'volume') rows = rows.filter((r) => r.volumeSpike >= 1.8);
  if (f === 'near_low') rows = rows.filter((r) => r.fromHigh52wPct <= -30);
  if (f === 'gainers') rows = rows.filter((r) => r.changePct > 0).sort((a, b) => b.changePct - a.changePct).slice(0, 10);
  else if (f === 'losers') rows = rows.filter((r) => r.changePct < 0).sort((a, b) => a.changePct - b.changePct).slice(0, 10);
  else rows.sort((a, b) => {
    const k = scan.sort;
    const av = a[k] ?? -Infinity, bv = b[k] ?? -Infinity;
    const r = typeof av === 'string' ? av.localeCompare(bv) : av - bv;
    return scan.asc ? r : -r;
  });
  $$('#scanTable th').forEach((th) => { th.classList.toggle('sorted', th.dataset.k === scan.sort && !['gainers', 'losers'].includes(f)); th.classList.toggle('asc', scan.asc); });

  const badge = (r) => {
    const c = { 'Strong Buy': 'sb', Buy: 'b', Neutral: 'n', Sell: 's', 'Strong Sell': 'ss' }[r.rating];
    return `<span class="badge ${c}">${r.rating}</span>`;
  };
  $('#scanTable tbody').innerHTML = rows.length ? rows.map((r) => `<tr data-s="${esc(r.symbol)}">
    <td class="s"><b>${esc(shortSym(r.symbol))}</b><small>${esc(r.name)}</small></td>
    <td class="r">${fmtPx(r.price, r.currency)}</td>
    <td class="r ${cls(r.changePct)}">${fmtPct(r.changePct)}</td>
    <td class="r ${r.rsi < 30 ? 'up' : r.rsi > 70 ? 'down' : ''}">${fmtNum(r.rsi, 1)}</td>
    <td class="r ${cls(r.perf1m)}">${fmtPct(r.perf1m, 1)}</td>
    <td class="r ${cls(r.perf1y)}">${fmtPct(r.perf1y, 1)}</td>
    <td class="r">${r.volumeSpike ? `${fmtNum(r.volumeSpike, 1)}×` : '–'}</td>
    <td class="r">${fmtPct(r.fromHigh52wPct, 1)}</td>
    <td class="r">${badge(r)}</td>
  </tr>`).join('') : '<tr><td colspan="9"><div class="empty">No assets match this filter right now.</div></td></tr>';
}

$('#scanList').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  $$('#scanList button').forEach((x) => x.classList.toggle('on', x === b));
  scan.list = b.dataset.list;
  loadScanner();
});
$('#scanFilters').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  $$('#scanFilters button').forEach((x) => x.classList.toggle('on', x === b));
  scan.filter = b.dataset.f;
  renderScanner();
});
$('#scanTable thead').addEventListener('click', (e) => {
  const th = e.target.closest('th');
  if (!th) return;
  if (scan.sort === th.dataset.k) scan.asc = !scan.asc; else { scan.sort = th.dataset.k; scan.asc = th.dataset.k === 'symbol'; }
  renderScanner();
});
$('#scanTable tbody').addEventListener('click', (e) => { const tr = e.target.closest('tr[data-s]'); if (tr) openSymbol(tr.dataset.s); });

// ======================= CALCULATORS =======================
const formVals = (form) => Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, parseNum(v)]));
const kv = (rows) => `<div class="kv">${rows.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('')}</div>`;
// Currency-neutral money: works for dollars, euros, rupiah…
const cash = (v) => `${v < 0 ? '-' : ''}${fmtNum(Math.abs(v), Math.abs(v) >= 1000 ? 0 : 2)}`;
const pctOf = (v, d = 1) => `${nf(d).format(v)}%`;

// Position sizing
let posMarket = 'unit';
function calcPos() {
  const f = formVals($('#posCalc'));
  const out = $('#posOut');
  const { capital, risk, entry, sl, tp, fee } = f;
  if (!(capital > 0 && risk > 0 && entry > 0 && sl > 0) || entry === sl) { out.innerHTML = '<p class="muted">Enter your capital, risk, entry price and stop loss.</p>'; return; }
  const idx = posMarket === 'idx';
  const money = cash;
  const long = sl < entry;
  const feePct = (fee || 0) / 100;
  const riskAmt = capital * (risk / 100);
  const perUnitRisk = Math.abs(entry - sl) + entry * feePct;
  let units = riskAmt / perUnitRisk;
  const maxUnits = capital / (entry * (1 + feePct / 2));
  const capped = units > maxUnits;
  if (capped) units = maxUnits;
  let lots = null;
  if (idx) { lots = Math.floor(units / 100); units = lots * 100; } else units = Math.floor(units * 10000) / 10000;

  const posVal = units * entry;
  const loss = units * perUnitRisk;
  const slPct = (Math.abs(entry - sl) / entry) * 100;
  const warns = [];
  let tpRows = [];
  if (tp > 0) {
    const validTp = long ? tp > entry : tp < entry;
    if (!validTp) warns.push(`Take profit must be ${long ? 'above' : 'below'} the entry price for a ${long ? 'long' : 'short'} position.`);
    else {
      const rr = Math.abs(tp - entry) / Math.abs(entry - sl);
      const profit = units * Math.abs(tp - entry) - units * entry * feePct;
      tpRows = [['Potential profit at TP', `<span class="up">+${money(profit)} (+${pctOf((profit / capital) * 100, 2)} of capital)</span>`], ['Risk : Reward', `1 : ${fmtNum(rr, 2)}`]];
      if (rr < 1.5) warns.push(`A 1:${fmtNum(rr, 2)} risk:reward is not ideal. Many traders aim for at least 1:2.`);
      else if (rr >= 2) tpRows.push(['Break-even win rate', `${fmtNum(100 / (1 + rr), 0)}%`]);
    }
  }
  if (idx && lots < 1) warns.push('Capital or risk is too small to buy 1 lot with this stop loss. Increase the risk, tighten the stop, or pick a cheaper stock.');
  if (capped) warns.push('Position size is capped by your capital (no margin). Actual risk is lower than the target.');
  if (risk > 3) warns.push(`${risk}% risk per trade is aggressive. 1–2% is typical.`);
  if (slPct > 15) warns.push(`A ${fmtNum(slPct, 1)}% stop distance is quite wide.`);

  out.innerHTML = `<div class="muted small">${long ? 'LONG (buy)' : 'SHORT (sell)'} · Suggested position size</div>
    <div class="big">${idx ? `${fmtNum(lots)} lots` : `${fmtNum(units, 4)} units`}</div>
    ${kv([
      ...(idx ? [['Shares', fmtNum(units)]] : []),
      ['Position value', `${money(posVal)} (${pctOf((posVal / capital) * 100)} of capital)`],
      ['Max loss at stop', `<span class="down">-${money(loss)} (-${pctOf((loss / capital) * 100, 2)} of capital)</span>`],
      ['Stop distance', fmtPct(long ? -slPct : slPct, 2)],
      ['Break-even price (after fees)', fmtNum(long ? entry * (1 + feePct) : entry * (1 - feePct), entry < 10 ? 4 : 2)],
      ...tpRows,
    ])}
    ${warns.map((w) => `<p class="warn">${w}</p>`).join('')}`;
}
$('#posCalc').addEventListener('input', calcPos);
$('#posMarket').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  $$('#posMarket button').forEach((x) => x.classList.toggle('on', x === b));
  posMarket = b.dataset.m;
  calcPos();
});

// Average down/up
function calcAvg() {
  const { q1, p1, q2, p2, now, target } = formVals($('#avgCalc'));
  const out = $('#avgOut');
  if (!(q1 > 0 && p1 > 0)) { out.innerHTML = '<p class="muted">Enter your current position and the new purchase.</p>'; return; }
  const hasNew = q2 > 0 && p2 > 0;
  const qt = q1 + (hasNew ? q2 : 0);
  const avg = hasNew ? (q1 * p1 + q2 * p2) / qt : p1;
  const d = avg >= 1000 ? 0 : avg < 10 ? 4 : 2;
  const rows = [
    ['Total quantity', fmtNum(qt, 4)],
    ['Total cost', cash(qt * avg)],
  ];
  if (hasNew) rows.unshift(['Change in average', fmtPct(((avg - p1) / p1) * 100, 2)]);
  if (now > 0) {
    const pl = ((now - avg) / avg) * 100;
    rows.push(['Profit / loss now', `<span class="${cls(pl)}">${fmtPct(pl, 2)} · ${cash((now - avg) * qt)}</span>`]);
    rows.push(['Rise needed to break even', now < avg ? fmtPct(((avg - now) / now) * 100, 2) : 'Already above your average']);
  }
  let extra = '';
  if (target > 0) {
    const buyAt = hasNew ? p2 : now;
    if (buyAt > 0 && ((target < p1 && buyAt < target) || (target > p1 && buyAt > target))) {
      const need = (q1 * (p1 - target)) / (target - buyAt);
      extra = `<p class="ok">To reach an average of ${fmtNum(target, d)}, buy <b>${fmtNum(Math.ceil(need))}</b> more at ${fmtNum(buyAt, d)} (≈ ${cash(Math.ceil(need) * buyAt)}).</p>`;
    } else if (buyAt > 0) extra = `<p class="warn">An average of ${fmtNum(target, d)} can't be reached by buying at ${fmtNum(buyAt, d)}. The target must sit between the new price and your old average.</p>`;
    else extra = '<p class="warn">Fill in “At price” or “Current price” to calculate a target average.</p>';
  }
  out.innerHTML = `<div class="muted small">${hasNew ? 'New average' : 'Average'} price</div><div class="big">${fmtNum(avg, d)}</div>${kv(rows)}${extra}`;
}
$('#avgCalc').addEventListener('input', calcAvg);

// Compound
let compChart;
function calcCompound() {
  const { p0 = 0, c = 0, r, n, inf, step } = formVals($('#compCalc'));
  const out = $('#compOut');
  if (!(n > 0 && n <= 60) || Number.isNaN(r)) { out.innerHTML = '<p class="muted">Enter a return and a duration (max 60 years).</p>'; return; }
  const mr = r / 100 / 12;
  let value = p0 || 0, deposit = p0 || 0, monthly = c || 0;
  const pts = [];
  const start = new Date();
  start.setDate(1);
  for (let m = 1; m <= Math.round(n * 12); m++) {
    if (m > 1 && (m - 1) % 12 === 0) monthly *= 1 + (step || 0) / 100;
    value = value * (1 + mr) + monthly;
    deposit += monthly;
    if (m % 12 === 0 || m === Math.round(n * 12)) {
      const t = new Date(start.getFullYear(), start.getMonth() + m, 1);
      pts.push({ time: Math.floor(t / 1000), value, deposit });
    }
  }
  const real = value / Math.pow(1 + (inf || 0) / 100, n);
  out.innerHTML = `<div class="muted small">Final value after ${fmtNum(n)} years</div><div class="big">${cash(value)}</div>
    ${kv([
      ['Total contributions', cash(deposit)],
      ['Investment growth', `<span class="up">${cash(value - deposit)}</span>`],
      ['Multiple of contributions', `${fmtNum(value / (deposit || 1), 2)}×`],
      [`In today's money (${fmtNum(inf || 0, 1)}% inflation)`, cash(real)],
      ['4% passive income (per month)', cash((value * 0.04) / 12)],
    ])}`;
  compChart = drawLines($('#compChart'), compChart, [
    { data: pts.map((p) => ({ time: p.time, value: p.value })), color: '#5eead4', area: true, title: 'Value' },
    { data: pts.map((p) => ({ time: p.time, value: p.deposit })), color: '#a1a1aa', title: 'Contributions' },
  ]);
}
$('#compCalc').addEventListener('input', calcCompound);

// DCA backtest
let dcaChart;
$('#dcaCalc').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target;
  const symbol = form.symbol.value.trim();
  const amount = parseNum(form.amount.value);
  const years = parseNum(form.years.value);
  const out = $('#dcaOut');
  if (!symbol || !(amount > 0)) { out.innerHTML = '<p class="warn">Enter a symbol and a monthly amount.</p>'; return; }
  out.innerHTML = '<div class="skeleton" style="height:120px"></div>';
  try {
    const d = await api('/backtest/dca', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ symbol, amount, years }) });
    const money = (v) => fmtPx(v, d.currency);
    out.innerHTML = `<div class="muted small">${esc(d.name)} · ${d.months} purchases · ${money(d.amountPerMonth)}/month</div>
      <div class="big ${cls(d.returnPct)}">${money(d.finalValue)}</div>
      ${kv([
        ['Total invested', money(d.invested)],
        ['Profit / loss', `<span class="${cls(d.profit)}">${money(d.profit)} (${fmtPct(d.returnPct, 1)})</span>`],
        ['Average buy price', fmtPx(d.avgBuyPrice, d.currency)],
        ['Current price', fmtPx(d.finalPrice, d.currency)],
        ['Vs. lump sum at the start', `<span class="${cls(d.lumpSum.returnPct)}">${fmtPct(d.lumpSum.returnPct, 1)} (CAGR ${fmtPct(d.lumpSum.cagrPct, 1)}/yr)</span>`],
        ['Max drawdown', `<span class="down">${fmtPct(d.maxDrawdownPct, 1)}</span>`],
      ])}
      <p class="muted small" style="margin:10px 0 0">${esc(d.note)}</p>`;
    dcaChart = drawLines($('#dcaChart'), dcaChart, [
      { data: d.timeline.map((p) => ({ time: p.time, value: p.value })), color: d.returnPct >= 0 ? '#22c55e' : '#f43f5e', area: true, title: 'Portfolio value' },
      { data: d.timeline.map((p) => ({ time: p.time, value: p.invested })), color: '#a1a1aa', title: 'Total invested' },
    ]);
  } catch (err) { out.innerHTML = `<p class="warn">${esc(err.message)}</p>`; }
});

function drawLines(el, existing, series) {
  if (!window.LightweightCharts) return existing;
  if (existing) existing.remove();
  el.innerHTML = '';
  const chart = window.LightweightCharts.createChart(el, baseChartOpts({ timeScale: { borderColor: 'rgba(255,255,255,.08)' }, handleScroll: false, handleScale: false }));
  series.forEach((s) => {
    const opts = { lineWidth: 2, priceLineVisible: false, lastValueVisible: false, title: s.title, priceFormat: { type: 'custom', formatter: fmtBig } };
    const ser = s.area
      ? chart.addAreaSeries({ ...opts, lineColor: s.color, topColor: `${s.color}55`, bottomColor: `${s.color}00` })
      : chart.addLineSeries({ ...opts, color: s.color, lineStyle: 2 });
    const seen = new Set();
    ser.setData(s.data.filter((p) => !seen.has(p.time) && seen.add(p.time)));
  });
  // autoSize only knows the size after layout; fit again on the next frame
  requestAnimationFrame(() => requestAnimationFrame(() => chart.timeScale().fitContent()));
  return chart;
}

// ======================= NEWS =======================
async function loadNews(q) {
  const box = $('#newsList');
  box.innerHTML = Array.from({ length: 5 }, () => '<div class="skeleton" style="height:64px"></div>').join('');
  try {
    const { items } = await api(`/news?q=${encodeURIComponent(q)}`);
    box.innerHTML = items.length ? items.map(newsItem).join('') : '<div class="empty">No news for this topic.</div>';
  } catch (e) { box.innerHTML = `<div class="empty">${esc(e.message)}</div>`; }
}
$('#newsForm').addEventListener('submit', (e) => { e.preventDefault(); const q = $('#newsInput').value.trim(); if (q) loadNews(q); });
$('#newsQuick').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  $('#newsInput').value = b.textContent;
  loadNews(b.textContent);
});

// ======================= START =======================
document.addEventListener('visibilitychange', () => { if (!document.hidden && currentTab === 'markets') loadOverview(); });
route();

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
