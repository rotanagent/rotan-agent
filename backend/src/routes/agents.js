import { Router } from 'express';
import { config } from '../config.js';
import { chatStream, chatOnce, HttpError } from '../lib/llm.js';
import { runTool } from '../tools/index.js';
import { resolveSymbol, getChart, news, search } from '../lib/market.js';
import * as anime from '../lib/anime.js';
import * as crypto from '../lib/crypto.js';
import { analyze } from '../lib/indicators.js';
import { geocode, placesAround, mapLink } from '../lib/travel.js';

/**
 * Rotan Agent — a captain plus five specialists, each with one job.
 * Each agent runs its own pipeline (plan → look things up → read → write) and
 * streams every step so the user can watch the work happen.
 *
 * POST /api/agents/:id   body: { text, option, previous?: { question, answer } }
 * SSE events: step {text} | assigned {id} | sources {sources, citeOffset} | token {content} | done | error {message}
 */
const router = Router();
const MAX_TEXT = 8000;
const SAME_LANG = 'LANGUAGE: detect the language of the user\x27s own words (ignore the language of sources, articles or search results) and write the ENTIRE reply in it — including every heading, label, table header and verdict word. The English headings and labels in these instructions are only templates: translate them (e.g. in Indonesian, "## How it works" becomes "## Cara kerjanya" and "Verdict: False" becomes "Putusan: Salah"). Never use LaTeX — write formulas in plain text (e.g. A = P × (1 + r/n)^(n·t)).';
// Agents with a custom result card end their answer with a hidden data block that the page turns into UI.
const DATA_BLOCK = (shape) => [
  "After the answer, on new lines, add this machine-readable block exactly (valid JSON, no comments, text values in the user's language):",
  '```rotan',
  shape,
  '```',
  'The page hides this block, so never mention it.',
].join('\n');
// Clear-cut language detection for English vs Indonesian, so place names or words like "rupiah"
// don't pull the reply into the wrong language. Other languages are left to the model (SAME_LANG).
const ID_WORDS = new Set("yang dan di ke dari ini itu saya aku kamu mau ingin hari dong gimana bagaimana apa apakah untuk dengan tidak nggak gak ga juta ribu bisa tolong buat suka sama ada atau jadi kalau kok sih nya kah benar betul berapa kenapa mengapa jelaskan cari tolong buatkan".split(" "));
const EN_WORDS = new Set("the and i to in for with is are what how my me you love like days day please can of a an it this that be do does want trip about why which who explain find make".split(" "));
function userLanguage(text) {
  const w = String(text).toLowerCase().match(/[a-z]+/g) || [];
  let id = 0, en = 0;
  for (const x of w) { if (ID_WORDS.has(x)) id++; else if (EN_WORDS.has(x)) en++; }
  if (en >= 2 && en >= id * 2) return "English";
  if (id >= 2 && id >= en * 2) return "Indonesian (Bahasa Indonesia)";
  return null;
}
const isUrl = (s) => /^https?:\/\/\S+$/i.test(s.trim());
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };
const clip = (s, n) => String(s || '').replace(/\s+\n/g, '\n').slice(0, n);
const today = () => new Date().toUTCString().slice(0, 16);
const looksRecent = (t) => /\b(20\d\d|today|latest|recent|now|this (week|month|year)|news|update|terbaru|hari ini|sekarang|berita)\b/i.test(t);

/* ---------------- Shared research toolkit ---------------- */

/** Read several pages in parallel; failures are skipped. */
async function readPages(urls, maxChars) {
  const pages = await Promise.allSettled(urls.map((url) => runTool('read_url', { url })));
  return pages.map((p, i) => ({ url: urls[i], content: p.status === 'fulfilled' && !p.value.error ? clip(p.value.content, maxChars) : '' }));
}

