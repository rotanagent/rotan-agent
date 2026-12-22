<p align="center">
  <img src=".github/banner.png" alt="Rotan Agent — seven AI agents, one team" width="100%" />
</p>

<h1 align="center">Rotan Agent</h1>

<p align="center">
  <b>Your AI team.</b> Captain Rotan and eight specialists who research the web, fact-check viral messages,
  read the markets, scan crypto tokens, write for you, explain anything, plan your trips and find your next anime — each with their own job.<br/>
  Free · no sign-up · live data with real sources.<br/><br/>
  <b>👉 Try it live: <a href="https://rotanagent.xyz">rotanagent.xyz</a></b>
</p>

<p align="center">
  <img alt="Node.js 20+" src="https://img.shields.io/badge/node-%3E%3D20-000?logo=node.js&logoColor=white" />
  <img alt="Express 5" src="https://img.shields.io/badge/express-5-000?logo=express&logoColor=white" />
  <img alt="No build step" src="https://img.shields.io/badge/frontend-no%20build%20step-000" />
  <img alt="No sign-up" src="https://img.shields.io/badge/sign--up-none-000" />
  <img alt="Free" src="https://img.shields.io/badge/price-free-000" />
  <a href="https://x.com/rotanagentxyz"><img alt="Follow on X" src="https://img.shields.io/badge/follow-%40rotanagentxyz-000?logo=x&logoColor=white" /></a>
</p>

---

## Contents

