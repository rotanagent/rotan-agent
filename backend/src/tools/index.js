import { evaluate, format } from 'mathjs';
import { config } from '../config.js';
import { resolveSymbol, getChart, getQuotes, news } from '../lib/market.js';
import { analyze } from '../lib/indicators.js';

const UA = { 'User-Agent': 'Rotan/1.0' };
const TIMEOUT = 15_000;

async function getJSON(url, opts = {}) {
  const res = await fetch(url, { ...opts, headers: { ...UA, ...opts.headers }, signal: AbortSignal.timeout(TIMEOUT) });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${new URL(url).host}`);
  return res.json();
}

// Kode cuaca WMO -> deskripsi
const WMO = {
  0: 'Clear', 1: 'Mostly clear', 2: 'Partly cloudy', 3: 'Overcast', 45: 'Fog', 48: 'Freezing fog',
  51: 'Light drizzle', 53: 'Drizzle', 55: 'Heavy drizzle', 61: 'Light rain', 63: 'Rain', 65: 'Heavy rain',
  71: 'Light snow', 73: 'Snow', 75: 'Heavy snow', 80: 'Light showers', 81: 'Showers', 82: 'Heavy showers',
  95: 'Thunderstorm', 96: 'Thunderstorm with hail', 99: 'Severe thunderstorm',
};

// ---------- Implementasi tool ----------

/** Jalankan fn(key) dengan key dari pool secara bergiliran; key yang limit/ditolak dilewati. */
async function withPool(pool, fn) {
  for (const key of pool.order()) {
    try {
      const out = await fn(key.value);
      pool.report(key, 200);
      return out;
    } catch (e) {
      pool.report(key, e.status);
      if (![401, 403, 429, 432, 433].includes(e.status)) throw e; // 432/433 = kuota Tavily habis
    }
  }
  return null;
}

async function postJSON(url, body, key) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { ...UA, 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT),
  });
  if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status} dari ${new URL(url).host}`), { status: res.status });
  return res.json();
}

