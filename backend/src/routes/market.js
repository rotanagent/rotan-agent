import { Router } from 'express';
import { HttpError, chatOnce } from '../lib/llm.js';
import { config } from '../config.js';
import { analyze, series } from '../lib/indicators.js';
import {
  resolveSymbol, getChart, getQuotes, search, news, cryptoFearGreed, cryptoTrending, mapLimit,
} from '../lib/market.js';

const router = Router();

const DISCLAIMER = 'Not a recommendation to buy or sell. Data may be delayed; always do your own research (DYOR).';

// ---------- Daftar pantauan bawaan ----------
const OVERVIEW = {
  us: ['^GSPC', '^IXIC', '^DJI', 'AAPL', 'MSFT', 'NVDA', 'AMZN', 'TSLA'],
  global: ['^FTSE', '^GDAXI', '^N225', '^HSI', '^JKSE', 'DX-Y.NYB'],
  commodities: ['GC=F', 'SI=F', 'CL=F', 'BZ=F'],
  forex: ['EURUSD=X', 'GBPUSD=X', 'JPY=X', 'AUDUSD=X', 'IDR=X'],
  crypto: ['BTC-USD', 'ETH-USD', 'SOL-USD', 'BNB-USD', 'XRP-USD', 'DOGE-USD'],
  indonesia: ['BBCA.JK', 'BBRI.JK', 'BMRI.JK', 'TLKM.JK', 'ASII.JK', 'GOTO.JK'],
};

const SCANNER_LISTS = {
  idx: ['BBCA', 'BBRI', 'BMRI', 'BBNI', 'BRIS', 'TLKM', 'ISAT', 'EXCL', 'ASII', 'UNTR', 'UNVR', 'ICBP', 'INDF', 'KLBF', 'CPIN',
    'AMRT', 'MAPI', 'ACES', 'GOTO', 'BUKA', 'ARTO', 'EMTK', 'ADRO', 'PTBA', 'ITMG', 'MEDC', 'PGAS', 'ANTM', 'MDKA', 'INCO',
    'TPIA', 'BRPT', 'SMGR', 'INKP', 'AKRA'].map((s) => `${s}.JK`),
  us: ['AAPL', 'MSFT', 'NVDA', 'GOOGL', 'AMZN', 'META', 'TSLA', 'AVGO', 'AMD', 'NFLX', 'JPM', 'V', 'MA', 'COST', 'LLY', 'WMT', 'KO', 'PEP', 'ORCL', 'INTC', 'PLTR', 'COIN'],
  crypto: ['BTC', 'ETH', 'BNB', 'SOL', 'XRP', 'ADA', 'DOGE', 'TRX', 'TON', 'AVAX', 'DOT', 'LINK', 'LTC', 'BCH', 'SHIB', 'SUI', 'NEAR', 'APT', 'UNI', 'ATOM'].map((s) => `${s}-USD`),
};

const scannerCache = new Map();

// ---------- Endpoint ----------

// GET /api/market/overview
router.get('/overview', async (_req, res) => {
  const entries = await Promise.all(Object.entries(OVERVIEW).map(async ([k, syms]) => [k, await getQuotes(syms)]));
  res.json({ updated: new Date().toISOString(), groups: Object.fromEntries(entries), disclaimer: DISCLAIMER });
});