1. [Watch the intro](#watch-the-intro)
2. [What is Rotan Agent?](#what-is-rotan-agent)
3. [Team Mode — new](#team-mode--new)
4. [Meet the team](#meet-the-team)
5. [The agents in action](#the-agents-in-action)
   — [Rotan](#rotan--captain) · [Sage](#sage--researcher) · [Vera](#vera--fact-checker) · [Sterling](#sterling--market-analyst) · [Lyra](#lyra--writer) · [Clara](#clara--tutor) · [Atlas](#atlas--travel-planner) · [Nova](#nova--anime-guide) · [Scout](#scout--token-scout)
6. [Rotan Markets](#rotan-markets)
7. [How it works](#how-it-works)
8. [Real data, not made up](#real-data-not-made-up)
9. [Built to stay up](#built-to-stay-up)
10. [Privacy & safety](#privacy--safety)
11. [Screenshots](#screenshots)
12. [Tech stack](#tech-stack)
13. [API reference](#api-reference)
14. [Run it on your computer](#run-it-on-your-computer)
15. [Deploy](#deploy)
16. [Project structure](#project-structure)
17. [FAQ](#faq)
18. [Release history](#release-history)
19. [Links](#links)
20. [Disclaimer](#disclaimer)

---

## Watch the intro

<p align="center">
  <a href=".github/rotan-intro.mp4"><img src=".github/rotan-intro.gif" alt="Rotan Agent intro video — meet the seven agents" width="100%" /></a><br/>
  <sub>28-second intro · <a href=".github/rotan-intro.mp4">download the full-quality video (MP4)</a></sub>
</p>

## What is Rotan Agent?

Most AI apps give you **one chatbot** that tries to do everything. Rotan Agent gives you **a team**:
nine agents, each built for **one job**, each with its own way of gathering real data before it answers.

- **Pick a specialist** — or hand any task to **Rotan**, the captain, and he sends it to the right teammate.
- **Watch them work.** Every step is shown live: what they search, which pages they read, when they start writing.
- **Check the answer.** Facts come with numbered, clickable sources `[1]` `[2]`.
- **No account, no payment.** Open the site and start.
- **Any language.** Agents reply in the language you write in.

## Team Mode — new

**One question. The whole team on it.** Pick **✦ Team mode** on Rotan (or open [rotanagent.xyz/agents.html#team](https://rotanagent.xyz/agents.html#team)) and:

1. **Rotan plans the job** and picks 2–4 specialists — e.g. *“Should I buy PEPE?”* → Scout (token safety) + Sterling (chart) + Sage (latest news).
2. **They all gather real data at the same time.** You watch each one work in its own card, live.
3. **Each writes a short brief**, then **Rotan merges them into one team report** — bottom line, one section per agent, next steps — with every source renumbered so each `[n]` still opens the original.

## Meet the team

| | Agent | Job | What you give them | What you get back |
|:-:|---|---|---|---|
| <img src="frontend/agents/ronan.jpg" width="90" /> | **Rotan** | Captain | Any task | He reads it and hands it to the right teammate |
| <img src="frontend/agents/sage.jpg" width="90" /> | **Sage** | Researcher | A question or a link | A report with numbered, clickable sources (quick, full or deep research) |
| <img src="frontend/agents/vera.jpg" width="90" /> | **Vera** | Fact checker | A viral message, claim or news link | A clear verdict — True, Mostly true, Misleading, False or Unverified — with evidence |
| <img src="frontend/agents/sterling.jpg" width="90" /> | **Sterling** | Market analyst | A stock or coin (or two to compare) | Chart reading, indicators, latest news and live charts — not financial advice |
| <img src="frontend/agents/lyra.jpg" width="90" /> | **Lyra** | Writer | Any text | Polished, formal or shorter text, ready-to-send replies, captions, translations |
| <img src="frontend/agents/clara.jpg" width="90" /> | **Clara** | Tutor | Something confusing | A plain-words explanation with an analogy, an example, a quiz and flashcards |
| <img src="frontend/agents/atlas.jpg" width="90" /> | **Atlas** | Travel planner | Where, how long, budget, interests | A day-by-day plan with real places on a map, the weather forecast and an estimated budget in local money |
| <img src="frontend/agents/nova.jpg" width="90" /> | **Nova** | Anime guide | A show you loved, a mood or a genre | Real titles with scores, episodes, trailers and where to watch legally — anime or manga |
| <img src="frontend/agents/scout.jpg" width="90" /> | **Scout** | Token scout | Just a coin’s name or ticker — no contract address | The real token, a contract safety scan, liquidity & buy/sell flow, a copycat warning and a rule-based risk level |

---

## The agents in action

> Every image below comes from a **real run** on [rotanagent.xyz](https://rotanagent.xyz) — real questions, real sources, real answers.

### Rotan — Captain

<img src=".github/screens/agent-rotan.jpg" alt="Rotan routing a question to Vera" width="100%" />

**Not sure who to ask? Ask Rotan.** He reads your task, decides which specialist fits, and hands it over —
you see the hand-off happen (“Assigning this to Vera, our Fact Checker”), then the specialist takes it from there.

- **Try:** *“Is it true that the Great Wall of China is visible from space?”* → sent to **Vera**
- Works for every kind of task: research, rumors, stocks, text to fix, things to explain, trips.

### Sage — Researcher

<img src=".github/screens/agent-sage.jpg" alt="Sage researching the cheapest electric cars of 2026 with sources" width="100%" />

**Research with real sources.** Sage plans several web searches, checks the latest news, reads the best pages
and writes an answer where every fact is cited.

| Mode | What you get |
|---|---|
| **Quick answer** | A short, direct answer with sources |
| **Full report** | Direct answer, key findings, a comparison table when useful |
| **Deep research** | More searches, more pages read, a longer report |

- **Paste a link** and Sage reads and summarizes the page.
- Sources show up as numbered chips — click to open the original.

### Vera — Fact Checker

<img src=".github/screens/agent-vera.jpg" alt="Vera stamping FALSE on a viral claim" width="100%" />

**Before you forward it, ask Vera.** She strips the hype from a viral message (“share before it’s deleted!!”),
pulls out the single claim, searches fact-checkers, health agencies and news, and gives a clear verdict.

- **Verdict card:** True · Mostly true · Misleading · False · Unverified, with a confidence level.
- **Evidence:** 2–4 bullet points, each with sources.
- **Share box:** a ready-to-send correction you can paste back into the group chat (one-click WhatsApp).

### Sterling — Market Analyst

<img src=".github/screens/agent-sterling.jpg" alt="Sterling reading a real AAPL chart" width="100%" />

**Reads the charts for you.** Name a stock or coin — or compare two (“BTC vs ETH”). Sterling pulls **two years
of daily prices**, computes the indicators, compares it with the market and reads the latest news.

- Trend & momentum in plain words · support, resistance and a volatility-based stop · RSI, MACD, moving averages
- Live candlestick charts next to the answer
- US stocks, Indonesian stocks (IDX), crypto, gold, forex
- **Not financial advice** — and he says so.

### Lyra — Writer

<img src=".github/screens/agent-lyra.jpg" alt="Lyra turning a sloppy message into a formal one" width="100%" />

**Rewrites, replies, translates.**

| Mode | What it does |
|---|---|
| **Polish** | Clear, natural and correct — same meaning, same tone |
| **Formal** | Professional version, with a before/after view of every change |
| **Shorter** | Same message, fewer words |
| **Write replies** | Three ready-to-send replies (friendly, professional, brief) |
| **Captions** | Three social captions, short to long |
| **→ English / → Indonesian** | Natural translation, not word-for-word |

### Clara — Tutor

<img src=".github/screens/agent-clara.jpg" alt="Clara quizzing on compound interest" width="100%" />

**Explains anything. Then quizzes you.** Clara looks the topic up, then explains it with an analogy and a worked example.

- Levels: **Super simple** · **Normal** · **In depth** · **Quiz me**
- An interactive quiz (3 questions, or 5 in quiz mode) with explanations, plus flip-flashcards.

### Atlas — Travel Planner

<img src=".github/screens/agent-atlas.jpg" alt="Atlas planning 3 days in Bali on a real map" width="100%" />

**Plans trips with real places.** Tell Atlas where, how long, your budget and what you like.

- **Real places** from OpenTripMap (rated sights and restaurants), pinned on a map — tap a pin to open Google Maps.
- **Live weather forecast** for the destination, and it says which dates the forecast covers.
- **Budget table** in the local currency (today’s exchange rate) — clearly marked as estimates.
- Pace: **Balanced** · **Relaxed** · **Packed**.

### Nova — Anime Guide

<img src=".github/screens/agent-nova.jpg" alt="Nova recommending real anime after Frieren, with scores, trailers and streaming links" width="100%" />

**Finds your next favorite.** Tell Nova a show you loved, the mood you’re in or a genre — or ask whether a title is worth it.
Every pick is a **real title from AniList**, shown as a poster card.

- **Scores, episodes, year and genres** straight from AniList — never made up.
- **▶ Trailer** button (official YouTube trailer) and **where to watch legally** — Crunchyroll, Netflix, Hulu, Prime Video and more.
- **Next episode countdown** for shows that are airing.
- Modes: **Recommend** (“like Frieren”) · **Airing now** (this season) · **Top rated** (first seasons only, no sequels) · **Manga**.
- Adult titles are always filtered out.

### Scout — Token Scout

<img src=".github/screens/agent-scout.jpg" alt="Scout scanning dogwifhat: risk level, safety checks, buy/sell flow and a copycat warning" width="70%" />

**Check a coin before you trade it — just type its name.** No contract address, no numbers.

- **Finds the real token.** Tickers get copied all the time — Scout looks the coin up on CoinGecko, finds its real contract and the chain where it actually trades, and **warns you how many copycats use the same ticker** (24 for WIF, 26 for PEPE when we tested).
- **Contract safety scan** (GoPlus, plus RugCheck on Solana): honeypot, buy/sell tax, mint & freeze authority, hidden owner, ownership renounced, pausable trading, blacklist, locked liquidity.
- **Market in one glance:** price, 24h/7d move, liquidity, volume, market cap, how long it has traded, holders, top-10 wallet share and the **buy vs sell** balance.
- **Risk level from fixed rules — not AI:** Low · Medium · High · Very high, with every reason listed.
- **Trending now:** what traders are searching on CoinGecko — tap any coin to scan it.
- The real contract address with a **Copy** button, plus links to the chart and the full security report.
- **Not financial advice** — it never says buy or sell.

---

## Rotan Markets

<img src=".github/screens/markets.jpg" alt="Rotan Markets dashboard" width="100%" />

A free dashboard for everyone — no account needed.

- **Live prices** for US & Indonesian stocks, indices, crypto, gold, oil and currencies
- **Candlestick charts** with moving averages, RSI, MACD and Bollinger Bands
- **Signal score** (Buy / Neutral / Sell) built from several indicators, with the reasons listed
- **Market scanner** — sort a whole list by score, trend or momentum
- **Crypto Fear & Greed** index and trending coins
- **News** for any company or topic
- **Calculators** — position size & risk, compound growth with inflation, and a **“what if I had invested every month?”** backtest on real historical prices
- **Watchlist** saved in your own browser

---

## How it works

```mermaid
flowchart LR
    U([You]) -->|task| R{Rotan<br/>captain}
    U -->|or pick directly| A
    R -->|hands it to| A[Specialist agent]
    A -->|1 · gather real data| D[(Web search · pages · news<br/>prices · places · weather)]
    D --> A
    A -->|2 · write from that data| M[AI model<br/>Groq → Gemini → OpenRouter]
    M -->|3 · streamed live, with sources| U
```

1. **You give a task** — to a specialist or to Rotan.
2. **The agent gathers real data first.** Each agent has its own fixed pipeline: Sage and Vera search and read pages,
   Sterling loads prices and news, Atlas finds places and the forecast, Clara looks the topic up, Nova queries AniList, Scout finds the real token and scans its contract.
3. **An AI model writes the answer from that data** and cites it. The answer is **streamed** to the page,
   together with every step, the sources, charts or map pins.
4. **Ask a follow-up** — the agent remembers the last question and answer.

The page receives a stream of events: `step` → `assigned` → `sources` / `charts` / `places` → `token`… → `done`.

---

## Real data, not made up

| Data | Source |
|---|---|
| AI models | Groq (gpt-oss) → Google Gemini → OpenRouter (switches automatically when one hits a limit) |
| Web search | Tavily → Jina → DuckDuckGo → Wikipedia (automatic fallback) |
| Reading links | Jina Reader |
| News | Google News (last 14 days) |
| Stocks, crypto, gold, forex | Yahoo Finance (may be delayed ~15 min) |
| Market sentiment | alternative.me Crypto Fear & Greed · CoinGecko trending |
| Places for trips | OpenTripMap (or Wikipedia geosearch without a key) · maps © OpenStreetMap |
| Weather & geocoding | Open-Meteo |
| Exchange rates | open.er-api.com |
| Crypto tokens | CoinGecko (find the real coin) · DexScreener (pools, liquidity, buys/sells) · GoPlus & RugCheck (contract security) |
| Anime & manga | AniList (scores, episodes, trailers, official streaming links) |

Anything illustrative on the landing page is labelled **Example**. The full list with live status is on
[rotanagent.xyz/about.html](https://rotanagent.xyz/about.html).

## Built to stay up

- **Three AI providers with automatic fallback** — if one is down or out of quota, the next one answers.
- **Key rotation** — several keys per service; a key that hits a limit cools down, a rejected key is switched off.
- **Real health check** — `/api/health` runs an actual tiny AI request (cached for 10 minutes), so “online” means *it really answered*.
- **Fair-use rate limits** per minute, so the free site stays fast for everyone.
- **Safe errors** — provider error details stay in the server log; visitors get a plain message.

## Privacy & safety

- **No accounts, no sign-up, no email.**
- **Nothing you type is stored on our servers.** Recent tasks and your watchlist live in **your own browser**.
- Tasks are sent to the AI and data providers listed above to produce the answer.
- **No payment and no wallet needed to use it.** Every agent works without the token, a wallet or an account.
- Strict security headers (Helmet CSP), no inline scripts.

Details: [privacy.html](https://rotanagent.xyz/privacy.html)

---

## Screenshots

| Home | The team |
|---|---|
| <img src=".github/screens/home.jpg" alt="Landing page" /> | <img src=".github/screens/agents-page.jpg" alt="Agents page" /> |

| About & live status | Markets |
|---|---|
| <img src=".github/screens/about.jpg" alt="About page" /> | <img src=".github/screens/markets.jpg" alt="Markets dashboard" /> |

Every agent gives a short, skippable **“click here, type there”** tour the first time you open it
(replay any time with *Show me how*).

---

## Tech stack

| Layer | What |
|---|---|
| Server | Node.js 20+ · Express 5 (ES modules) · Helmet · express-rate-limit |
| Streaming | Server-Sent Events (SSE) |
| AI | OpenAI-compatible APIs: Groq, Google Gemini, OpenRouter |
| Charts | TradingView Lightweight Charts |
| Maps | Leaflet + OpenStreetMap |
| Frontend | Plain HTML, CSS and JavaScript — **no build step, no framework** |
| Fonts | Bricolage Grotesque · Plus Jakarta Sans · JetBrains Mono |
| Hosting | Railway · Cloudflare DNS |

---

## API reference

All endpoints are public and read-only (no keys are ever returned).

### Agents

| Method | Path | What it does |
|---|---|---|
| `GET` | `/api/agents` | List agents and their modes |
| `POST` | `/api/agents/:id` | Run an agent (Rotan with `"option": "team"` runs Team Mode) — `id` is `ronan`, `sage`, `vera`, `sterling`, `lyra`, `clara`, `atlas`, `nova` or `scout`. Returns an SSE stream |
| `GET` | `/api/health` | Server status, providers, and the last **real** AI test |

```bash
curl -N -X POST https://rotanagent.xyz/api/agents/vera \
  -H "Content-Type: application/json" \
  -d '{"text": "Drinking hot lemon water cures cancer"}'
```

Body: `{ "text": "...", "option": "<mode>", "previous": { "question": "...", "answer": "..." } }` (`option` and `previous` are optional, max 8,000 characters).

Stream events: `step` · `assigned` · `sources` · `charts` · `places` · `token` · `done` · `error`

### Markets

| Method | Path | What it does |
|---|---|---|
| `GET` | `/api/market/overview` | Indices, stocks, crypto, commodities and currencies |
| `GET` | `/api/market/quote?symbols=AAPL,BTC` | Latest prices |
| `GET` | `/api/market/search?q=apple` | Find a symbol |
| `GET` | `/api/market/chart/:symbol?range=1y` | Candles + full technical analysis |
| `GET` | `/api/market/news?q=nvidia` | Recent news |
| `GET` | `/api/market/sentiment` | Crypto Fear & Greed + trending coins |
| `GET` | `/api/market/scanner?list=us` | Score a whole list |
| `POST` | `/api/market/backtest/dca` | “Invested every month” backtest on real prices |

### Tools

| Method | Path | What it does |
|---|---|---|
| `GET` | `/api/tools` | List tools (web search, Wikipedia, weather, currency, calculator, date/time, market) |
| `POST` | `/api/tools/:name` | Run one tool directly |

---

## Run it on your computer

**Windows:** double-click `jalankan.bat` — it installs everything the first time and opens the site.

**Any system:**

```bash
cd backend
npm install
cp .env.example .env   # then add at least one AI key (GROQ_API_KEY is free)
npm start              # → http://localhost:4100
```

Check which keys work: `npm run cek-key`.

### Keys

Only **one AI key** is required. Everything else is optional and has a free fallback.

| Variable | Needed? | Used for | Get one (free) |
|---|---|---|---|
| `GROQ_API_KEY` | One AI key required | Agents (fastest) | https://console.groq.com/keys |
| `GEMINI_API_KEY` | Optional | Backup AI | https://aistudio.google.com/apikey |
| `OPENROUTER_API_KEY` | Optional | Backup AI (`:free` models) | https://openrouter.ai/keys |
| `TAVILY_API_KEY` | Recommended | Better web search | https://app.tavily.com |
| `JINA_API_KEY` | Optional | Search + reading links | https://jina.ai/api-dashboard |
| `OPENTRIPMAP_API_KEY` | Optional | Rated places + restaurants for Atlas | https://dev.opentripmap.org/product |
| `PUBLIC_URL` | When online | Your domain, for link previews and the sitemap | — |

Several keys per service can be listed with commas — the server rotates them and skips any that hit a limit.
**Never commit your `.env`** — it is already in `.gitignore`.

## Deploy

The repo root has a `package.json` that builds and starts the server in `backend/`, so most Node hosts work with zero config.

**Railway** (what rotanagent.xyz uses):

1. New project → deploy this repo (or `railway up` from the repo root).
2. Add your keys as variables, plus `PUBLIC_URL=https://your-domain` and `NODE_ENV=production`.
3. Add your custom domain and point a `CNAME` to the target Railway gives you.

---

## Project structure

```
rotan-agent/
│
├── package.json                 Deploy entry — builds and starts the server in backend/
├── jalankan.bat                 Windows one-click start (installs on first run, opens the site)
├── README.md                    This guide
├── .gitignore                   Keeps .env, node_modules and local files out of git
│
├── backend/                     Node.js + Express server
│   ├── package.json             Dependencies and scripts (start · dev · cek-key)
│   ├── .env.example             Every setting and API key, documented — copy to .env
│   ├── README.md                Backend notes
│   │
│   ├── src/
│   │   ├── server.js            The app: security headers, rate limits, /api/health with a real
│   │   │                        AI test, robots.txt, sitemap.xml, page serving, 404 page
│   │   ├── config.js            Reads .env · AI providers in fallback order · key pools with
│   │   │                        rotation, cool-down and auto-disable
│   │   │
│   │   ├── routes/
│   │   │   ├── agents.js        The nine agents — one pipeline each (gather data → write
│   │   │   │                    with sources) · Rotan’s routing · language rule · SSE stream
│   │   │   ├── market.js        Markets API: overview, quotes, search, charts + analysis,
│   │   │   │                    news, sentiment, scanner, monthly-investing backtest
│   │   │   └── tools.js         Run any single tool directly
│   │   │
│   │   ├── lib/
│   │   │   ├── llm.js           Talks to Groq / Gemini / OpenRouter · fallback · streaming
│   │   │   ├── market.js        Yahoo Finance · Google News · Fear & Greed · CoinGecko trending
│   │   │   ├── indicators.js    SMA, EMA, RSI, MACD, Bollinger, ATR, support/resistance,
│   │   │   │                    and the Buy / Neutral / Sell signal score
│   │   │   ├── crypto.js        Scout: real-token lookup, copycats, GoPlus/RugCheck scan, risk rules
│   │   │   ├── anime.js         AniList: similar titles, this season, trending, top rated
│   │   │   └── travel.js        Geocoding locked to the right country · places (OpenTripMap
│   │   │                        or Wikipedia) · distances
│   │   │
│   │   └── tools/
│   │       └── index.js         Web search (Tavily → Jina → DuckDuckGo → Wikipedia) · read a
│   │                            link · weather · currency · calculator · date/time · market
│   │
│   └── scripts/
│       ├── cek-key.js           Tests every API key in .env (npm run cek-key)
│       └── gen-portraits.mjs    Generates the character art
│
├── frontend/                    Plain HTML, CSS and JavaScript — no build step
│   ├── index.html               Landing page: hero, the team, features, how it works, FAQ
│   ├── app.js                   Landing motion (scroll reveals, parallax), live AAPL card,
│   │                            live team status
│   ├── agents.html              The team page — pick an agent, give a task
│   ├── agents.js                Streams the answer · sources · follow-ups · Vera’s verdict card ·
│   │                            Clara’s quiz & flashcards · Lyra’s before/after · Atlas’s map
│   ├── agents.css               Styles for the team page and result views
│   ├── investor.html            Rotan Markets dashboard
│   ├── investor.js              Watchlist, charts, analysis, scanner, calculators, news
│   ├── investor.css             Dashboard styles
│   ├── about.html · about.js    How it works, data sources, open source, live status
│   ├── privacy.html             Privacy & terms
│   ├── 404.html                 “Atlas can’t find this page”
│   ├── guide.js                 Character tours (“click here”) and the ambient light
│   ├── avatars.js               Character avatars used across the site
│   ├── styles.css               Shared design: colors, type, layout, motion
│   ├── logo.png · favicon.png · apple-touch-icon.png · icon-512.png
│   ├── og.png                   Link-preview image
│   └── agents/                  Character art — <name>.jpg portraits, <name>-2.jpg second poses
│
└── .github/                     Banner, intro video & GIF, README screenshots
```

**Where to start reading:** `backend/src/routes/agents.js` (how each agent works) → `backend/src/lib/llm.js` (how the AI is called) → `frontend/agents.js` (how answers appear on the page).

---

## FAQ

<details>
<summary><b>Is it really free?</b></summary>

Yes. Every agent and the markets dashboard work with no sign-up and no payment. There’s a fair per-minute limit so it stays fast for everyone.
</details>

<details>
<summary><b>Is there an official token?</b></summary>

Yes — **$ROTAN** on **Base**. The only official contract is <code>0xD6796E183D5F69652E0f76791E2D8693d62BcCCC</code> (also on <a href="https://rotanagent.xyz/about.html#token">rotanagent.xyz/about.html</a>). Any other token using the ROTAN name is not ours. You never need the token to use the agents. Not financial advice.
</details>

<details>
<summary><b>Where do the answers come from?</b></summary>

Each agent gathers real data first (web pages, news, prices, places, weather) and an AI model writes the answer from it, citing the sources. Click any <code>[1]</code> to open the original.
</details>

<details>
<summary><b>Can the agents be wrong?</b></summary>

Yes — AI can make mistakes. That’s why every answer shows its sources and steps. Double-check anything important; market analysis is never financial advice.
</details>

<details>
<summary><b>Which languages work?</b></summary>

Agents reply in the language you write in. Lyra also translates between English and Indonesian.
</details>

<details>
<summary><b>Is what I type saved?</b></summary>

Not on our servers. Recent tasks and your watchlist are kept only in your own browser.
</details>

<details>
<summary><b>Can I run my own copy?</b></summary>

Yes — see <a href="#run-it-on-your-computer">Run it on your computer</a>. One free Groq key is enough to start.
</details>

---

## Release history

| Date | What changed |
|---|---|
| **Dec 8, 2026** | First version: seven agents, markets dashboard, code published on GitHub |
| **Dec 9, 2026** | Custom result views — Vera’s verdict card, Clara’s quiz & flashcards, Lyra’s before/after · new logo · social links |
| **Dec 12, 2026** | Live at **rotanagent.xyz** · intro video · real AI health check · Atlas weather & language fixes · new typography · About page |
| **Dec 13, 2026** | New agents: **Nova, the anime guide** (real AniList titles, trailers, legal streaming links) and **Scout, the token scout** (real token, safety scan, copycat warning, rule-based risk) · full README guide |
| **Dec 22, 2026** | **Team Mode** — one question, 2–4 agents in parallel, one merged team report · Sterling finds meme coins correctly (PEPE, WIF, BONK…) · official token **$ROTAN** on Base — CA on the site and in this README |

## Official token

| | |
|---|---|
| Token | **$ROTAN** — Rotan Agent |
| Chain | Base (launched via Clanker) |
| Contract (CA) | `0xD6796E183D5F69652E0f76791E2D8693d62BcCCC` |
| Chart | [DexScreener](https://dexscreener.com/base/0xD6796E183D5F69652E0f76791E2D8693d62BcCCC) |

This is the **only** official contract. Always verify it on [rotanagent.xyz/about.html](https://rotanagent.xyz/about.html#token) — or ask Scout: “check ROTAN”.

## Links

- 🌐 Website — [rotanagent.xyz](https://rotanagent.xyz)
- 📖 About, data sources & live status — [rotanagent.xyz/about.html](https://rotanagent.xyz/about.html)
- 𝕏 X — [@rotanagentxyz](https://x.com/rotanagentxyz)
- 🐞 Bugs & ideas — [GitHub issues](https://github.com/rotanagent/rotan-agent/issues)

## Disclaimer

Agents can make mistakes — double-check anything important. Market data may be delayed and nothing here is financial advice.
Trip budgets are estimates. Rotan, Sage, Vera, Sterling, Lyra, Clara, Atlas, Nova and Scout are Rotan Agent’s own original characters.
