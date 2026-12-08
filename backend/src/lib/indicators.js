// Indikator teknikal murni (tanpa dependency). Input: array angka, output: array sepanjang input (null jika belum cukup data).

export function sma(values, period) {
  const out = new Array(values.length).fill(null);
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    if (i >= period - 1) out[i] = sum / period;
  }
  return out;
}

export function ema(values, period) {
  const out = new Array(values.length).fill(null);
  if (values.length < period) return out;
  const k = 2 / (period + 1);
  let prev = values.slice(0, period).reduce((a, b) => a + b, 0) / period;
  out[period - 1] = prev;
  for (let i = period; i < values.length; i++) {
    prev = values[i] * k + prev * (1 - k);
    out[i] = prev;
  }
  return out;
}

/** RSI Wilder */
export function rsi(values, period = 14) {
  const out = new Array(values.length).fill(null);
  if (values.length <= period) return out;
  let gain = 0, loss = 0;
  for (let i = 1; i <= period; i++) {
    const d = values[i] - values[i - 1];
    if (d >= 0) gain += d; else loss -= d;
  }
  gain /= period; loss /= period;
  out[period] = loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);
  for (let i = period + 1; i < values.length; i++) {
    const d = values[i] - values[i - 1];
    gain = (gain * (period - 1) + Math.max(d, 0)) / period;
    loss = (loss * (period - 1) + Math.max(-d, 0)) / period;
    out[i] = loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);
  }
  return out;
}

export function macd(values, fast = 12, slow = 26, signal = 9) {
  const ef = ema(values, fast);
  const es = ema(values, slow);
  const line = values.map((_, i) => (ef[i] != null && es[i] != null ? ef[i] - es[i] : null));
  const start = line.findIndex((v) => v != null);
  const sig = new Array(values.length).fill(null);
  if (start >= 0) {
    const e = ema(line.slice(start), signal);
    e.forEach((v, i) => (sig[start + i] = v));
  }
  const hist = line.map((v, i) => (v != null && sig[i] != null ? v - sig[i] : null));
  return { line, signal: sig, hist };
}

export function bollinger(values, period = 20, mult = 2) {
  const mid = sma(values, period);
  const upper = [], lower = [];
  for (let i = 0; i < values.length; i++) {
    if (mid[i] == null) { upper.push(null); lower.push(null); continue; }
    const slice = values.slice(i - period + 1, i + 1);
    const sd = Math.sqrt(slice.reduce((a, v) => a + (v - mid[i]) ** 2, 0) / period);
    upper.push(mid[i] + mult * sd);
    lower.push(mid[i] - mult * sd);
  }
  return { upper, mid, lower };
}

export function atr(candles, period = 14) {
  const tr = candles.map((c, i) => {
    if (i === 0) return c.high - c.low;
    const pc = candles[i - 1].close;
    return Math.max(c.high - c.low, Math.abs(c.high - pc), Math.abs(c.low - pc));
  });
  const out = new Array(candles.length).fill(null);
  if (candles.length < period) return out;
  let prev = tr.slice(0, period).reduce((a, b) => a + b, 0) / period;
  out[period - 1] = prev;
  for (let i = period; i < tr.length; i++) {
    prev = (prev * (period - 1) + tr[i]) / period;
    out[i] = prev;
  }
  return out;
}

/** Support/resistance dari swing high/low (fractal) yang dikelompokkan */
export function supportResistance(candles, lookback = 120, window = 3) {
  const data = candles.slice(-lookback);
  const highs = [], lows = [];
  for (let i = window; i < data.length - window; i++) {
    const seg = data.slice(i - window, i + window + 1);
    if (data[i].high === Math.max(...seg.map((c) => c.high))) highs.push(data[i].high);
    if (data[i].low === Math.min(...seg.map((c) => c.low))) lows.push(data[i].low);
  }
  const price = data.at(-1)?.close ?? 0;
  const cluster = (levels) => {
    const sorted = [...levels].sort((a, b) => a - b);
    const groups = [];
    for (const lv of sorted) {
      const g = groups.at(-1);
      if (g && Math.abs(lv - g.avg) / g.avg < 0.015) {
        g.items.push(lv);
        g.avg = g.items.reduce((a, b) => a + b, 0) / g.items.length;
      } else groups.push({ items: [lv], avg: lv });
    }
    return groups.map((g) => ({ level: g.avg, touches: g.items.length }));
  };
  const all = cluster([...highs, ...lows]);
  return {
    supports: all.filter((l) => l.level < price).sort((a, b) => b.level - a.level).slice(0, 3),
    resistances: all.filter((l) => l.level > price).sort((a, b) => a.level - b.level).slice(0, 3),
  };
}

const last = (arr) => arr[arr.length - 1];
const prevOf = (arr) => arr[arr.length - 2];

