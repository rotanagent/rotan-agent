// Data pasar gratis tanpa API key: Yahoo Finance (saham IDX/US, kripto, forex, emas, indeks),
// Alternative.me (Fear & Greed), CoinGecko (trending), Google News RSS (berita).

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const HOSTS = ['https://query1.finance.yahoo.com', 'https://query2.finance.yahoo.com'];

// ---------- Cache sederhana di memori ----------
const cache = new Map();
/** Cache dengan stale-on-error: jika sumber gagal (mis. 429), data lama tetap dipakai. */
async function cached(key, ttlMs, fn) {
  const hit = cache.get(key);
  if (hit && hit.exp > Date.now() && 'value' in hit) return hit.value;
  if (hit?.pending) return hit.pending;
  const pending = fn().then(
    (value) => { cache.set(key, { value, exp: Date.now() + ttlMs }); return value; },
    (err) => {
      if (hit && 'value' in hit) { cache.set(key, { value: hit.value, exp: Date.now() + 60_000 }); return hit.value; }
      cache.delete(key);
      throw err;
    },
  );
  cache.set(key, { ...(hit && 'value' in hit ? { value: hit.value } : {}), pending, exp: 0 });
  if (cache.size > 2000) cache.delete(cache.keys().next().value);
  return pending;
}

async function fetchJSON(url, timeout = 12_000) {
  const cg = (process.env.COINGECKO_API_KEY || '').trim() && url.startsWith('https://api.coingecko.com/');
  const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json', ...(cg && { 'x-cg-demo-api-key': process.env.COINGECKO_API_KEY.trim() }) }, signal: AbortSignal.timeout(timeout) });
  if (!res.ok) {
    const err = new Error(`HTTP ${res.status} from ${new URL(url).host}`);
    err.status = res.status;
    throw err;
  }
  return res.json().catch(() => { throw Object.assign(new Error('Invalid data response'), { status: 502 }); });
}

async function yahoo(path) {
  let lastErr;
  for (const host of HOSTS) {
    try { return await fetchJSON(host + path); } catch (e) { lastErr = e; if (e.status === 404) break; }
  }
  throw lastErr;
}

// ---------- Simbol ----------
/** Normalisasi input user: "bbca" -> "BBCA.JK", "btc" -> "BTC-USD", "eurusd" -> "EURUSD=X", "emas" -> "GC=F" */
const ALIASES = {
  IHSG: '^JKSE', JCI: '^JKSE', SP500: '^GSPC', 'S&P500': '^GSPC', SPX: '^GSPC', NASDAQ: '^IXIC', DOW: '^DJI', NIKKEI: '^N225', HSI: '^HSI',
  EMAS: 'GC=F', GOLD: 'GC=F', XAUUSD: 'GC=F', XAU: 'GC=F', PERAK: 'SI=F', SILVER: 'SI=F', MINYAK: 'CL=F', OIL: 'CL=F', WTI: 'CL=F', BRENT: 'BZ=F',
  USDIDR: 'IDR=X', DOLAR: 'IDR=X', DXY: 'DX-Y.NYB',
};
const CRYPTO = new Set(['BTC', 'ETH', 'BNB', 'SOL', 'XRP', 'ADA', 'DOGE', 'TRX', 'TON', 'AVAX', 'DOT', 'LINK', 'MATIC', 'POL', 'SHIB', 'LTC', 'BCH', 'UNI', 'NEAR', 'APT', 'SUI', 'PEPE', 'ARB', 'OP', 'ATOM',
  'WIF', 'BONK', 'FLOKI', 'TRUMP', 'HYPE', 'PENGU', 'FET', 'RENDER', 'TAO', 'INJ', 'SEI', 'TIA', 'JUP', 'PYTH', 'ONDO', 'ENA', 'WLD', 'FLOW']);
const FX = /^(USD|EUR|GBP|JPY|AUD|NZD|CAD|CHF|SGD|IDR|CNY|HKD|MYR)(USD|EUR|GBP|JPY|AUD|NZD|CAD|CHF|SGD|IDR|CNY|HKD|MYR)$/;