// GET /api/market/quote?symbols=BBCA,BTC,AAPL
router.get('/quote', async (req, res) => {
  const list = String(req.query.symbols || '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 25);
  if (!list.length) throw new HttpError(400, 'The `symbols` parameter is required');
  const resolved = await Promise.all(list.map((s) => resolveSymbol(s).catch(() => s)));
  const quotes = await getQuotes(resolved);
  res.json({ quotes: quotes.map((q, i) => ({ input: list[i], ...q })) });
});

// GET /api/market/search?q=telkom
router.get('/search', async (req, res) => {
  const q = String(req.query.q || '').trim().slice(0, 50);
  if (q.length < 1) return res.json({ results: [] });
  res.json({ results: await search(q) });
});

// GET /api/market/chart/:symbol?range=1y&interval=1d
router.get('/chart/:symbol', async (req, res) => {
  const symbol = await resolveSymbol(req.params.symbol);
  const range = String(req.query.range || '1y');
  const interval = String(req.query.interval || '1d');
  const data = await getChart(symbol, { range, interval });
  if (!data.candles.length) throw new HttpError(404, 'No price data for this period');
  // Analisis selalu memakai data harian 2 tahun agar SMA200 valid, terlepas dari range chart yang dipilih
  const daily = interval === '1d' && ['2y', '5y', '10y', 'max'].includes(range) ? data : await getChart(symbol, { range: '2y', interval: '1d' });
  const { candles, ...meta } = data;
  res.json({
    meta,
    candles,
    series: series(candles),
    analysis: daily.candles.length >= 30 ? analyze(daily.candles) : null,
    disclaimer: DISCLAIMER,
  });
});

// GET /api/market/news?q=BBCA
router.get('/news', async (req, res) => {
  const q = String(req.query.q || '').trim().slice(0, 80);
  if (!q) throw new HttpError(400, 'The `q` parameter is required');
  res.json({ query: q, items: await news(q, req.query.lang === 'id' ? 'id' : 'en') });
});

// GET /api/market/sentiment — Fear & Greed kripto + koin trending
router.get('/sentiment', async (_req, res) => {
  const [fng, trending] = await Promise.allSettled([cryptoFearGreed(), cryptoTrending()]);
  res.json({
    fearGreed: fng.status === 'fulfilled' ? fng.value : null,
    trending: trending.status === 'fulfilled' ? trending.value : [],
  });
});

// GET /api/market/scanner?list=idx|us|crypto
router.get('/scanner', async (req, res) => {
  const list = SCANNER_LISTS[req.query.list] ? req.query.list : 'us';
  const hit = scannerCache.get(list);
  if (hit && hit.exp > Date.now()) return res.json(hit.value);

  const rows = await mapLimit(SCANNER_LISTS[list], 6, async (symbol) => {
    try {
      const c = await getChart(symbol, { range: '2y', interval: '1d' });
      if (c.candles.length < 60) return null;
      const a = analyze(c.candles);
      const closes = c.candles.map((x) => x.close);
      const prev = closes.at(-2);
      const vols = c.candles.slice(-21, -1).map((x) => x.volume);
      const avgVol = vols.reduce((s, v) => s + v, 0) / (vols.length || 1);
      return {
        symbol: c.symbol, name: c.name, currency: c.currency,
        price: a.price, changePct: prev ? ((a.price - prev) / prev) * 100 : null,
        rsi: a.indicators.rsi14, score: a.score, rating: a.rating,
        perf1m: a.performance.m1, perf3m: a.performance.m3, perf1y: a.performance.y1,
        aboveSma200: a.indicators.sma200 ? a.price > a.indicators.sma200 : null,
        volumeSpike: avgVol ? c.candles.at(-1).volume / avgVol : null,
        fromHigh52wPct: ((a.price - a.high52w) / a.high52w) * 100,
        volatility: a.volatilityAnnualPct,
      };
    } catch {
      return null;
    }
  });
  const value = { list, updated: new Date().toISOString(), rows: rows.filter(Boolean), disclaimer: DISCLAIMER };
  scannerCache.set(list, { value, exp: Date.now() + 15 * 60_000 });
  res.json(value);
});

// POST /api/market/backtest/dca { symbol, amount, years }
// Simulasi nabung rutin bulanan (DCA) dengan harga historis nyata vs investasi sekaligus (lump sum).
router.post('/backtest/dca', async (req, res) => {
  const { symbol: input, amount = 1_000_000, years = 5 } = req.body ?? {};
  const amt = Number(amount);
  const yrs = Math.min(Math.max(Math.round(Number(years) || 5), 1), 20);
  if (!(amt > 0)) throw new HttpError(400, '`amount` must be greater than 0');
  const symbol = await resolveSymbol(input);
  const range = yrs <= 1 ? '1y' : yrs <= 2 ? '2y' : yrs <= 5 ? '5y' : yrs <= 10 ? '10y' : 'max';
  const data = await getChart(symbol, { range, interval: '1mo' });
  const cutoff = Date.now() / 1000 - yrs * 365.25 * 86400;
  // Bulan berjalan sering berupa candle parsial; tetap dipakai sebagai harga terakhir.
  const months = data.candles.filter((c) => c.time >= cutoff - 20 * 86400);
  if (months.length < 2) throw new HttpError(422, 'Not enough historical data for this period');

  const finalPrice = data.price ?? months.at(-1).close;
  let units = 0, invested = 0;
  const timeline = months.map((m) => {
    units += amt / m.close;
    invested += amt;
    return { time: m.time, invested, value: units * m.close };
  });
  timeline[timeline.length - 1].value = units * finalPrice;
  const finalValue = units * finalPrice;

  // Lump sum: seluruh dana diinvestasikan di bulan pertama
  const lumpUnits = invested / months[0].close;
  const lumpValue = lumpUnits * finalPrice;
  const span = (months.at(-1).time - months[0].time) / (365.25 * 86400) || 1;

  // Max drawdown portofolio DCA
  let peak = 0, maxDD = 0;
  for (const p of timeline) { const r = p.value / p.invested; peak = Math.max(peak, r); maxDD = Math.min(maxDD, (r - peak) / peak); }

  res.json({
    symbol: data.symbol, name: data.name, currency: data.currency,
    months: months.length, amountPerMonth: amt,
    invested, finalValue, profit: finalValue - invested, returnPct: ((finalValue - invested) / invested) * 100,
    avgBuyPrice: invested / units, finalPrice, units,
    lumpSum: { value: lumpValue, returnPct: ((lumpValue - invested) / invested) * 100, cagrPct: (Math.pow(lumpValue / invested, 1 / span) - 1) * 100 },
    maxDrawdownPct: maxDD * 100,
    timeline,
    note: 'Monthly closing prices; excludes dividends, broker fees and taxes.',
    disclaimer: DISCLAIMER,
  });
});

// POST /api/market/ai { symbol } — narasi analisis oleh AI (butuh API key LLM)
router.post('/ai', async (req, res) => {
  if (!config.providers.length) throw new HttpError(503, 'AI analysis needs an API key (set GROQ_API_KEY in .env). Technical analysis still works without AI.');
  const symbol = await resolveSymbol(req.body?.symbol);
  const data = await getChart(symbol, { range: '2y', interval: '1d' });
  const a = analyze(data.candles);
  const headlines = await news(symbol.replace(/\.JK$|-USD$|=X$|=F$|\^/g, '') + (symbol.endsWith('.JK') ? ' saham' : ' stock'), symbol.endsWith('.JK') ? 'id' : 'en').catch(() => []);
  const fmt = (v) => (v == null ? '-' : Number(v).toLocaleString('en-US', { maximumFractionDigits: 4 }));

  const context = `ASSET: ${data.name} (${data.symbol}) — ${data.exchange}, currency ${data.currency}
Price: ${fmt(a.price)} | 52w high/low: ${fmt(a.high52w)} / ${fmt(a.low52w)} | Annual volatility: ${fmt(a.volatilityAnnualPct)}%
Performance: 1D ${fmt(a.performance.d1)}%, 1W ${fmt(a.performance.w1)}%, 1M ${fmt(a.performance.m1)}%, 3M ${fmt(a.performance.m3)}%, 6M ${fmt(a.performance.m6)}%, 1Y ${fmt(a.performance.y1)}%
Indicators: SMA20 ${fmt(a.indicators.sma20)}, SMA50 ${fmt(a.indicators.sma50)}, SMA200 ${fmt(a.indicators.sma200)}, RSI14 ${fmt(a.indicators.rsi14)}, MACD hist ${fmt(a.indicators.macdHist)}, ATR14 ${fmt(a.indicators.atr14)}
Technical score: ${a.score} (${a.rating})
Signals: ${a.signals.map((s) => `${s.name}: ${s.verdict} — ${s.note}`).join('; ')}
Support: ${a.levels.supports.map((l) => fmt(l.level)).join(', ') || '-'} | Resistance: ${a.levels.resistances.map((l) => fmt(l.level)).join(', ') || '-'}
News from the last 14 days:
${headlines.slice(0, 8).map((n) => `- ${n.title} (${n.source})`).join('\n') || '- (none)'}`;

  const { message, provider, model } = await chatOnce({
    temperature: 0.4,
    maxTokens: 1200,
    messages: [
      { role: 'system', content: 'You are an objective market analyst. Write in English, in markdown, concise and clear. Use ONLY the data provided. Structure: **Summary** (2-3 sentences), **Trend & Momentum**, **Key Levels** (support/resistance, ATR-based stop-loss zone), **News Sentiment**, **Scenarios** (bullish & bearish with their triggers), **Risks**. Never give a definitive buy/sell order; give scenarios. End with a short disclaimer.' },
      { role: 'user', content: context },
    ],
  });
  res.json({ symbol: data.symbol, analysis: message.content, provider, model, disclaimer: DISCLAIMER });
});

export default router;
