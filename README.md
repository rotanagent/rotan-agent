<p align="center">
  <img src=".github/banner.png" alt="Rotan Agent — seven AI agents, one team" width="100%" />
</p>

<h1 align="center">Rotan Agent</h1>

<p align="center">
  <b>Your anime AI team.</b> Captain Rotan and six specialists who research the web, fact-check viral messages,
  read the markets, write for you, explain anything and plan your trips — each with their own job.<br/>
  Free · no sign-up · live data with real sources.<br/><br/>
  <b>👉 Try it live: <a href="https://rotanagent.xyz">rotanagent.xyz</a></b>
</p>

<p align="center">
  <img alt="Node.js 20+" src="https://img.shields.io/badge/node-%3E%3D20-000?logo=node.js&logoColor=white" />
  <img alt="Express 5" src="https://img.shields.io/badge/express-5-000?logo=express&logoColor=white" />
  <img alt="No sign-up" src="https://img.shields.io/badge/sign--up-none-000" />
  <img alt="Free" src="https://img.shields.io/badge/price-free-000" />
  <a href="https://x.com/rotanagentxyz"><img alt="Follow on X" src="https://img.shields.io/badge/follow-%40rotanagentxyz-000?logo=x&logoColor=white" /></a>
</p>

---

## Watch the intro

<p align="center">
  <a href=".github/rotan-intro.mp4"><img src=".github/rotan-intro.gif" alt="Rotan Agent intro video — meet the seven agents" width="100%" /></a><br/>
  <sub>28-second intro · <a href=".github/rotan-intro.mp4">download the full-quality video (MP4)</a></sub>
</p>

## Meet the team

| | Agent | Job | What you give them | What you get back |
|:-:|---|---|---|---|
| <img src="frontend/agents/ronan.jpg" width="90" /> | **Rotan** | Captain | Any task | He reads it and hands it to the right teammate |
| <img src="frontend/agents/sage.jpg" width="90" /> | **Sage** | Researcher | A question or a link | A report with numbered, clickable sources (quick, full or deep research) |
| <img src="frontend/agents/vera.jpg" width="90" /> | **Vera** | Fact checker | A viral message, claim or news link | A clear verdict — True, Misleading, False or Unverified — with evidence |
| <img src="frontend/agents/sterling.jpg" width="90" /> | **Sterling** | Market analyst | A stock or coin (or two to compare) | Chart reading, indicators, latest news and live charts — not financial advice |
| <img src="frontend/agents/lyra.jpg" width="90" /> | **Lyra** | Writer | Any text | Polished, formal or shorter text, ready-to-send replies, captions, translations |
| <img src="frontend/agents/clara.jpg" width="90" /> | **Clara** | Tutor | Something confusing | A plain-words explanation with an analogy, an example and a quick quiz |
| <img src="frontend/agents/atlas.jpg" width="90" /> | **Atlas** | Travel planner | Where, how long, budget, interests | A day-by-day plan with real places on a map, the weather forecast and an estimated budget in local money |

Every agent replies in the language you write in.

## What’s inside

- **Agents page** — pick an agent, type a task and watch every step live (what they search, what they read), then copy, download or share the answer and ask follow-ups.
- **Character guides** — the first time you open an agent, they walk you through it (“click here, type there”). Skippable, and replayable with *Show me how*.
- **Rotan Markets** — a free dashboard with live prices for stocks, crypto, gold and currencies, candlestick charts with indicators, a Buy / Neutral / Sell signal score, a market scanner, the Fear & Greed index, news, risk calculators and a “what if I had invested monthly?” simulator.
- **Landing page** — animated hero, live market card and a team status that is checked against the server.
- **Privacy first** — no accounts, nothing you type is stored on the server. See [`frontend/privacy.html`](frontend/privacy.html).

## Real data, not made up

| Data | Source |
|---|---|
| Web search | Tavily → Jina → DuckDuckGo → Wikipedia (automatic fallback) |
| News | Google News |
| Stocks, crypto, gold, forex | Yahoo Finance |
| Market sentiment | alternative.me Fear & Greed |
| Places for trips | OpenTripMap (or Wikipedia geosearch without a key) |
| Weather & geocoding | Open-Meteo |
| Exchange rates | open.er-api.com |
| AI models | Groq → Gemini → OpenRouter (switches automatically when one hits a limit) |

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

## Project structure

```
backend/          Node.js + Express server
  src/routes/     agents.js (the seven agents), market.js, tools.js
  src/lib/        AI providers & key rotation, market data, indicators, travel
  src/tools/      web search, Wikipedia, weather, currency, calculator…
frontend/         plain HTML/CSS/JS — no build step
  index.html      landing page
  agents.html     the team
  investor.html   Rotan Markets
  agents/         character art
```

## Disclaimer

Agents can make mistakes — double-check anything important. Market data may be delayed and nothing here is financial advice.
Rotan, Sage, Vera, Sterling, Lyra, Clara and Atlas are Rotan Agent’s own original characters.