export function normalizeSymbol(input) {
  let s = String(input || '').trim().toUpperCase().replace(/\s+/g, '');
  if (!s) throw Object.assign(new Error('Empty symbol'), { status: 400 });
  if (s.length > 20 || !/^[A-Z0-9.^=\-&]+$/.test(s)) throw Object.assign(new Error('Invalid symbol'), { status: 400 });
  if (ALIASES[s]) return ALIASES[s];
  if (s.startsWith('IDX:')) return `${s.slice(4)}.JK`;
  if (CRYPTO.has(s)) return `${s}-USD`;
  if (/^[A-Z]+(USDT|USD)$/.test(s) && CRYPTO.has(s.replace(/USDT?$/, ''))) return `${s.replace(/USDT?$/, '')}-USD`;
  if (FX.test(s)) return s.startsWith('USD') && s !== 'USDIDR' ? `${s.slice(3)}=X` : `${s}=X`;
  // 4 huruf tanpa suffix = kode saham BEI (BBCA, TLKM, GOTO). Ticker US pakai suffix ".US" atau ditulis lengkap via search.
  if (/^[A-Z]{4}$/.test(s)) return `${s}.JK`;
  if (s.endsWith('.US')) return s.slice(0, -3);
  return s;
}

const US_COMMON = new Set(['AAPL', 'MSFT', 'NVDA', 'TSLA', 'AMZN', 'GOOG', 'META', 'NFLX', 'INTC', 'ORCL', 'AVGO', 'COST', 'ADBE', 'CSCO', 'QCOM', 'SBUX', 'NIKE', 'PYPL', 'SHOP', 'UBER', 'ABNB', 'PLTR', 'COIN', 'MSTR', 'BABA', 'SONY', 'SPOT', 'CRM', 'IBM', 'DELL', 'ARM', 'SMCI']);

// Popular Indonesia (IDX) tickers — some collide with US tickers (e.g. BBCA is also a US ETF), so these always mean the IDX stock
const IDX_COMMON = new Set(['BBCA', 'BBRI', 'BMRI', 'BBNI', 'BRIS', 'BBTN', 'BJBR', 'BTPS', 'ARTO', 'TLKM', 'ISAT', 'EXCL', 'TOWR', 'TBIG', 'MTEL',
  'ASII', 'UNTR', 'UNVR', 'ICBP', 'INDF', 'MYOR', 'SIDO', 'KLBF', 'CPIN', 'JPFA', 'AMRT', 'MAPI', 'ACES', 'GOTO', 'BUKA', 'EMTK', 'ADRO', 'ADMR',
  'PTBA', 'ITMG', 'HRUM', 'BYAN', 'MEDC', 'PGAS', 'AKRA', 'ANTM', 'MDKA', 'INCO', 'MBMA', 'NCKL', 'AMMN', 'TPIA', 'BRPT', 'CUAN', 'PANI', 'DSSA',
  'SMGR', 'INTP', 'INKP', 'TKIM', 'JSMR', 'WIKA', 'PTPP', 'BSDE', 'CTRA', 'PWON', 'SMRA', 'ESSA', 'SRTG', 'HMSP', 'GGRM', 'ERAA', 'MNCN', 'SCMA']);