// Rantai web search: Tavily (semua key) → Jina Search (semua key) → Wikipedia (tanpa key)
async function webSearch({ query, max_results = 5 }) {
  const n = Math.min(max_results, 8);
  const errors = [];
  if (config.tavily.size) {
    try {
      const data = await withPool(config.tavily, (key) => postJSON('https://api.tavily.com/search', { api_key: key, query, max_results: n, include_answer: true }, key));
      if (data) return { source: 'tavily', answer: data.answer, results: (data.results ?? []).map((r) => ({ title: r.title, url: r.url, content: r.content?.slice(0, 800) })) };
    } catch (e) { errors.push(`tavily: ${e.message}`); }
  }
  if (config.jina.size) {
    try {
      const data = await withPool(config.jina, async (key) => {
        const res = await fetch(`https://s.jina.ai/?q=${encodeURIComponent(query)}`, {
          headers: { ...UA, Accept: 'application/json', Authorization: `Bearer ${key}`, 'X-Respond-With': 'no-content' },
          signal: AbortSignal.timeout(25_000),
        });
        if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status} dari s.jina.ai`), { status: res.status });
        return res.json();
      });
      if (data) return { source: 'jina', results: (data.data ?? []).slice(0, n).map((r) => ({ title: r.title, url: r.url, content: (r.description || r.content || '').slice(0, 800) })) };
    } catch (e) { errors.push(`jina: ${e.message}`); }
  }
  // Free, no key: DuckDuckGo's HTML results page (real web sources)
  try {
    const results = await duckDuckGo(query, n);
    if (results.length) {
      if (errors.length) console.warn('[web_search]', errors.join(' | '));
      return { source: 'duckduckgo', results };
    }
  } catch (e) { errors.push(`duckduckgo: ${e.message}`); }
  if (errors.length) console.warn('[web_search]', errors.join(' | '));
  const wiki = await wikipedia({ query, lang: 'en' });
  return { source: 'wikipedia (cadangan — isi TAVILY_API_KEY / JINA_API_KEY untuk web search penuh)', ...wiki };
}

const decodeHtml = (s) => String(s || '')
  .replace(/<[^>]+>/g, '')
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
  .replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
  .replace(/\s+/g, ' ').trim();

/** Web search via DuckDuckGo's lightweight HTML page — no API key needed. */
async function duckDuckGo(query, n = 6) {
  const res = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36',
      'Accept-Language': 'en-US,en;q=0.9',
    },
    signal: AbortSignal.timeout(TIMEOUT),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const html = await res.text();
  const out = [];
  const blocks = html.split(/class="[^"]*\bresult__body\b[^"]*"/).slice(1);
  for (const b of blocks) {
    if (/result--ad|badge--ad/.test(b)) continue; // skip ads
    const a = b.match(/class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/);
    if (!a) continue;
    let url = a[1].replace(/&amp;/g, '&');
    const u = url.match(/[?&]uddg=([^&]+)/);
    if (u) url = decodeURIComponent(u[1]);
    if (url.startsWith('//')) url = `https:${url}`;
    if (!/^https?:\/\//.test(url) || /duckduckgo\.com\/y\.js/.test(url)) continue;
    const snip = b.match(/class="result__snippet"[^>]*>([\s\S]*?)<\/a>/);
    out.push({ title: decodeHtml(a[2]), url, content: decodeHtml(snip?.[1]).slice(0, 800) });
    if (out.length >= n) break;
  }
  return out;
}

async function wikipedia({ query, lang = 'en' }) {
  const base = `https://${lang}.wikipedia.org`;
  const search = await getJSON(
    `${base}/w/api.php?action=query&list=search&format=json&srlimit=3&srsearch=${encodeURIComponent(query)}`,
  );
  const hits = search.query?.search ?? [];
  if (!hits.length) return { results: [], note: 'Nothing found' };
  const results = await Promise.all(
    hits.map(async (h) => {
      try {
        const s = await getJSON(`${base}/api/rest_v1/page/summary/${encodeURIComponent(h.title)}`);
        return { title: s.title, url: s.content_urls?.desktop?.page, content: s.extract };
      } catch {
        return { title: h.title, url: `${base}/wiki/${encodeURIComponent(h.title)}`, content: h.snippet.replace(/<[^>]+>/g, '') };
      }
    }),
  );
  return { results };
}

async function readUrl({ url }) {
  const u = new URL(url);
  if (!['http:', 'https:'].includes(u.protocol)) throw new Error('Only http/https URLs are allowed');
  // Jina Reader (gratis, tanpa key) mengambil halaman di servernya -> aman dari SSRF ke jaringan internal kita
  // Dengan JINA_API_KEY limitnya jauh lebih besar; tanpa key tetap jalan (limit gratis per IP)
  const key = config.jina.order()[0]?.value;
  const res = await fetch(`https://r.jina.ai/${u.href}`, {
    headers: { ...UA, Accept: 'text/plain', ...(key && { Authorization: `Bearer ${key}` }) },
    signal: AbortSignal.timeout(25_000),
  });
  if (!res.ok) throw new Error(`Could not read the page (HTTP ${res.status})`);
  const text = await res.text();
  return { url: u.href, content: text.slice(0, 15_000), truncated: text.length > 15_000 };
}

async function getWeather({ location, lat, lon, label }) {
  // Exact coordinates (e.g. from Atlas, already matched to the right country) beat a name search,
  // which can land on a same-named town in another country.
  let place;
  if (Number.isFinite(lat) && Number.isFinite(lon)) {
    place = { latitude: lat, longitude: lon, name: label || location || `${lat.toFixed(2)}, ${lon.toFixed(2)}` };
  } else {
    const geo = await getJSON(
      `https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&name=${encodeURIComponent(location)}`,
    );
    place = geo.results?.[0];
  }
  if (!place) throw new Error(`Location "${location}" not found`);
  const w = await getJSON(
    `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}` +
      '&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,precipitation' +
      '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=5&timezone=auto',
  );
  return {
    location: [place.name, place.admin1, place.country].filter(Boolean).join(', '),
    current: {
      temperature_c: w.current.temperature_2m,
      feels_like_c: w.current.apparent_temperature,
      humidity_pct: w.current.relative_humidity_2m,
      wind_kmh: w.current.wind_speed_10m,
      precipitation_mm: w.current.precipitation,
      condition: WMO[w.current.weather_code] ?? `Code ${w.current.weather_code}`,
      time: w.current.time,
    },
    forecast: w.daily.time.map((date, i) => ({
      date,
      condition: WMO[w.daily.weather_code[i]] ?? '-',
      min_c: w.daily.temperature_2m_min[i],
      max_c: w.daily.temperature_2m_max[i],
      rain_chance_pct: w.daily.precipitation_probability_max[i],
    })),
  };
}

async function convertCurrency({ amount = 1, from, to }) {
  from = String(from).toUpperCase();
  to = String(to).toUpperCase();
  // open.er-api.com: gratis tanpa key, mendukung IDR & ~160 mata uang
  const data = await getJSON(`https://open.er-api.com/v6/latest/${encodeURIComponent(from)}`);
  if (data.result !== 'success') throw new Error(`Currency ${from} is not supported`);
  const rate = data.rates?.[to];
  if (!rate) throw new Error(`Currency ${to} is not supported`);
  return { amount, from, to, rate, result: Number((amount * rate).toFixed(4)), updated: data.time_last_update_utc };
}

function calculate({ expression }) {
  if (String(expression).length > 500) throw new Error('Expression is too long');
  const result = evaluate(expression);
  return { expression, result: format(result, { precision: 14 }) };
}

function getDatetime({ timezone = 'UTC' }) {
  const now = new Date();
  return {
    timezone,
    datetime: now.toLocaleString('en-US', { timeZone: timezone, dateStyle: 'full', timeStyle: 'long' }),
    iso_utc: now.toISOString(),
  };
}

// ---------- Pasar modal (investor & trader) ----------

async function marketQuote({ symbols }) {
  const list = String(symbols).split(',').map((s) => s.trim()).filter(Boolean).slice(0, 10);
  const resolved = await Promise.all(list.map((s) => resolveSymbol(s).catch(() => s)));
  const quotes = await getQuotes(resolved);
  return { quotes, note: 'Data from Yahoo Finance, may be delayed ~15 minutes.' };
}

async function technicalAnalysis({ symbol }) {
  const sym = await resolveSymbol(symbol);
  const data = await getChart(sym, { range: '2y', interval: '1d' });
  const { signals, ...rest } = analyze(data.candles);
  return {
    symbol: data.symbol, name: data.name, currency: data.currency,
    ...rest,
    signals: signals.map((s) => `${s.name}: ${s.verdict} — ${s.note}`),
    chart_link: `/investor.html#analysis/${encodeURIComponent(data.symbol)}`,
    disclaimer: 'Not a buy/sell recommendation. DYOR.',
  };
}

async function marketNews({ query, lang = 'en' }) {
  return { items: (await news(query, lang === 'id' ? 'id' : 'en')).slice(0, 8) };
}

// ---------- Registry ----------

const fn = (name, description, properties, required, run) => ({
  def: { type: 'function', function: { name, description, parameters: { type: 'object', properties, required } } },
  run,
});

const registry = [
  fn('web_search', 'Search the internet for current information (news, facts, prices, events — anything that may have changed).',
    { query: { type: 'string', description: 'Search query' }, max_results: { type: 'integer', description: 'Number of results (1-8)' } },
    ['query'], webSearch),
  fn('wikipedia', 'Get an encyclopedia summary from Wikipedia.',
    { query: { type: 'string' }, lang: { type: 'string', description: 'Language code, e.g. en or id' } },
    ['query'], wikipedia),
  fn('read_url', 'Read and extract the text content of a web page/URL.',
    { url: { type: 'string', description: 'Full http/https URL' } }, ['url'], readUrl),
  fn('get_weather', 'Current weather and a 5-day forecast for a city/location.',
    { location: { type: 'string', description: 'City name, e.g. London' } }, ['location'], getWeather),
  fn('convert_currency', 'Convert currencies using the latest exchange rates.',
    { amount: { type: 'number' }, from: { type: 'string', description: 'ISO code, e.g. USD' }, to: { type: 'string', description: 'ISO code, e.g. EUR' } },
    ['from', 'to'], convertCurrency),
  fn('calculate', 'Evaluate a math expression precisely (arithmetic, algebra, units, e.g. "5 km to mile").',
    { expression: { type: 'string' } }, ['expression'], calculate),
  fn('get_datetime', 'Current date and time in a given time zone.',
    { timezone: { type: 'string', description: 'IANA time zone, default UTC' } }, [], getDatetime),
  fn('market_quote', 'Latest prices for stocks (US & Indonesia), crypto, forex, gold and indices. Example symbols: AAPL, NVDA, BTC, ETH, GOLD, EURUSD, BBCA.',
    { symbols: { type: 'string', description: 'One or more comma-separated symbols' } }, ['symbols'], marketQuote),
  fn('technical_analysis', 'Full technical analysis of an asset: SMA trend, RSI, MACD, Bollinger, support/resistance, score & rating, performance, volatility.',
    { symbol: { type: 'string', description: 'Symbol, e.g. AAPL, BTC, BBCA' } }, ['symbol'], technicalAnalysis),
  fn('market_news', 'Latest market/stock news (14 days) for a company, asset or economic topic.',
    { query: { type: 'string' }, lang: { type: 'string', description: 'en (default) or id' } }, ['query'], marketNews),
];

const byName = Object.fromEntries(registry.map((t) => [t.def.function.name, t]));

export const toolDefinitions = registry.map((t) => t.def);
export const toolNames = Object.keys(byName);

export async function runTool(name, args) {
  const tool = byName[name];
  if (!tool) return { error: `Unknown tool "${name}"` };
  try {
    return await tool.run(args ?? {});
  } catch (err) {
    return { error: err.message };
  }
}