/** Ringkasan sinyal teknikal + skor (-100 bearish … +100 bullish) */
export function analyze(candles) {
  const closes = candles.map((c) => c.close);
  const price = last(closes);
  const s20 = sma(closes, 20), s50 = sma(closes, 50), s200 = sma(closes, 200);
  const r = rsi(closes, 14);
  const m = macd(closes);
  const bb = bollinger(closes, 20, 2);
  const a = atr(candles, 14);
  const signals = [];
  const add = (name, value, verdict, weight, note) => signals.push({ name, value, verdict, weight, note });

  if (last(s20) != null) add('Price vs SMA20', last(s20), price > last(s20) ? 'bullish' : 'bearish', 1, price > last(s20) ? 'Price above the 20-day average (short-term uptrend)' : 'Price below the 20-day average (short-term downtrend)');
  if (last(s50) != null) add('Price vs SMA50', last(s50), price > last(s50) ? 'bullish' : 'bearish', 1.5, price > last(s50) ? 'Medium-term uptrend' : 'Medium-term downtrend');
  if (last(s200) != null) add('Price vs SMA200', last(s200), price > last(s200) ? 'bullish' : 'bearish', 2, price > last(s200) ? 'Long-term uptrend' : 'Long-term downtrend');
  if (last(s50) != null && last(s200) != null) {
    const golden = prevOf(s50) <= prevOf(s200) && last(s50) > last(s200);
    const death = prevOf(s50) >= prevOf(s200) && last(s50) < last(s200);
    if (golden) add('Golden Cross', null, 'bullish', 2, 'SMA50 just crossed above SMA200');
    if (death) add('Death Cross', null, 'bearish', 2, 'SMA50 just crossed below SMA200');
  }
  const rv = last(r);
  if (rv != null) {
    const v = rv < 30 ? 'bullish' : rv > 70 ? 'bearish' : 'neutral';
    add('RSI(14)', rv, v, 1.5, rv < 30 ? 'Oversold — may bounce' : rv > 70 ? 'Overbought — prone to a pullback' : rv >= 50 ? 'Momentum leaning positive' : 'Momentum leaning weak');
  }
  if (last(m.line) != null && last(m.signal) != null) {
    const cross = prevOf(m.line) <= prevOf(m.signal) && last(m.line) > last(m.signal) ? 'up'
      : prevOf(m.line) >= prevOf(m.signal) && last(m.line) < last(m.signal) ? 'down' : null;
    add('MACD', last(m.hist), last(m.line) > last(m.signal) ? 'bullish' : 'bearish', cross ? 2 : 1,
      cross === 'up' ? 'MACD just crossed above its signal (buy signal)' : cross === 'down' ? 'MACD just crossed below its signal (sell signal)'
        : last(m.line) > last(m.signal) ? 'MACD above signal (rising momentum)' : 'MACD below signal (falling momentum)');
  }
  if (last(bb.upper) != null) {
    const v = price < last(bb.lower) ? 'bullish' : price > last(bb.upper) ? 'bearish' : 'neutral';
    add('Bollinger Bands', null, v, 1, price < last(bb.lower) ? 'Price below the lower band (oversold)' : price > last(bb.upper) ? 'Price above the upper band (overbought)' : 'Price inside the bands');
  }

  const totalW = signals.reduce((s, x) => s + x.weight, 0) || 1;
  const score = Math.round((signals.reduce((s, x) => s + x.weight * (x.verdict === 'bullish' ? 1 : x.verdict === 'bearish' ? -1 : 0), 0) / totalW) * 100);
  const rating = score >= 50 ? 'Strong Buy' : score >= 15 ? 'Buy' : score <= -50 ? 'Strong Sell' : score <= -15 ? 'Sell' : 'Neutral';

  const n = closes.length;
  const pct = (back) => (n > back ? ((price - closes[n - 1 - back]) / closes[n - 1 - back]) * 100 : null);
  const returns = closes.slice(1).map((c, i) => Math.log(c / closes[i]));
  const recent = returns.slice(-30);
  const mean = recent.reduce((s, v) => s + v, 0) / (recent.length || 1);
  const vol = Math.sqrt(recent.reduce((s, v) => s + (v - mean) ** 2, 0) / (recent.length || 1)) * Math.sqrt(252) * 100;

  const atrV = last(a);
  return {
    price,
    score,
    rating,
    signals,
    levels: supportResistance(candles),
    indicators: {
      sma20: last(s20), sma50: last(s50), sma200: last(s200), rsi14: rv,
      macd: last(m.line), macdSignal: last(m.signal), macdHist: last(m.hist),
      bbUpper: last(bb.upper), bbLower: last(bb.lower), atr14: atrV,
    },
    performance: { d1: pct(1), w1: pct(5), m1: pct(21), m3: pct(63), m6: pct(126), y1: pct(252) },
    volatilityAnnualPct: vol,
    high52w: Math.max(...candles.slice(-252).map((c) => c.high)),
    low52w: Math.min(...candles.slice(-252).map((c) => c.low)),
    // Saran stop loss berbasis ATR (2×ATR) — referensi, bukan rekomendasi
    atrStop: atrV ? { long: price - 2 * atrV, short: price + 2 * atrV } : null,
  };
}

/** Deret indikator untuk digambar di chart */
export function series(candles) {
  const closes = candles.map((c) => c.close);
  const t = candles.map((c) => c.time);
  const pack = (arr) => arr.map((v, i) => (v == null ? null : { time: t[i], value: +v.toFixed(6) })).filter(Boolean);
  const bb = bollinger(closes);
  const m = macd(closes);
  return {
    sma20: pack(sma(closes, 20)), sma50: pack(sma(closes, 50)), sma200: pack(sma(closes, 200)),
    bbUpper: pack(bb.upper), bbLower: pack(bb.lower),
    rsi: pack(rsi(closes, 14)),
    macd: pack(m.line), macdSignal: pack(m.signal), macdHist: pack(m.hist),
  };
}