/** Seperti normalizeSymbol, tapi untuk kode 4 huruf yang ambigu (BEI vs US) dicek ke data. */
export function resolveSymbol(input) {
  const raw = String(input || '').trim().toUpperCase();
  const norm = normalizeSymbol(raw);
  const notFound = () => Object.assign(new Error(`Symbol "${raw}" not found`), { status: 404 });
  // Yahoo's own search as a last resort (catches coins and tickers our rules miss)
  const viaSearch = async (q) => {
    const hits = await search(q).catch(() => []);
    const exact = hits.find((h) => h.symbol.toUpperCase().replace(/-USD$/, '') === q) || hits[0];
    if (exact) return exact.symbol;
    throw notFound();
  };
  // Crypto: Yahoo lists many meme coins under a numbered ticker (PEPE → PEPE24478-USD) — verify, then search
  if (/-USD$/.test(norm)) {
    return cached(`resolve:${norm}`, 24 * 3600_000, async () => {
      try { await getChart(norm, { range: '5d', interval: '1d' }); return norm; } catch { /* try the search */ }
      const coin = norm.slice(0, -4);
      const same = new RegExp('^' + coin + '\\d*-USD$'); // PEPE → PEPE24478-USD, but never PENGU → PENGUIN-USD
      const hit = (await search(coin).catch(() => [])).find((h) => same.test(h.symbol.toUpperCase()));
      if (hit) return hit.symbol;
      throw notFound();
    });
  }
  if (!/^[A-Z]{4}\.JK$/.test(norm)) {
    if (/[.=^]/.test(norm)) return Promise.resolve(norm); // exchange-suffixed, futures, forex, indices: trust as given
    return cached(`resolve:${norm}`, 24 * 3600_000, async () => {
      try { await getChart(norm, { range: '5d', interval: '1d' }); return norm; } catch { return viaSearch(raw.replace(/^\$/, '')); }
    });
  }
  const base = norm.slice(0, 4);
  if (US_COMMON.has(base)) return Promise.resolve(base);
  if (IDX_COMMON.has(base)) return Promise.resolve(norm);
  return cached(`resolve:${base}`, 24 * 3600_000, async () => {
    // Global audience: try the US ticker first, then the Indonesia (IDX) one, then a search
    try { await getChart(base, { range: '5d', interval: '1d' }); return base; } catch { /* not a US ticker */ }
    try { await getChart(norm, { range: '5d', interval: '1d' }); return norm; } catch { /* not on IDX either */ }
    return viaSearch(base);
  });
}

// ---------- Harga & candle ----------
const VALID_RANGE = new Set(['1d', '5d', '1mo', '3mo', '6mo', '1y', '2y', '5y', '10y', 'max', 'ytd']);
const VALID_INTERVAL = new Set(['1m', '5m', '15m', '30m', '60m', '1h', '1d', '1wk', '1mo']);

export async function getChart(symbol, { range = '1y', interval = '1d' } = {}) {
  if (!VALID_RANGE.has(range)) range = '1y';
  if (!VALID_INTERVAL.has(interval)) interval = '1d';
  const ttl = /m$|h$/.test(interval) ? 60_000 : 5 * 60_000;
  return cached(`chart:${symbol}:${range}:${interval}`, ttl, async () => {
    const data = await yahoo(`/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=${interval}&includePrePost=false&events=div%2Csplit`)
      .catch((e) => {
        if (e.status === 404) throw Object.assign(new Error(`Symbol "${symbol}" not found`), { status: 404 });
        throw Object.assign(new Error('The market data source is unreachable right now. Please try again shortly'), { status: 502 });
      });
    const r = data.chart?.result?.[0];
    if (!r) throw Object.assign(new Error(data.chart?.error?.description || `Symbol ${symbol} not found`), { status: 404 });
    const q = r.indicators?.quote?.[0] ?? {};
    const candles = [];
    (r.timestamp ?? []).forEach((t, i) => {
      const o = q.open?.[i], h = q.high?.[i], l = q.low?.[i], c = q.close?.[i];
      if ([o, h, l, c].some((v) => v == null || Number.isNaN(v))) return;
      candles.push({ time: t, open: o, high: h, low: l, close: c, volume: q.volume?.[i] ?? 0 });
    });
    const m = r.meta;
    return {
      symbol: m.symbol,
      name: m.longName || m.shortName || m.symbol,
      currency: m.currency,
      exchange: m.fullExchangeName || m.exchangeName,
      type: m.instrumentType,
      timezone: m.exchangeTimezoneName,
      gmtoffset: m.gmtoffset ?? 0,
      price: m.regularMarketPrice,
      previousClose: m.chartPreviousClose ?? m.previousClose,
      dayHigh: m.regularMarketDayHigh,
      dayLow: m.regularMarketDayLow,
      volume: m.regularMarketVolume,
      marketTime: m.regularMarketTime,
      candles,
    };
  });
}