/** Ask the model (fast mode) for a small JSON object; returns null if it can't be parsed. */
async function thinkJSON(system, user, maxTokens = 600) {
  try {
    const { message } = await chatOnce({ temperature: 0.2, maxTokens, reasoning: 'low', messages: [{ role: 'system', content: system }, { role: 'user', content: clip(user, 2500) }] });
    const raw = (message.content || '').match(/\{[\s\S]*\}/)?.[0];
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/** Run several web searches (one after another, to stay polite with free sources) and merge the results. */
async function multiSearch(queries, step, { perQuery = 5, max = 9 } = {}) {
  const seen = new Set();
  const merged = [];
  const lists = [];
  for (const q of queries) {
    step(`Searching: “${clip(q, 70)}”`);
    const r = await runTool('web_search', { query: q, max_results: perQuery }).catch(() => ({ results: [] }));
    lists.push((r.results || []).filter((x) => x.url));
  }
  // interleave so every query contributes its best hits first
  for (let i = 0; merged.length < max && lists.some((l) => l[i]); i++) {
    for (const l of lists) {
      const x = l[i];
      if (!x) continue;
      const key = x.url.replace(/[?#].*$/, '').replace(/\/$/, '');
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(x);
      if (merged.length >= max) break;
    }
  }
  return merged;
}

/** Recent headlines (Google News, last 14 days) as extra sources. */
async function headlinesFor(query, lang = 'en', n = 4) {
  const items = await news(query, lang).catch(() => []);
  return items.slice(0, n).map((x) => ({ title: x.title, url: x.url, content: `News headline (${x.source}${x.published ? `, ${x.published.slice(0, 10)}` : ''})` }));
}

/** Read the top pages and build a numbered source list for the prompt. */
async function buildSources(results, step, { read = 4, chars = 3000 } = {}) {
  if (!results.length) return { context: '(no sources found)', sources: [] };
  const toRead = results.filter((x) => !/news\.google\./.test(x.url)).slice(0, read);
  step(`Reading ${toRead.length} of ${results.length} sources`);
  const pages = await readPages(toRead.map((x) => x.url), chars);
  const byUrl = new Map(pages.filter((p) => p.content).map((p) => [p.url, p.content]));
  const context = results.map((x, i) => `[${i + 1}] ${x.title}\n${x.url}\n${clip(byUrl.get(x.url) || x.content || '', chars)}`).join('\n\n');
  return { context, sources: results.map((x) => ({ title: x.title || host(x.url), url: x.url })) };
}

/* ---------------- The team ---------------- */
const AGENTS = {
  /* Sage — Researcher: plans the research, searches from several angles, reads the best pages */
  sage: {
    options: { report: 'report', brief: 'brief', deep: 'deep' },
    defaultOption: 'report',
    reasoning: 'medium',
    async prepare(text, opt, step) {
      if (isUrl(text)) {
        step(`Opening ${host(text)}`);
        const [page] = await readPages([text.trim()], 16000);
        if (!page.content) throw new HttpError(422, 'Sage could not open that link. Try pasting the text instead.');
        step('Reading the whole page');
        return {
          system: `You are Sage, a careful researcher. Summarize the article: a one-sentence overview, "## Key points" as bullets (most important first, keep numbers and names exact), then "## Why it matters" in 1-2 sentences. Use only the article; flag anything that looks like opinion or advertising. ${SAME_LANG}`,
          user: page.content,
          sources: [{ title: host(text), url: text.trim() }],
        };
      }
      step('Planning the research');
      const plan = await thinkJSON(
        `You plan web research. Today is ${today()}. Return JSON {"queries": [...]} with ${opt === 'deep' ? 5 : 3} short, different search queries (in English unless the topic is local to another country) that together answer the user's question from different angles${opt === 'deep' ? ' (include background, latest developments, numbers/statistics, expert opinion and criticism)' : ''}. No explanations.`,
        text,
      );
      const deep = opt === 'deep';
      const queries = [...new Set([...(plan?.queries || []).filter((q) => typeof q === 'string' && q.trim()), text])].slice(0, deep ? 5 : 3);
      let results = await multiSearch(queries, step, { perQuery: deep ? 4 : 5, max: deep ? 12 : 9 });
      if (deep || looksRecent(text)) {
        step('Checking the latest news');
        results = [...results.slice(0, deep ? 10 : 7), ...(await headlinesFor(queries[0]))];
      }
      const { context, sources } = await buildSources(results, step, { read: deep ? 6 : 4, chars: deep ? 2600 : 3000 });
      return {
        system: `You are Sage, a meticulous researcher. Today is ${today()}. Using ONLY the numbered sources, write ${opt === 'brief'
          ? 'a very short answer (3-5 sentences) that leads with the direct answer'
          : opt === 'deep'
            ? 'a deep research brief: "## Answer" (direct answer in 2-3 sentences); "## Background"; "## Key findings" (bullets with concrete facts, numbers and dates); a comparison table if options are compared; "## What experts and critics say"; "## Latest developments" (with dates); "## Bottom line" (practical takeaway); "## Open questions"'
            : 'a research report: start with the direct answer in 2-3 sentences; then "## Key findings" as bullets with concrete facts, numbers and dates; add a comparison table if the question compares options; then "## Good to know" with caveats, disagreements between sources or open questions'}.
Cite every factual claim inline with plain square brackets like [1], [2]. Prefer recent and authoritative sources; if sources conflict or are thin, say so plainly. Never invent facts or sources. ${SAME_LANG}`,
        user: `Research question: ${text}\n\nSources:\n${context}`,
        sources,
      };
    },
  },

  /* Vera — Fact checker: isolates the claim, searches it from both sides, gives a verdict with confidence */
  vera: {
    options: { default: '' },
    defaultOption: 'default',
    reasoning: 'medium',
    async prepare(text, _opt, step) {
      let article = '';
      if (isUrl(text)) {
        step(`Opening ${host(text)}`);
        const [page] = await readPages([text.trim()], 9000);
        if (!page.content) throw new HttpError(422, 'Vera could not open that link. Paste the text you want checked instead.');
        article = page.content;
      }
      step(article ? 'Finding the main claim in the article' : 'Pulling out the main claim');
      const plan = await thinkJSON(
        'You help a fact checker. Strip forwarding phrases and hype (e.g. "Forwarded many times", "share before it is deleted", "doctors confirm!!"). Return JSON {"claim": "<the single main factual claim, neutral wording>", "queries": ["<search query for the claim>", "<search query that looks for a fact-check or debunk>"]}. Queries in English unless the claim is about a local topic.',
        article ? `Article from ${host(text)}:
${clip(article, 4000)}` : text,
      );
      const claim = (plan?.claim || clip(text, 200)).trim();
      step(`Claim: “${clip(claim, 90)}”`);
      const queries = [...new Set([...(plan?.queries || []), `${claim} fact check`].filter((q) => typeof q === 'string' && q.trim()))].slice(0, 2);
      let results = await multiSearch(queries, step, { perQuery: 5, max: 8 });
      step('Checking recent news coverage');
      results = [...results.slice(0, 7), ...(await headlinesFor(claim, 'en', 3))];
      const { context, sources } = await buildSources(results, step, { read: 3 });
      step('Weighing the evidence');
      return {
        system: `You are Vera, a fair and rigorous fact checker. Today is ${today()}. Check the claim against the numbered sources.
Start with exactly one verdict line: "**Verdict: True**", "**Verdict: Mostly true**", "**Verdict: Misleading**", "**Verdict: False**" or "**Verdict: Unverified**", followed on the next line by "**Confidence:** High / Medium / Low".
Then "## The claim" (one neutral sentence), "## What the evidence says" (2-4 bullets, each citing sources as [1], [2] — prefer health agencies, scientists, official bodies and established fact-checkers), and "## What to do" (one practical tip, e.g. don't forward it).
If the sources don't settle it, choose Unverified. Never invent sources. ${SAME_LANG}
${DATA_BLOCK('{"verdict": "true|mostly_true|misleading|false|unverified", "label": "<the verdict in the user\'s language, 1-3 words>", "confidence": "high|medium|low", "claim": "<the claim, one short sentence>", "share": "<a calm 2-3 sentence message the user can paste back into the group chat explaining the verdict, in the user\'s language, no hashtags>"}')}`,
        user: `${article ? `Article being checked (${text}):\n"""${clip(article, 3000)}"""` : `Message to check:\n"""${text}"""`}\n\nMain claim: ${claim}\n\nSources:\n${context}`,
        sources,
      };
    },
  },

  /* Sterling — Market analyst: one asset in depth, or two side by side; always compared with the market */
  sterling: {
    options: { default: '' },
    defaultOption: 'default',
    reasoning: 'medium',
    async prepare(text, _opt, step) {
      step('Finding the stocks or coins');
      const raw = text.trim().replace(/^\$/, '');
      let symbols = [];
      if (/^[A-Za-z0-9.\-=^]{1,12}$/.test(raw)) {
        const s = await resolveSymbol(raw).catch(() => null);
        if (s) symbols = [s];
      }
      if (!symbols.length) {
        const plan = await thinkJSON('Return JSON {"tickers": [...]} with the 1 or 2 stock, ETF, index or crypto tickers the user asks about (e.g. ["AAPL"], ["BTC","ETH"], ["BBCA","BBRI"]). Use [] if none.', text, 300);
        for (const t of (plan?.tickers || []).slice(0, 2)) {
          const s = await resolveSymbol(String(t)).catch(() => null);
          if (s && !symbols.includes(s)) symbols.push(s);
        }
      }
      if (!symbols.length) {
        const hits = await search(clip(text, 60)).catch(() => []);
        if (hits[0]) symbols = [hits[0].symbol];
      }
      if (!symbols.length) throw new HttpError(422, 'Sterling couldn’t tell which stock or coin you mean. Try a ticker like AAPL, TSLA or BTC.');

      const fmt = (v) => (v == null ? '-' : Number(v).toLocaleString('en-US', { maximumFractionDigits: 4 }));
      const rel = (x, y) => (x == null || y == null ? '-' : `${(x - y >= 0 ? '+' : '')}${(x - y).toFixed(1)} pts`);
      const assets = [];
      for (const sym of symbols) {
        step(`Reading the ${sym} chart (2 years of prices)`);
        const data = await getChart(sym, { range: '2y', interval: '1d' });
        assets.push({ data, a: analyze(data.candles) });
      }
      const first = assets[0].data.symbol;
      const isIdx = first.endsWith('.JK');
      const isCrypto = /-USD$/.test(first);
      const bench = isIdx ? '^JKSE' : isCrypto ? (first === 'BTC-USD' ? '^GSPC' : 'BTC-USD') : '^GSPC';
      const benchName = { '^JKSE': 'Jakarta Composite', '^GSPC': 'S&P 500', 'BTC-USD': 'Bitcoin' }[bench];
      step(`Comparing with the ${benchName}`);
      const b = await getChart(bench, { range: '2y', interval: '1d' }).then((d) => analyze(d.candles)).catch(() => null);

      step('Checking the latest news');
      const headlines = [];
      for (const { data } of assets) {
        const idx = data.symbol.endsWith('.JK'), cr = /-USD$/.test(data.symbol);
        const items = await news(`${data.name || data.symbol} ${idx ? 'saham' : cr ? 'crypto' : 'stock'}`, idx ? 'id' : 'en').catch(() => []);
        headlines.push(...items.slice(0, assets.length > 1 ? 3 : 6).map((n) => ({ ...n, sym: data.symbol })));
      }

      const block = ({ data, a }) => {
        const p = a.performance;
        return `ASSET: ${data.name} (${data.symbol}), ${data.exchange}, ${data.currency}
Price ${fmt(a.price)} | 1D ${fmt(p.d1)}% | 52w high ${fmt(a.high52w)} / low ${fmt(a.low52w)} (${fmt(((a.price - a.high52w) / a.high52w) * 100)}% from high) | volatility ${fmt(a.volatilityAnnualPct)}%/yr
Performance: 1W ${fmt(p.w1)}% · 1M ${fmt(p.m1)}% · 3M ${fmt(p.m3)}% · 6M ${fmt(p.m6)}% · 1Y ${fmt(p.y1)}%
vs ${benchName}: ${b ? `1M ${rel(p.m1, b.performance.m1)} · 3M ${rel(p.m3, b.performance.m3)} · 1Y ${rel(p.y1, b.performance.y1)}` : 'unavailable'}
SMA20 ${fmt(a.indicators.sma20)} · SMA50 ${fmt(a.indicators.sma50)} · SMA200 ${fmt(a.indicators.sma200)} · RSI14 ${fmt(a.indicators.rsi14)} · MACD hist ${fmt(a.indicators.macdHist)} · ATR14 ${fmt(a.indicators.atr14)}
Technical score ${a.score} (${a.rating}). Signals: ${a.signals.map((s) => `${s.name}: ${s.verdict}`).join('; ')}
Support: ${a.levels.supports.map((l) => fmt(l.level)).join(', ') || '-'} · Resistance: ${a.levels.resistances.map((l) => fmt(l.level)).join(', ') || '-'} · 2×ATR stop for longs: ${a.atrStop ? fmt(a.atrStop.long) : '-'}`;
      };
      const ctx = `${assets.map(block).join('\n\n')}
Benchmark (${benchName}) 1Y: ${b ? `${fmt(b.performance.y1)}%` : '-'}
News:
${headlines.map((n, i) => `[${i + 1}] (${n.sym}) ${n.title} (${n.source}${n.published ? `, ${n.published.slice(0, 10)}` : ''})`).join('\n') || '(none)'}`;

      const compare = assets.length > 1;
      return {
        system: `You are Sterling, a calm, sharp market analyst who explains things simply. Today is ${today()}. Using ONLY the data, answer the user's question.
${compare
    ? 'The user is comparing two assets. Structure: "**Bottom line:**" in 2 sentences, then "## Side by side" as a markdown table (price, 1M, 1Y, vs market, RSI, technical rating, volatility), "## Momentum & trend" (which one is stronger and why), "## Risk" (volatility, distance from highs), "## In the news" (cite as [1], [2]), "## Which fits whom" (e.g. steadier vs more aggressive investor — no buy/sell call).'
    : 'Structure: "**Bottom line:**" in 2 sentences, then "## The chart" (trend & momentum in plain words), "## Compared with the market", "## Levels to watch" (support, resistance, the ATR stop), "## In the news" (cite headlines as [1], [2]; say if the news explains the move), "## Scenarios" (what would make it bullish vs bearish), "## Risks".'}
Never tell the user to buy or sell. End with: "Not financial advice." ${SAME_LANG}`,
        user: `User asked: ${text}\n\n${ctx}`,
        sources: [
          ...assets.map(({ data }) => ({ title: `${data.symbol} chart`, url: `/investor.html#analysis/${encodeURIComponent(data.symbol)}` })),
          ...headlines.map((n) => ({ title: n.title, url: n.url })),
        ],
        citeOffset: assets.length, // [1] in the text = first headline
        charts: assets.map(({ data }) => data.symbol),
      };
    },
  },

  /* Lyra — Writer */
  lyra: {
    options: {
      polish: 'Rewrite the text so it is clear, natural and correct. Keep the meaning, the tone and the language.',
      formal: 'Rewrite the text in a polite, professional tone. Keep the language.',
      reply: 'The user received this message. Write 3 short reply options they could send. Format each one as a heading line "### <style>" (Friendly, Professional, Brief — translated into the message\'s language) followed by the reply text. Same language as the message.',
      'to-english': 'Translate the text into natural, fluent English (not word-for-word).',
      'to-indonesian': 'Translate the text into natural, fluent Indonesian (Bahasa Indonesia), not word-for-word.',
      shorter: 'Make the text about half as long while keeping every important point. Keep the language.',
      caption: 'Write 3 engaging social media captions for this (each with 2-4 relevant hashtags and at most one emoji), from short to longer. Format each one as a heading line "### <Short / Medium / Long, translated into the text\'s language>" followed by the caption. Same language as the text.',
    },
    defaultOption: 'polish',
    reasoning: 'low',
    async prepare(text, opt, step) {
      step('Reading your text');
      step(opt.startsWith('The user received') ? 'Drafting three replies' : opt.startsWith('Translate') ? 'Translating' : 'Rewriting');
      return {
        system: `You are Lyra, a skilled writer and editor. ${opt} Fix spelling and grammar, keep names, numbers and facts exactly. Return only the result — no preamble, no quotes.`,
        user: text,
        sources: [],
      };
    },
  },

  /* Clara — Tutor: background facts + analogy + misconception + quick check */
  clara: {
    options: {
      simple: "Explain it like to a 12-year-old: plain words, short sentences.",
      normal: 'Explain it clearly for an adult beginner.',
      deep: 'Explain it in depth for a curious adult, including the mechanism, nuances and edge cases.',
      quiz: 'QUIZ MODE: keep the explanation short (the bold answer, "How it works" in one paragraph and the analogy only) — the learning happens in the quiz.',
    },
    defaultOption: 'simple',
    reasoning: 'medium',
    async prepare(text, opt, step) {
      step('Looking it up');
      const [w, web] = await Promise.all([
        runTool('wikipedia', { query: clip(text, 120), lang: 'en' }).catch(() => ({})),
        runTool('web_search', { query: clip(text, 160), max_results: 3 }).catch(() => ({})),
      ]);
      const wiki = (w.results || []).find((x) => x.content);
      const extra = (web.results || []).filter((x) => x.url && x.content).slice(0, 3);
      step('Thinking of an easy analogy');
      const sources = [...(wiki ? [{ title: `Wikipedia: ${wiki.title}`, url: wiki.url, content: wiki.content }] : []), ...extra];
      return {
        system: `You are Clara, a warm, patient tutor. ${opt}
Structure: a one-sentence answer in bold; "## How it works" (short explanation); "## Think of it like…" (one vivid everyday analogy); "## Example" (a concrete example, with numbers if useful); "## Common mix-up" (one misconception and the truth). Do NOT write quiz questions in the text — the page shows an interactive quiz from the data block.
Use the background notes for accuracy and cite them as [1], [2] when you use a specific fact. Never make things up. ${SAME_LANG}
${DATA_BLOCK('{"quiz": [{"q": "<question>", "options": ["<A>", "<B>", "<C>", "<D>"], "answer": <index 0-3 of the correct option>, "why": "<one-line explanation>"}], "cards": [{"front": "<key term or question>", "back": "<short answer>"}]}')}
Write ${opt.startsWith('QUIZ') ? 5 : 3} quiz questions of rising difficulty (vary which option is correct) and 4 flashcards.`,
        user: `${text}\n\nBackground notes:\n${sources.map((s, i) => `[${i + 1}] ${s.title}\n${clip(s.content, 1800)}`).join('\n\n') || '(none)'}`,
        sources: sources.map((s) => ({ title: s.title, url: s.url })),
        quizCount: opt.startsWith('QUIZ') ? 5 : 3, // the server adds the quiz itself if the model forgets it
      };
    },
  },
};

/* Atlas — Travel planner: real places on the map, the weather forecast and a budget in local money */
AGENTS.atlas = {
  options: {
    balanced: 'a balanced pace (2-3 main stops per day with time to relax)',
    relaxed: 'a relaxed pace (1-2 main stops per day, long meals, free time)',
    packed: 'a packed pace (4-5 stops per day for travelers who want to see as much as possible)',
  },
  defaultOption: 'balanced',
  reasoning: 'medium',
  async prepare(text, pace, step) {
    step('Reading your trip');
    const plan = await thinkJSON(
      `You extract trip details. Today is ${today()}. Return JSON {"destination": "<city/region/country>", "country_code": "<ISO 3166-1 alpha-2 of the destination, e.g. ID for Bali, JP for Tokyo>", "areas": ["<up to 3 specific towns or neighbourhoods to base the trip around, best first>"], "days": <1-7>, "budget": <number or null>, "budget_currency": "<ISO code of the user's budget or null>", "local_currency": "<ISO code used at the destination>", "travelers": <number or null>, "interests": ["..."], "start": "<YYYY-MM-DD or null>"}. Rupiah amounts like "3 juta" = 3000000 IDR.`,
      text, 800,
    );
    if (!plan?.destination) throw new HttpError(422, 'Atlas couldn’t tell where you want to go. Try something like “3 days in Tokyo, love food and temples”.');
    const days = Math.min(Math.max(parseInt(plan.days, 10) || 3, 1), 7);

    step(`Locating ${plan.destination}`);
    // Main destination first; every area must be in the same country and close to it
    const main = (await geocode(plan.destination, { countryCode: plan.country_code }).catch(() => null))
      || (await geocode((plan.areas || [])[0] || plan.destination, { countryCode: plan.country_code }).catch(() => null));
    if (!main) throw new HttpError(422, `Atlas couldn’t find “${plan.destination}” on the map. Try a city name.`);
    const points = [];
    for (const n of (plan.areas || []).filter((x) => typeof x === 'string' && x.trim()).slice(0, 3)) {
      const g = await geocode(n, { near: main }).catch(() => null);
      if (g && !points.some((p) => Math.abs(p.lat - g.lat) < 0.02 && Math.abs(p.lon - g.lon) < 0.02)) points.push(g);
    }
    if (!points.length) points.push(main);

    step(`Finding places to visit around ${points.map((p) => p.name).join(', ')}`);
    const { places, provider } = await placesAround(points, { max: Math.min(10 + days * 6, 32) });
    if (!places.length) throw new HttpError(422, `Atlas couldn’t find places to visit around ${points[0].name}. Try a bigger city nearby.`);

    step('Checking the weather forecast');
    const w = await runTool('get_weather', { lat: points[0].lat, lon: points[0].lon, label: [points[0].name, points[0].region, points[0].country].filter(Boolean).join(', ') }).catch(() => null);

    let budgetLine = 'Budget: not given — suggest a sensible mid-range budget.';
    if (plan.budget) {
      budgetLine = `Budget: ${plan.budget} ${plan.budget_currency || plan.local_currency || ''} total${plan.travelers ? ` for ${plan.travelers} traveler(s)` : ''}.`;
      if (plan.budget_currency && plan.local_currency && plan.budget_currency !== plan.local_currency) {
        step(`Converting your budget to ${plan.local_currency}`);
        const c = await runTool('convert_currency', { amount: plan.budget, from: plan.budget_currency, to: plan.local_currency }).catch(() => null);
        if (c?.result) budgetLine += ` ≈ ${c.result.toLocaleString('en-US')} ${plan.local_currency} at today's rate (${c.rate} ${plan.local_currency} per ${plan.budget_currency}).`;
      }
    }

    step(`Planning ${days} day${days > 1 ? 's' : ''}`);
    const forecast = (w?.forecast || []).map((f) => `${f.date}: ${f.condition}, ${f.min_c}–${f.max_c}°C, rain chance ${f.rain_chance_pct}%`).join('\n') || 'unavailable';
    const placeLines = places.map((p, i) => `[${i + 1}] ${p.name} — ${p.food ? 'FOOD' : p.kind || 'place'} — near ${p.area} (${p.km} km)${p.rate ? ` — rating ${p.rate}/7` : ''}${p.about ? ` — ${p.about}` : ''}`).join('\n');
    return {
      system: `You are Atlas, an adventurous but practical travel planner. Today is ${today()}. Plan a ${days}-day trip with ${pace}.
Use ONLY the numbered places for named sights and restaurants, citing them as [n] (each [n] links to the map). You may add generic activities (e.g. "beach time", "night market stroll", "try local dishes like …") but never invent specific named attractions, hotels or restaurants.
Group places that are close together (use the km values) and respect the weather: rainy days → museums, temples and indoor places.
Structure:
"**Your trip in a sentence:**" …
For each day: "## Day N — <short theme>" with **Morning**, **Afternoon**, **Evening** bullets (and one food idea per day).
"## Budget" — a markdown table (category · estimate in the local currency · notes) covering stay, food, local transport, tickets/activities and a buffer; say clearly these are estimates and whether the user's budget is comfortable, tight or generous.
"## Getting around" (2-3 bullets), "## Weather" (summarize the forecast and say which dates it covers; the forecast only covers the next days from today — if the trip dates are beyond it, say typical conditions are unknown; if the user gave no travel dates, say the forecast is for the coming days and to check again closer to the trip), "## Local tips" (3-5: etiquette, scams to avoid, what to pack).
${SAME_LANG}`,
      user: `Request: ${text}
Destination: ${plan.destination} (${points.map((p) => `${p.name}, ${p.region || ''} ${p.country || ''}`.trim()).join(' · ')}) · timezone ${points[0].timezone || '-'}
Days: ${days}${plan.start ? ` starting ${plan.start}` : ''} · Travelers: ${plan.travelers || 'not given'} · Interests: ${(plan.interests || []).join(', ') || 'not given'}
${budgetLine}
Weather forecast near ${points[0].name} (for the next days starting today, ${today()} — not necessarily the trip dates):
${forecast}
Places (source: ${provider}):
${placeLines}`,
      sources: places.map((p) => ({ title: `${p.name}${p.food ? ' (food)' : ''}`, url: mapLink(p) })),
      places: places.map((p, i) => ({ n: i + 1, name: p.name, lat: p.lat, lon: p.lon, food: !!p.food })),
    };
  },
};

/* Nova — Anime guide: real titles from AniList (scores, episodes, trailers, where to watch legally) */
AGENTS.nova = {
  options: {
    recommend: 'recommend',
    season: 'season',
    top: 'top',
    manga: 'manga',
  },
  defaultOption: 'recommend',
  reasoning: 'low',
  async prepare(text, opt, step) {
    step('Reading what you like');
    const plan = await thinkJSON(
      `You help an anime guide pick what data to fetch. Today is ${today()}. Return JSON {"mode": "similar" | "lookup" | "season" | "trending" | "top", "type": "ANIME" | "MANGA", "title": "<one exact title the user mentions, in its common English or romaji name, or empty>", "genres": [<0-2 of: ${anime.GENRES.join(", ")}>]}.
similar = "like X", "if I liked X", "similar to X"; lookup = asking about one specific title (is it good, how many episodes, where to watch); season = airing now / this season / new anime; trending = popular right now; top = best / greatest / must-watch / a genre ask.
The user picked the "${opt}" button${opt === 'manga' ? ' (so type is MANGA unless they clearly ask for anime)' : opt === 'season' ? ' (prefer mode season)' : opt === 'top' ? ' (prefer mode top)' : ''}.`,
      text, 300,
    ) || {};
    const type = plan.type === 'MANGA' || opt === 'manga' ? 'MANGA' : 'ANIME';
    const genres = (plan.genres || []).filter((g) => anime.GENRES.includes(g)).slice(0, 2);
    let mode = ['similar', 'lookup', 'season', 'trending', 'top'].includes(plan.mode) ? plan.mode : (opt === 'season' ? 'season' : 'top');
    if ((mode === 'similar' || mode === 'lookup') && !plan.title) mode = 'top';
    if (mode === 'season' && type === 'MANGA') mode = 'trending';
    const what = type === 'MANGA' ? 'manga' : 'anime';

    let items = [], base = null, context = '';
    try {
      if (mode === 'similar') {
        step(`Finding ${what} like “${plan.title}”`);
        ({ base, items } = await anime.similarTo(plan.title, type, 8));
        if (!base) throw new HttpError(422, `Nova couldn’t find “${plan.title}” on AniList. Check the spelling?`);
        context = `The user liked: ${base.title} (score ${base.score ?? 'n/a'}/100). These are AniList community recommendations for fans of it:`;
      } else if (mode === 'lookup') {
        step(`Looking up “${plan.title}”`);
        items = await anime.search(plan.title, type, 3);
        if (!items.length) throw new HttpError(422, `Nova couldn’t find “${plan.title}” on AniList. Check the spelling?`);
        context = `The user asks about one title. The first entry is the best match; the others are related search results:`;
      } else if (mode === 'season') {
        const r = await anime.thisSeason(10, genres);
        step(`Checking what’s airing — ${r.season.toLowerCase()} ${r.year}`);
        items = r.items;
        context = `Anime airing this season (${r.season} ${r.year}), most popular first:`;
      } else if (mode === 'trending') {
        step(`Checking what’s trending`);
        items = await anime.trending(type, 10);
        context = `${what} trending on AniList right now:`;
      } else {
        step(`Finding the best-rated ${genres.length ? genres.join(' & ').toLowerCase() + ' ' : ''}${what}`);
        items = await anime.topRated(type, genres, 10);
        context = `Highest-rated ${what}${genres.length ? ` in ${genres.join(' + ')}` : ''} on AniList (first entries only, no sequels):`;
      }
    } catch (e) {
      if (e instanceof HttpError) throw e;
      throw new HttpError(502, 'The anime database didn’t answer. Please try again in a moment.');
    }
    if (!items.length) throw new HttpError(422, 'Nova couldn’t find anything for that. Try a title or a genre.');
    items = items.slice(0, 8);
    step(`Picking from ${items.length} real titles`);
    const line = (c, i) => `[${i + 1}] ${c.title}${c.romaji && c.romaji !== c.title ? ` (${c.romaji})` : ''} — ${c.format || ''} · ${c.year || '?'} · score ${c.score ?? 'n/a'}/100 · ${type === 'MANGA' ? `${c.chapters ?? 'ongoing'} chapters` : `${c.episodes ?? (c.status === 'RELEASING' ? 'still airing,' : '?')} episodes`} · ${c.status} · genres: ${c.genres.join(', ')}${c.studio ? ` · studio ${c.studio}` : ''}${c.streaming.length ? ` · watch on: ${c.streaming.map((s) => s.site).join(', ')}` : ''}${c.next ? ` · episode ${c.next.episode} airs ${new Date(c.next.at * 1000).toUTCString().slice(0, 16)}` : ''}\n   About: ${c.about}`;
    return {
      system: `You are Nova, an upbeat, honest anime guide with great taste. Today is ${today()}.
Use ONLY the numbered titles below (real AniList data). Never invent titles, scores, episode counts or streaming sites.
Start with one short line that answers the ask. Then pick the best 4–6 titles for this user (fewer if they asked about one title). For each: a heading "### [n] Title", then 2–3 sentences on what it is and why it fits them — no spoilers — and one line with the facts (score/100, episodes or chapters, year, where to watch if listed).
${mode === 'lookup' ? 'Answer their question about the title directly first (is it worth it, how long, where to watch, what it is like).' : ''}
End with "## Where to start" — one sentence naming your single top pick and why. Scores are AniList averages out of 100. ${SAME_LANG}`,
      user: `Request: ${text}\n\n${context}\n${items.map(line).join('\n')}`,
      sources: items.map((c) => ({ title: `AniList: ${c.title}`, url: c.url })),
      anime: items.map(({ about, popularity, ...c }) => c),
    };
  },
};

/* Scout — Token scout for traders: type a coin name → the real token, safety checks, liquidity, flow and a rule-based risk level */
const usd = (n) => n === null || n === undefined ? 'n/a' : '$' + (n >= 1e9 ? `${(n / 1e9).toFixed(2)}B` : n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}K` : n >= 1 ? n.toFixed(2) : String(Number(n.toPrecision(3))));
// Words that are never the coin — used when the AI misses the ticker
const NOT_COIN = new Set('cek check apa aman safe nggak gak ga engga enggak tidak is it a an the this that ini itu yang dan and or vs versus to of for on in di ke rug rugpull scam token koin coin crypto kripto harga price beli buy jual sell gimana bagaimana how what why should i aku saya gw gue bro dong sih kah ya legit good bagus worth naik turun pump dump now sekarang today hari mau want tolong please tell me about analisa analysis chart pumping pump moving trending trend hot new best top coins tokens memecoin memecoins lagi rame yg apa2'.split(' '));
function guessTickers(text) {
  const words = String(text).match(/\$?[A-Za-z][A-Za-z0-9]{1,14}/g) || [];
  const scored = words.map((w) => ({ w: w.replace(/^\$/, ''), s: (w.startsWith('$') ? 3 : 0) + (w === w.toUpperCase() && w.length <= 8 ? 2 : 0) }))
    .filter((x) => !NOT_COIN.has(x.w.toLowerCase()));
  return [...new Set(scored.sort((a, b) => b.s - a.s).map((x) => x.w))].slice(0, 1);
}
const pct = (n) => n === null || n === undefined ? 'n/a' : `${n > 0 ? '+' : ''}${n.toFixed(1)}%`;
AGENTS.scout = {
  options: { check: 'check', trending: 'trending' },
  defaultOption: 'check',
  reasoning: 'low',
  async prepare(text, opt, step) {
    step('Reading which coin you mean');
    const plan = await thinkJSON(
      'Extract what a crypto trader asks about. Return JSON {"mode": "check" | "compare" | "trending", "coins": ["<coin name or ticker exactly as the user wrote it, without $>", ...]} — at most 2 coins. A coin is usually a short ticker or name (BTC, PEPE, WIF, BONK, dogwifhat, Solana) — include it even if you do not recognise it; a word that is not normal language is probably the coin. trending = what is hot/moving now with NO specific coin. compare = two coins. Examples: "cek WIF aman nggak?" → {"mode":"check","coins":["WIF"]}; "is bonk a rug" → {"mode":"check","coins":["bonk"]}; "PEPE vs SHIB" → {"mode":"compare","coins":["PEPE","SHIB"]}; "what is pumping today" → {"mode":"trending","coins":[]}.',
      text, 200,
    ) || {};
    let coins = (plan.coins || []).filter((c) => typeof c === 'string' && c.trim()).map((c) => c.trim().replace(/^\$/, '')).slice(0, 2);
    if (!coins.length && plan.mode !== 'trending' && opt !== 'trending') coins = guessTickers(text); // the AI missed it
    const mode = opt === 'trending' && !coins.length ? 'trending' : (plan.mode === 'trending' && !coins.length ? 'trending' : coins.length ? 'check' : 'trending');

    if (mode === 'trending') {
      step('Checking what traders are searching right now');
      const list = await crypto.trendingCoins(10).catch(() => []);
      if (!list.length) throw new HttpError(502, 'Market data is busy right now. Please try again in a minute.');
      return {
        system: `You are Scout, a sharp, honest token scout for traders. Today is ${today()}.
Using ONLY the numbered list (CoinGecko trending searches), write: one line on the overall mood; "## What’s moving" — the 4–6 most notable coins, each one line with its 24h move and size — describe the move only, never guess why it is moving; "## Before you chase it" — 3 short, practical risk reminders (trending ≠ safe, check the real contract, size positions small). Say these are searches, not buy signals. Plain words, no hype. End with a one-line "Not financial advice" disclaimer in the user’s language. ${SAME_LANG}`,
        user: `Request: ${text}\n\nTrending on CoinGecko now:\n${list.map((c, i) => `[${i + 1}] ${c.name} (${c.symbol}) — price ${usd(c.price)} · 24h ${pct(c.change24h)} · market cap ${c.marketCap || 'n/a'} · rank ${c.rank ?? 'n/a'}`).join('\n')}`,
        sources: list.map((c) => ({ title: `CoinGecko: ${c.name}`, url: c.url })),
        scout: { mode: 'trending', trending: list },
      };
    }

    const tokens = [];
    for (const c of coins) {
      step(`Finding the real ${c.toUpperCase()} — checking for copycats`);
      const t = await crypto.scout(c).catch(() => null);
      if (t) {
        step(t.native ? `${t.symbol} runs on its own blockchain — no token contract to scan` : t.address ? `Scanning the ${t.symbol} contract on ${t.chain}` : `Reading ${t.symbol} market data`);
        tokens.push(t);
      }
    }
    if (!tokens.length) throw new HttpError(422, `Scout couldn’t find “${coins.join(', ')}”. Try the coin’s name or ticker, like “PEPE” or “dogwifhat”.`);
    step('Weighing the risks');
    const block = (t, i) => {
      const m = t.market, sec = t.security;
      return `[${i + 1}] ${t.name} (${t.symbol}) — chain: ${t.chain || 'n/a'}${t.listed === false ? ' · NOT listed on CoinGecko' : t.rank ? ` · CoinGecko rank #${t.rank}` : ''}
Price ${usd(m.price)} · 1h ${pct(m.change1h)} · 24h ${pct(m.change24h)} · 7d ${pct(m.change7d)} · ${m.athDrawdown !== null ? `${m.athDrawdown.toFixed(0)}% from all-time high` : ''}
Market cap ${usd(m.marketCap)} · 24h volume ${usd(m.volume24h)} · DEX liquidity ${usd(m.liquidity)} across ${m.pools} pools · trading for ${m.pairAgeDays ?? 'n/a'} days
Last 24h on the main DEX pool: ${m.buys24h ?? 'n/a'} buys vs ${m.sells24h ?? 'n/a'} sells
Safety (${sec?.source || 'not available'}): ${sec ? sec.checks.map((c) => `${c.ok ? 'PASS' : 'FAIL'} ${c.label}${c.note ? ` (${c.note})` : ''}`).join('; ') : t.native ? 'native coin, no contract' : 'could not be checked'}${sec?.holders ? ` · ${sec.holders} holders` : ''}${sec?.top10Pct ? ` · top 10 wallets ≈ ${sec.top10Pct}%` : ''}
Copycats: ${t.copycats.count} other tokens use the ticker ${t.symbol}
RISK LEVEL (fixed rules): ${t.risk.level} — ${t.risk.reasons.map((r) => `${r.level}: ${r.why}`).join('; ')}`;
    };
    return {
      system: `You are Scout, a sharp, honest token scout for traders. Today is ${today()}.
Use ONLY the data below. Never invent numbers, never predict prices, never tell the user to buy or sell.
Structure: "**Bottom line:**" one or two sentences (state the RISK LEVEL exactly as given and the main reason).
"## Safety check" — the important items in plain words, each starting with ✓ or ✗ (never write PASS/FAIL; skip boring passes if many).
"## Market" — price action, liquidity, volume and the buy/sell balance in plain words (what it means for getting in and out).
"## Watch out" — 2–4 bullets: the real risks, including copycat tokens with the same ticker.
${tokens.length > 1 ? 'Add "## Side by side" as a small table comparing the two.' : ''}
Explain jargon in a few words the first time (liquidity, mint authority, honeypot). End with a one-line disclaimer in the user’s language meaning: "Not financial advice — always verify the contract yourself." ${SAME_LANG}`,
      user: `Request: ${text}\n\n${tokens.map(block).join('\n\n')}`,
      sources: tokens.flatMap((t) => [t.links.chart && { title: `${t.symbol} chart (DexScreener)`, url: t.links.chart }, t.links.security && { title: `${t.symbol} security report`, url: t.links.security }, t.links.coingecko && { title: `${t.symbol} on CoinGecko`, url: t.links.coingecko }].filter(Boolean)),
      scout: { mode: 'check', tokens },
    };
  },
};

/* Rotan — Captain: reads any task and hands it to the right teammate */
const TEAM = {
  sage: 'Sage (Researcher): research questions, comparisons, "what is the latest on…", or a link/URL to summarize',
  vera: 'Vera (Fact Checker): checking whether a claim, rumor, viral message, news or a news link is true',
  sterling: 'Sterling (Market Analyst): a stock, crypto coin, index or forex pair, "how is X doing", or comparing two of them (X vs Y)',
  lyra: 'Lyra (Writer): rewriting, polishing, shortening, making text formal, drafting replies, social captions, translating text',
  clara: 'Clara (Tutor): explaining a concept, word or topic in simple terms, or quizzing the user on it',
  atlas: 'Atlas (Travel Planner): planning a trip or holiday, a day-by-day itinerary, things to do in a place, a travel budget',
  scout: 'Scout (Token Scout): a crypto token or memecoin — is it safe or a scam/rug, its liquidity, holders, what is trending or pumping in crypto right now',
  nova: 'Nova (Anime Guide): anime or manga — what to watch or read next, shows like X, what is airing this season, is a show worth it, where to watch it',
};
const NAME = (id) => (id === 'ronan' ? 'Rotan' : id[0].toUpperCase() + id.slice(1));
const ROLE = (id) => TEAM[id]?.match(/\((.+?)\)/)?.[1] || '';

/**
 * Team Mode: Rotan plans, 2–4 teammates gather real data in parallel and each writes a short brief,
 * then Rotan streams one combined report. Sources are renumbered so every [n] stays clickable.
 */
async function teamPrepare(text, step, send) {
  step('Rotan is planning the team');
  const plan = await thinkJSON(
    `You are Rotan, captain of an AI team. Pick the 2 to 4 teammates whose skills clearly help with the user's request, and give each ONE specific task they can do alone.
${Object.entries(TEAM).map(([k, v]) => `- ${k}: ${v}`).join('\n')}
Write each task in English (the final report is translated for the user) and in the form that teammate expects (scout: just the coin name, e.g. "PEPE"; sterling: the stock or coin, e.g. "PEPE" or "NVDA"; atlas: destination, days and budget; vera: the exact claim; sage: a research question).
Pick at least 2 teammates that each add something different. Good teams: a coin or token (\"should I buy PEPE\") → scout (safety) + sterling (chart) + sage (latest news); a stock → sterling + sage; a viral claim → vera + sage; a trip → atlas + sage (latest travel news or rules); a topic to learn → clara + sage; an anime → nova + sage. Return JSON {"members": [{"agent": "<id>", "task": "<task>"}]}.`,
    text, 500,
  );
  const seen = new Set();
  let members = (plan?.members || [])
    .filter((m) => m && TEAM[m.agent] && typeof m.task === 'string' && m.task.trim() && !seen.has(m.agent) && seen.add(m.agent))
    .slice(0, 4).map((m) => ({ id: m.agent, task: m.task.trim() }));
  if (!members.length) members = [{ id: 'sage', task: text }];
  // a team is at least two — add the most useful partner if the plan picked only one
  if (members.length === 1) {
    const partner = { scout: 'sterling', sterling: 'sage', atlas: 'sage', vera: 'sage', nova: 'sage', clara: 'sage', lyra: 'sage', sage: 'vera' }[members[0].id];
    if (partner) members.push({ id: partner, task: partner === 'sterling' ? members[0].task : text });
  }
  send('team', { members: members.map((m) => ({ id: m.id, name: NAME(m.id), role: ROLE(m.id), task: m.task })) });
  step(`Team: ${members.map((m) => NAME(m.id)).join(', ')}`);

  // Phase 1 — every teammate gathers real data at the same time
  const jobs = await Promise.all(members.map(async (m) => {
    send('member', { id: m.id, status: 'working' });
    const mate = AGENTS[m.id];
    try {
      const job = await mate.prepare(m.task, mate.options[mate.defaultOption], (t) => step(`${NAME(m.id)}: ${t}`), send);
      if (job.charts?.length) send('charts', { symbols: job.charts });
      if (job.places?.length) send('places', { places: job.places });
      if (job.anime?.length) send('anime', { items: job.anime });
      if (job.scout) send('scout', job.scout);
      return { ...m, job };
    } catch (e) {
      send('member', { id: m.id, status: 'failed', brief: e instanceof HttpError ? e.message : 'Could not finish this part.' });
      return { ...m, job: null };
    }
  }));

  // Phase 2 — renumber sources, then each teammate writes a short brief (in parallel)
  let offset = 0;
  const sources = [];
  for (const j of jobs) {
    j.offset = offset;
    const own = j.job?.sources || [];
    sources.push(...own);
    offset += own.length;
  }
  const lang = userLanguage(text);
  const briefs = await Promise.all(jobs.map(async (j) => {
    if (!j.job) return null;
    try {
      const { message } = await chatOnce({
        temperature: 0.3, maxTokens: 900, reasoning: 'low',
        messages: [
          { role: 'system', content: `${j.job.system}\n\nTEAM MODE: you are one member of a team. Instead of the full answer, write ONLY a short brief: 3–5 bullet points (max 110 words) with your most important findings, citing sources as [n]. No headings, no intro, no data block.${lang ? ` Write it in ${lang}.` : ''}` },
          { role: 'user', content: j.job.user },
        ],
      });
      const brief = String(message.content || '').replace(/```rotan[\s\S]*?(```|$)/g, '').replace(/【(\d{1,2})(?:†[^】]*)?】/g, '[$1]')
        .replace(/\[(\d{1,2})\]/g, (_, n) => `[${Number(n) + j.offset}]`).trim();
      send('member', { id: j.id, status: 'done', brief });
      return { id: j.id, task: j.task, brief };
    } catch {
      send('member', { id: j.id, status: 'failed', brief: 'Could not finish this part.' });
      return null;
    }
  }));
  const done = briefs.filter(Boolean);
  if (!done.length) throw new HttpError(502, 'The team could not finish this one. Please try again in a moment.');
  step('Rotan is writing the team report');
  return {
    system: `You are Rotan, captain of an AI team. Today is ${today()}. Your teammates investigated the user's request; their briefs are below.
Write the TEAM REPORT using ONLY the briefs:
"**Bottom line:**" — 2–3 sentences that answer the user directly.
Then one section per teammate: "### <Name> — <what they checked>" with 2–3 bullets of their key findings. Keep every [n] citation exactly as written.
Then "## What the team suggests" — 2–3 practical next steps. Never tell the user to buy or sell; if markets or tokens are involved, end with a one-line "not financial advice" note.
Never invent facts beyond the briefs. ${SAME_LANG}`,
    user: `Request: ${text}\n\n${done.map((b) => `${NAME(b.id)} (${ROLE(b.id)}) — task: ${b.task}\n${b.brief}`).join('\n\n')}`,
    sources,
    reasoning: 'low',
  };
}

AGENTS.ronan = {
  options: { default: '', team: 'team' },
  defaultOption: 'default',
  async prepare(text, opt, step, send) {
    if (opt === 'team' && send) return teamPrepare(text, step, send);
    step('Reading your task');
    let pick = isUrl(text) ? 'sage' : null;
    if (!pick) {
      const plan = await thinkJSON(
        `You are Rotan, captain of an AI team. Choose the ONE teammate best suited for the user's task.\n${Object.entries(TEAM).map(([k, v]) => `- ${k}: ${v}`).join('\n')}\nReturn JSON {"agent": "${Object.keys(TEAM).join('|')}"}.`,
        text, 400,
      );
      pick = TEAM[plan?.agent] ? plan.agent : 'sage';
    }
    const mate = AGENTS[pick];
    step(`Assigning this to ${pick[0].toUpperCase()}${pick.slice(1)}, our ${TEAM[pick].match(/\((.+?)\)/)[1]}`);
    const job = await mate.prepare(text, mate.options[mate.defaultOption], step);
    return { ...job, assignedTo: pick, reasoning: mate.reasoning };
  },
};

router.get('/', (_req, res) => {
  res.json({ agents: Object.fromEntries(Object.entries(AGENTS).map(([k, a]) => [k, Object.keys(a.options)])) });
});

router.post('/:id', async (req, res) => {
  const agent = AGENTS[req.params.id];
  if (!agent) throw new HttpError(404, 'Unknown agent');
  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  if (!text) throw new HttpError(400, 'Give the agent a task first.');
  if (text.length > MAX_TEXT) throw new HttpError(413, `That's too long (max ${MAX_TEXT.toLocaleString('en-US')} characters).`);
  if (!config.providers.length) throw new HttpError(503, 'The agents are not connected yet: add GROQ_API_KEY to backend/.env and restart the server.');
  const optKey = agent.options[req.body?.option] !== undefined ? req.body.option : agent.defaultOption;
  const prev = req.body?.previous;
  const previous = prev && typeof prev.question === 'string' && typeof prev.answer === 'string'
    ? { question: clip(prev.question, 600), answer: clip(prev.answer, 4000) } : null;

  const ac = new AbortController();
  res.on('close', () => !res.writableEnded && ac.abort());
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  const send = (event, data) => { if (!res.writableEnded) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`); };
  const step = (t) => send('step', { text: t });

  try {
    // Follow-ups: turn "what about the cheapest one?" into a standalone task, but keep the conversation for the answer
    let task = text;
    if (previous) {
      step('Understanding your follow-up');
      const r = await thinkJSON(
        'Rewrite the user\'s follow-up as one standalone task/question that makes sense without the conversation (keep the user\'s language). Return JSON {"task": "..."}.',
        `Earlier question: ${previous.question}\nEarlier answer (excerpt): ${clip(previous.answer, 1200)}\nFollow-up: ${text}`, 400,
      );
      if (typeof r?.task === 'string' && r.task.trim()) task = r.task.trim();
    }

    const job = await agent.prepare(task, agent.options[optKey], step, send);
    if (job.assignedTo) send('assigned', { id: job.assignedTo });
    if (job.sources?.length) send('sources', { sources: job.sources, citeOffset: job.citeOffset || 0 });
    if (job.charts?.length) send('charts', { symbols: job.charts });
    if (job.places?.length) send('places', { places: job.places });
    if (job.anime?.length) send('anime', { items: job.anime });
    if (job.scout) send('scout', job.scout);
    const userContent = previous
      ? `Conversation so far:\nUser: ${previous.question}\nYou answered: ${previous.answer}\n\nThe user's follow-up: ${text}\n(As a standalone task: ${task})\n\n${job.user}`
      : job.user;
    step('Writing the answer');
    const temperature = req.params.id === 'lyra' && optKey.startsWith('to-') ? 0.2 : 0.4;
    const reasoning = job.reasoning || agent.reasoning || 'medium';
    const lang = req.params.id === 'lyra' && optKey.startsWith('to-') ? null : userLanguage(text);
    const system = lang ? `${job.system}

The user wrote in ${lang}. Write the whole reply (headings and labels too) in ${lang}.` : job.system;
    let full = '';
    for await (const ev of chatStream({ messages: [{ role: 'system', content: system }, { role: 'user', content: userContent }], temperature, reasoning, signal: ac.signal })) {
      if (ev.type === 'delta') { full += ev.content; send('token', { content: ev.content }); }
    }
    // Clara: if the model skipped the quiz block, write it now from the answer so the quiz always appears
    if (job.quizCount && !/```rotan/.test(full)) {
      step('Writing your quiz');
      const quiz = await thinkJSON(
        `Write a quiz about the explanation below. Return JSON {"quiz": [{"q": "<question>", "options": ["<A>", "<B>", "<C>", "<D>"], "answer": <index 0-3 of the correct option>, "why": "<one-line explanation>"}], "cards": [{"front": "<key term>", "back": "<short definition>"}]} with ${job.quizCount} questions of rising difficulty and 4 flashcards.${lang ? ` Write all text in ${lang}.` : ''}`,
        clip(full, 2400), 1400,
      );
      if (Array.isArray(quiz?.quiz) && quiz.quiz.length) send('token', { content: `\n\n\`\`\`rotan\n${JSON.stringify({ quiz: quiz.quiz, cards: quiz.cards || [] })}\n\`\`\`\n` });
    }
    send('done', {});
  } catch (err) {
    if (err.name === 'AbortError') return;
    console.error(`[agent ${req.params.id}]`, err.message);
    send('error', { message: err instanceof HttpError || (err.status && err.status < 500) ? err.message : 'The agent ran into a problem. Please try again.' });
  }
  res.end();
});

export default router;