export async function getQuote(symbol) {
  const c = await getChart(symbol, { range: '5d', interval: '1d' });
  const closes = c.candles.map((x) => x.close);
  // previousClose dari candle sebelumnya lebih akurat untuk perubahan harian
  const prev = closes.length >= 2 ? closes.at(-2) : c.previousClose;
  const price = c.price ?? closes.at(-1);
  return {
    symbol: c.symbol, name: c.name, currency: c.currency, exchange: c.exchange, type: c.type,
    price, previousClose: prev,
    change: prev ? price - prev : null,
    changePct: prev ? ((price - prev) / prev) * 100 : null,
    dayHigh: c.dayHigh, dayLow: c.dayLow, volume: c.volume, marketTime: c.marketTime,
    spark: closes.slice(-5),
  };
}

export async function getQuotes(symbols) {
  const results = await mapLimit(symbols, 6, async (s) => {
    try { return await getQuote(s); } catch (e) { return { symbol: s, error: e.message }; }
  });
  return results;
}

export async function search(q) {
  return cached(`search:${q.toLowerCase()}`, 60 * 60_000, async () => {
    const data = await yahoo(`/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=8&newsCount=0&lang=id-ID&region=ID`);
    return (data.quotes ?? [])
      .filter((x) => x.symbol)
      .map((x) => ({ symbol: x.symbol, name: x.longname || x.shortname || x.symbol, exchange: x.exchDisp || x.exchange, type: x.typeDisp || x.quoteType }));
  });
}

// ---------- Sentimen & berita ----------
export function cryptoFearGreed() {
  return cached('fng', 30 * 60_000, async () => {
    const d = await fetchJSON('https://api.alternative.me/fng/?limit=30');
    return d.data.map((x) => ({ value: Number(x.value), label: x.value_classification, time: Number(x.timestamp) }));
  });
}

export function cryptoTrending() {
  return cached('trending', 15 * 60_000, async () => {
    const d = await fetchJSON('https://api.coingecko.com/api/v3/search/trending');
    return (d.coins ?? []).slice(0, 10).map(({ item }) => ({
      name: item.name, symbol: item.symbol, rank: item.market_cap_rank, thumb: item.thumb,
      priceUsd: item.data?.price, change24h: item.data?.price_change_percentage_24h?.usd,
    }));
  });
}

const decode = (s) => s.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();

export function news(query, lang = 'id') {
  const loc = lang === 'en' ? 'hl=en-US&gl=US&ceid=US:en' : 'hl=id&gl=ID&ceid=ID:id';
  return cached(`news:${lang}:${query.toLowerCase()}`, 10 * 60_000, async () => {
    const res = await fetch(`https://news.google.com/rss/search?q=${encodeURIComponent(query)}+when:14d&${loc}`, {
      headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) {
      throw Object.assign(new Error(res.status === 429 ? 'The news source is busy. Please try again in a minute' : `Could not load news (HTTP ${res.status})`), { status: 503 });
    }
    const xml = await res.text();
    const seen = new Set();
    return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, item]) => {
      const get = (tag) => decode(item.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`))?.[1] ?? '');
      const title = get('title');
      const source = get('source');
      return {
        title: source && title.endsWith(` - ${source}`) ? title.slice(0, -(source.length + 3)) : title,
        url: get('link'),
        source,
        published: get('pubDate') ? new Date(get('pubDate')).toISOString() : null,
      };
    }).filter((n) => {
      const key = n.title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 60);
      if (!n.title || seen.has(key)) return false;
      seen.add(key);
      return true;
    }).slice(0, 15);
  });
}

// ---------- util ----------
export async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) { const idx = i++; out[idx] = await fn(items[idx], idx); }
  }));
  return out;
}
